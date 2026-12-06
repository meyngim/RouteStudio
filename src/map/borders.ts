import {
  Cartesian3, Color, ColorGeometryInstanceAttribute, GeometryInstance, GroundPolylineGeometry,
  GroundPolylinePrimitive, GroundPrimitive, PerInstanceColorAppearance, PolygonGeometry,
  PolygonHierarchy, PolylineColorAppearance, type Scene,
} from 'cesium'
import { assetUrl } from '../project'
import type { Motion } from './motion'

type Coordinate = [longitude: number, latitude: number]
type Bounds = [minLongitude: number, minLatitude: number, maxLongitude: number, maxLatitude: number]
type Polygon = Coordinate[][]
type CountryIndex = { code: string, bounds: Bounds[] }[]

const border = Color.fromCssColorString('#aec6d3').withAlpha(0.65)
const warm = Color.fromCssColorString('#ffc681')
const cool = Color.fromCssColorString('#91f3cb')

async function json<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(assetUrl(path), { signal })
  if (!response.ok) throw new Error('The country borders could not be loaded.')
  return response.json()
}

function positions(ring: Coordinate[]) {
  return Cartesian3.fromDegreesArray(ring.flat())
}

export async function loadBorders(scene: Scene, motion: Motion, signal: AbortSignal) {
  const selected = new Map(motion.stops.map((city, index) => [city.code, index === 0 ? warm : cool]))
  const countryIndex = await json<CountryIndex>('maps/country-index.json', signal)
  const visible = countryIndex.filter(({ code, bounds }) => selected.has(code) || bounds.some(
    ([west, south, east, north]) => motion.area.some(([lon, lat]) => {
      const latitudeNear = lat >= south - 19 && lat <= north + 19
      const longitudeNear = [lon - 360, lon, lon + 360].some(value => value >= west - 29 && value <= east + 29)
      return latitudeNear && longitudeNear
    }),
  ))
  const countries = await Promise.all(visible.map(async ({ code }) => ({
    code, polygons: await json<Polygon[]>('maps/borders/' + code + '.json', signal),
  })))
  signal.throwIfAborted()

  const outlines: GeometryInstance[] = []
  const highlights: GeometryInstance[] = []
  for (const country of countries) {
    const tint = selected.get(country.code)
    for (const [index, polygon] of country.polygons.entries()) {
      const [outer, ...holes] = polygon.map(positions)
      outlines.push(new GeometryInstance({
        geometry: new GroundPolylineGeometry({ positions: outer, width: tint ? 2.8 : 1.5, loop: true }),
        attributes: { color: ColorGeometryInstanceAttribute.fromColor(tint ?? border) },
      }))
      if (tint) {
        highlights.push(new GeometryInstance({
          id: { country: country.code, index },
          geometry: new PolygonGeometry({
            polygonHierarchy: new PolygonHierarchy(outer, holes.map(ring => new PolygonHierarchy(ring))),
            vertexFormat: PerInstanceColorAppearance.FLAT_VERTEX_FORMAT,
          }),
          attributes: { color: ColorGeometryInstanceAttribute.fromColor(tint.withAlpha(0)) },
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

  return {
    get ready() { return (!fill || fill.ready) && (!lines || lines.ready) },
    update(opacity: Map<string, number>, enabled: boolean) {
      if (!fill?.ready) return
      fill.show = enabled
      if (!enabled) return
      for (const instance of highlights) {
        const code: string = instance.id.country
        const tint = selected.get(code)!
        const attributes = fill.getGeometryInstanceAttributes(instance.id)
        attributes.color = ColorGeometryInstanceAttribute.toValue(tint.withAlpha(opacity.get(code) ?? 0), attributes.color)
      }
    },
  }
}
