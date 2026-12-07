import {
  BoundingSphere, Cartesian3, Color, ColorGeometryInstanceAttribute,
  ComponentDatatype, Geometry, GeometryAttribute, GeometryAttributes, GeometryInstance,
  GeometryInstanceAttribute, PerInstanceColorAppearance, PolygonGeometry, PolygonHierarchy, Primitive, PrimitiveType,
  ShowGeometryInstanceAttribute, VertexFormat, type Scene,
} from 'cesium'
import { outlineLongitude, sampleLand, type LandStyle } from '../land'
import type { Project } from '../project'
import { getGeography, loadMapData, type AdminBoundary, type Coordinate, type Polygon } from './geography'

const vertexShader = `
in vec3 position3DHigh;
in vec3 position3DLow;
in float batchId;
in vec4 color;
in float liftFactor;
in float landShade;
out vec4 surfaceColor;
out float wallEdge;
void main() {
    vec4 p = czm_computePosition();
    // The WGS84 normal keeps both the cap and the wall top above the same ground point.
    vec3 radii = vec3(6378137.0, 6378137.0, 6356752.314245);
    vec3 up = normalize((position3DHigh + position3DLow) / radii / radii);
    p.xyz += up * liftFactor * czm_batchTable_landHeight(batchId);
    gl_Position = czm_modelViewProjectionRelativeToEye * p;
    surfaceColor = vec4(color.rgb * landShade, color.a);
    wallEdge = landShade < 1.0 ? liftFactor : 0.0;
}
`

const fragmentShader = `
in vec4 surfaceColor;
in float wallEdge;
void main() {
    float rim = smoothstep(0.975, 1.0, wallEdge);
    out_FragColor = czm_gammaCorrect(vec4(mix(surfaceColor.rgb, vec3(0.84, 0.94, 1.0), rim * 0.45), 1.0));
}
`

function positions(ring: Coordinate[]) {
  return Cartesian3.fromDegreesArray(ring.flat())
}

const light = Cartesian3.normalize(new Cartesian3(0.4, -0.8, 0.5), new Cartesian3())

function mesh(polygons: Polygon[], walls: boolean) {
  const vertices: number[] = []
  const lift: number[] = []
  const shades: number[] = []
  const indices: number[] = []

  function vertex(point: Cartesian3, raises: number, shade: number) {
    vertices.push(point.x, point.y, point.z)
    lift.push(raises)
    shades.push(shade)
  }

  for (const polygon of polygons) {
    const rings = polygon.filter(ring => ring.length >= 3).map(positions)
    if (!rings.length) continue
    if (walls) {
      for (const ring of rings) {
        for (const [index, from] of ring.entries()) {
          const to = ring[(index + 1) % ring.length]
          const delta = Cartesian3.subtract(to, from, new Cartesian3())
          const normal = Cartesian3.cross(delta, from, new Cartesian3())
          if (Cartesian3.magnitudeSquared(normal) < 1) continue
          const shade = 0.62 + 0.32 * (Cartesian3.dot(Cartesian3.normalize(normal, normal), light) * 0.5 + 0.5)
          const first = lift.length
          vertex(from, 0, shade)
          vertex(to, 0, shade)
          vertex(from, 1, shade)
          vertex(to, 1, shade)
          indices.push(first, first + 1, first + 2, first + 1, first + 3, first + 2)
        }
      }
    } else {
      const [outer, ...holes] = rings
      const cap = PolygonGeometry.createGeometry(new PolygonGeometry({
        polygonHierarchy: new PolygonHierarchy(outer, holes.map(hole => new PolygonHierarchy(hole))),
        vertexFormat: VertexFormat.POSITION_ONLY,
      }))
      const capPositions = cap?.attributes.position?.values
      if (!cap?.indices || !capPositions) continue
      const first = lift.length
      for (let i = 0; i < capPositions.length; i += 3) {
        vertices.push(capPositions[i], capPositions[i + 1], capPositions[i + 2])
        lift.push(1)
        shades.push(1)
      }
      for (const index of cap.indices) indices.push(first + index)
    }
  }
  if (!indices.length) return
  const coordinates = new Float64Array(vertices)
  const attributes = new GeometryAttributes()
  attributes.position = new GeometryAttribute({ componentDatatype: ComponentDatatype.DOUBLE, componentsPerAttribute: 3, values: coordinates })
  Object.assign(attributes, {
    liftFactor: new GeometryAttribute({ componentDatatype: ComponentDatatype.FLOAT, componentsPerAttribute: 1, values: new Float32Array(lift) }),
    landShade: new GeometryAttribute({ componentDatatype: ComponentDatatype.FLOAT, componentsPerAttribute: 1, values: new Float32Array(shades) }),
  })
  return new Geometry({
    attributes, indices: lift.length > 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
    primitiveType: PrimitiveType.TRIANGLES, boundingSphere: BoundingSphere.fromVertices(coordinates),
  })
}

