import { flagUrl, type City } from '../project'

export async function loadFlags(stops: City[]) {
  const flags = new Map<string, HTMLImageElement>()
  await Promise.all(stops.map(async city => {
    const url = flagUrl(city)
    if (!url) return
    const flag = new Image()
    flag.src = url
    try {
      await flag.decode()
      flags.set(city.id, flag)
    } catch {
      // The country name remains in the route callout if a flag is unavailable.
    }
  }))
  return flags
}
