import { countryAppearance } from '../effects'
import type { Project } from '../project'
import {
  Cartesian3, Color, ColorGeometryInstanceAttribute, GeometryInstance, GroundPolylineGeometry,
  GroundPolylinePrimitive, GroundPrimitive, PerInstanceColorAppearance, PolygonGeometry,
  PolygonHierarchy, PolylineColorAppearance, type Scene,
} from 'cesium'
import { loadMapData, type AdminBoundary, type Coordinate, type Polygon } from './geography'
import type { Motion } from './motion'

type Bounds = [minLongitude: number, minLatitude: number, maxLongitude: number, maxLatitude: number]
type CountryIndex = { code: string, bounds: Bounds[] }[]

const border = Color.fromCssColorString('#aec6d3').withAlpha(0.65)
const warm = Color.fromCssColorString('#ffc681')
const cool = Color.fromCssColorString('#91f3cb')

function positions(ring: Coordinate[]) {
  return Cartesian3.fromDegreesArray(ring.flat())
}

export async function loadBorders(scene: Scene, motion: Motion, styles: Project['effects']['countries'], signal: AbortSignal) {
  const selected = new Map(motion.stops.map((city, index) => [city.code, index === 0 ? warm : cool]))
  const countryIndex = await loadMapData<CountryIndex>('country-index.json', signal)
  const visible = countryIndex.filter(({ code, bounds }) => Object.hasOwn(styles, code) || selected.has(code) || bounds.some(
    ([west, south, east, north]) => motion.area.some(([lon, lat]) => {
      const latitudeNear = lat >= south - 19 && lat <= north + 19
      const longitudeNear = [lon - 360, lon, lon + 360].some(value => value >= west - 29 && value <= east + 29)
      return latitudeNear && longitudeNear
    }),
  ))
  const countries = await Promise.all(visible.map(async ({ code }) => ({
    code, polygons: await loadMapData<Polygon[]>('borders/' + code + '.json', signal),
  })))
  signal.throwIfAborted()

  const outlines: GeometryInstance[] = []
  const highlights: GeometryInstance[] = []
  const styledOutlines: GeometryInstance[] = []
  for (const country of countries) {
    const { code } = country
    const style = styles[code]
    const tint = selected.get(code)
    for (const [index, polygon] of country.polygons.entries()) {
      const [outer, ...holes] = polygon.map(positions)
      const id = { country: code, index }
      outlines.push(new GeometryInstance({
        geometry: new GroundPolylineGeometry({ positions: outer, width: tint && !style ? 2.8 : 1.5, loop: true }),
        attributes: { color: ColorGeometryInstanceAttribute.fromColor(style ? border : tint ?? border) },
      }))
      if (style) {
        styledOutlines.push(new GeometryInstance({
          id,
          geometry: new GroundPolylineGeometry({ positions: outer, width: style.width, loop: true }),
          attributes: { color: ColorGeometryInstanceAttribute.fromColor(Color.TRANSPARENT) },
        }))
      }
      if (tint || style) {
        highlights.push(new GeometryInstance({
          id,
          geometry: new PolygonGeometry({
            polygonHierarchy: new PolygonHierarchy(outer, holes.map(ring => new PolygonHierarchy(ring))),
            vertexFormat: PerInstanceColorAppearance.FLAT_VERTEX_FORMAT,
          }),
          attributes: { color: ColorGeometryInstanceAttribute.fromColor(Color.TRANSPARENT) },
        }))
      }
    }
  }

  const fill = highlights.length ? scene.primitives.add(new GroundPrimitive({
    geometryInstances: highlights,
    appearance: new PerInstanceColorAppearance({ flat: true, closed: false, translucent: true }),
  })) : undefined
  const lines = outlines.length ? scene.primitives.add(new GroundPolylinePrimitive({
    geometryInstances: outlines,
    appearance: new PolylineColorAppearance({ translucent: true }),
  })) : undefined
  const effectLines = styledOutlines.length ? scene.primitives.add(new GroundPolylinePrimitive({
    geometryInstances: styledOutlines,
    appearance: new PolylineColorAppearance({ translucent: true }),
  })) : undefined

  return {
    get ready() { return (!fill || fill.ready) && (!lines || lines.ready) && (!effectLines || effectLines.ready) },
    update(project: Project, frame: number, opacity: Map<string, number>) {
      const appearances = new Map(Object.entries(project.effects.countries).map(([code, style]) => {
        const appearance = countryAppearance(project, frame, style)
        return [code, {
          fill: Color.fromCssColorString(style.fill).withAlpha(appearance.fill),
          border: Color.fromCssColorString(style.border).withAlpha(appearance.border),
        }]
      }))
      if (fill?.ready) fill.show = project.highlights || appearances.size > 0
      if (fill?.ready && fill.show) {
        for (const instance of highlights) {
          const code: string = instance.id.country
          const tint = appearances.get(code)?.fill
            ?? selected.get(code)?.withAlpha(project.highlights ? opacity.get(code) ?? 0 : 0) ?? Color.TRANSPARENT
          const attributes = fill.getGeometryInstanceAttributes(instance.id)
          attributes.color = ColorGeometryInstanceAttribute.toValue(tint, attributes.color)
        }
      }
      if (effectLines?.ready) {
        for (const instance of styledOutlines) {
          const color = appearances.get(instance.id.country)?.border ?? Color.TRANSPARENT
          const attributes = effectLines.getGeometryInstanceAttributes(instance.id)
          attributes.color = ColorGeometryInstanceAttribute.toValue(color, attributes.color)
        }
      }
    },
  }
}

export function addAdministrativeBorders(scene: Scene, borders: AdminBoundary[]) {
  const color = ColorGeometryInstanceAttribute.fromColor(Color.fromCssColorString('#bad6de').withAlpha(0.50))
  return scene.primitives.add(new GroundPolylinePrimitive({
    geometryInstances: borders.map(({ points }) => new GeometryInstance({
      geometry: new GroundPolylineGeometry({ positions: positions(points), width: 1.5 }),
      attributes: { color },
    })),
    appearance: new PolylineColorAppearance({ translucent: true }),
  }))
}