function boundaryGeometry(lines: AdminBoundary[]) {
  const vertices: number[] = []
  const indices: number[] = []
  for (const { points } of lines) {
    const positions = Cartesian3.fromDegreesArrayHeights(points.flatMap(([lon, lat]) => [lon, lat, 600]))
    for (const [index, point] of positions.entries()) {
      const vertex = vertices.length / 3
      vertices.push(point.x, point.y, point.z)
      if (index > 0) indices.push(vertex - 1, vertex)
    }
  }
  if (!indices.length) return
  const coordinates = new Float64Array(vertices)
  const ones = new Float32Array(vertices.length / 3).fill(1)
  const attributes = new GeometryAttributes()
  attributes.position = new GeometryAttribute({ componentDatatype: ComponentDatatype.DOUBLE, componentsPerAttribute: 3, values: coordinates })
  Object.assign(attributes, {
    liftFactor: new GeometryAttribute({ componentDatatype: ComponentDatatype.FLOAT, componentsPerAttribute: 1, values: ones }),
    landShade: new GeometryAttribute({ componentDatatype: ComponentDatatype.FLOAT, componentsPerAttribute: 1, values: ones }),
  })
  return new Geometry({ attributes, indices: new Uint16Array(indices), primitiveType: PrimitiveType.LINES,
    boundingSphere: BoundingSphere.fromVertices(coordinates) })
}

function containsRing(ring: Coordinate[], longitude: number, latitude: number) {
  let inside = false
  let previous = ring[ring.length - 1]
  for (const point of ring) {
    const [x, y] = point
    const [lastX, lastY] = previous
    if ((y > latitude) !== (lastY > latitude) && longitude < x + (lastX - x) * (latitude - y) / (lastY - y)) {
      inside = !inside
    }
    previous = point
  }
  return inside
}

function densifyOutline(ring: Coordinate[]) {
  return ring.flatMap(([lon, lat], index) => {
    const [endLon, endLat] = ring[(index + 1) % ring.length]
    const dx = outlineLongitude(endLon, lon) - lon
    const dy = endLat - lat
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.5))
    return Array.from({ length: steps }, (_, step): Coordinate => [lon + dx * step / steps, lat + dy * step / steps])
  })
}

function regionOutline(polygons: Polygon[], wrap = false) {
  const parts = polygons.map(polygon => {
    const origin = polygon[0][0][0]
    const rings = wrap ? polygon.map(ring => ring.map(([lon, lat]): Coordinate => [outlineLongitude(lon, origin), lat])) : polygon
    const [outer] = rings
    const longitudes = outer.map(point => point[0])
    const latitudes = outer.map(point => point[1])
    return { rings, origin, west: Math.min(...longitudes), east: Math.max(...longitudes),
      south: Math.min(...latitudes), north: Math.max(...latitudes) }
  })
  return (longitude: number, latitude: number) => parts.some(({ rings: [outer, ...holes], origin, west, east, south, north }) => {
    const lon = wrap ? outlineLongitude(longitude, origin) : longitude
    return lon >= west && lon <= east && latitude >= south && latitude <= north
      && containsRing(outer, lon, latitude) && !holes.some(hole => containsRing(hole, lon, latitude))
  })
}

type Surface = { code: string, kind: 'top' | 'walls' | 'boundary', instance: GeometryInstance }

function surface(geometry: Geometry, code: string, kind: Surface['kind']): Surface {
  return { code, kind, instance: new GeometryInstance({
    id: code + '-' + kind, geometry,
    attributes: {
      landHeight: new GeometryInstanceAttribute({ componentDatatype: ComponentDatatype.FLOAT, componentsPerAttribute: 1, value: [0] }),
      color: ColorGeometryInstanceAttribute.fromColor(Color.WHITE),
      show: new ShowGeometryInstanceAttribute(false),
    },
  }) }
}

function addPrimitive(scene: Scene, shapes: Surface[]) {
  // GPU displacement moves vertices outside their original spheres.
  return shapes.length ? scene.primitives.add(new Primitive({
    geometryInstances: shapes.map(shape => shape.instance),
    appearance: new PerInstanceColorAppearance({ vertexShaderSource: vertexShader, fragmentShaderSource: fragmentShader, translucent: false, flat: true }),
    asynchronous: false, allowPicking: false, compressVertices: false, cull: false,
  })) as Primitive : undefined
}

export async function loadRaisedLand(scene: Scene, land: Record<string, LandStyle>, signal: AbortSignal) {
  const shapes: Surface[] = []
  const boundaries: Surface[] = []
  const countryOutlines = new Map<string, ReturnType<typeof regionOutline>>()
  const regions = new Map<string, { country?: string, contains: ReturnType<typeof regionOutline> }>()
  function addShape(area: string, polygons: Polygon[]) {
    const top = mesh(polygons, false)
    const walls = mesh(polygons, true)
    if (!top || !walls) return false
    shapes.push(surface(top, area, 'top'), surface(walls, area, 'walls'))
    return true
  }
  const areas = Object.keys(land).filter(area => !land[area].outline)
  if (areas.length) {
    const [index, geography] = await Promise.all([loadMapData<{ code: string }[]>('country-index.json', signal), getGeography()])
    const sources = new Map(index.map(({ code }) => [code, { country: code, file: 'borders/' + code + '.json' }]))
    for (const label of geography.labels) {
      if (label.kind === 'regions' && label.code) {
        sources.set(label.id, { country: label.code, file: 'regions/' + label.id + '.json' })
      }
    }
    const loaded = await Promise.all(areas.flatMap(area => {
      const source = sources.get(area)
      return source ? [loadMapData<Polygon[]>(source.file, signal).then(polygons => ({ area, ...source, polygons }))] : []
    }))
    signal.throwIfAborted()
    for (const { area, country, polygons } of loaded) {
      if (!addShape(area, polygons)) continue
      if (area === country) {
        countryOutlines.set(country, regionOutline(polygons))
        const lines = boundaryGeometry(geography.borders.filter(line => line.code === country))
        if (lines) boundaries.push(surface(lines, area, 'boundary'))
      } else {
        regions.set(area, { country, contains: regionOutline(polygons) })
      }
    }
  }
  signal.throwIfAborted()
  for (const [area, style] of Object.entries(land)) {
    if (!style.outline) continue
    const polygons = [[densifyOutline(style.outline.ring)]]
    if (addShape(area, polygons)) regions.set(area, { contains: regionOutline(polygons, true) })
  }
  const solid = addPrimitive(scene, shapes)
  const lines = addPrimitive(scene, boundaries)
  const meshCodes = new Set(shapes.map(shape => shape.code))
  const previous = new Map<string, { height: number, color: string, visible: boolean }>()

  function updateInstances(primitive: Primitive | undefined, instances: Surface[], project: Project,
    heights: Map<string, number>, visible: boolean) {
    if (!primitive?.ready) return
    for (const { code, kind, instance } of instances) {
      const height = heights.get(code) ?? 0
      const style = project.land[code]
      if (!style) continue
      const paint = kind === 'walls' ? style.sides : style.top
      const show = visible && height > 0
      const before = previous.get(instance.id)
      if (before?.height === height && before.color === paint && before.visible === show) continue
      const attributes = primitive.getGeometryInstanceAttributes(instance.id)
      attributes.landHeight = [height]
      attributes.show = ShowGeometryInstanceAttribute.toValue(show, attributes.show)
      if (before?.color !== paint) {
        const color = Color.fromCssColorString(paint)
        if (kind === 'boundary') Color.lerp(color, Color.BLACK, 0.52, color)
        attributes.color = ColorGeometryInstanceAttribute.toValue(color, attributes.color)
      }
      previous.set(instance.id, { height, color: paint, visible: show })
    }
  }

  return {
    get ready() { return (!solid || solid.ready) && (!lines || lines.ready) },
    update(project: Project, frame: number, showBoundaries: boolean) {
      const heights = new Map([...meshCodes].map(code => [code, project.land[code] ? sampleLand(project, frame, project.land[code]) : 0]))
      // Regional heights are measured from the globe. A higher country cap covers its regions.
      const exposed = [...regions].flatMap(([id, region]) => {
        const height = heights.get(id) ?? 0
        if (height > (region.country ? heights.get(region.country) ?? 0 : 0)) return [{ ...region, height }]
        heights.set(id, 0)
        return []
      })
      updateInstances(solid, shapes, project, heights, true)
      updateInstances(lines, boundaries, project, heights, showBoundaries)
      return (country: string, longitude: number, latitude: number) => {
        let height = heights.get(country) ?? 0
        if (!country) {
          for (const [code, contains] of countryOutlines) {
            const lifted = heights.get(code) ?? 0
            if (lifted > height && contains(longitude, latitude)) height = lifted
          }
        }
        for (const region of exposed) {
          if ((!country || !region.country || region.country === country) && height < region.height && region.contains(longitude, latitude)) height = region.height
        }
        return height
      }
    },
  }
}
