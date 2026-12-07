import { useEffect, useRef, useState } from 'react'
import { decodeOverlay, type ImageAssets } from '../map/images'

export function useImageAssets(data: string[]) {
  const cache = useRef(new Map<string, Promise<HTMLImageElement>>())
  const [state, setState] = useState<{ assets: ImageAssets, failed: string[] }>({ assets: new Map(), failed: [] })

  useEffect(() => {
    let current = true
    const urls = new Set(data)
    for (const url of cache.current.keys()) if (!urls.has(url)) cache.current.delete(url)
    const entries = [...urls].map(url => {
      const asset = cache.current.get(url) ?? decodeOverlay(url)
      cache.current.set(url, asset)
      return [url, asset] as const
    })
    void Promise.allSettled(entries.map(([, asset]) => asset)).then(results => {
      if (!current) return
      const assets = new Map<string, HTMLImageElement>()
      const failed: string[] = []
      results.forEach((result, index) => {
        const url = entries[index][0]
        if (result.status === 'fulfilled') assets.set(url, result.value)
        else failed.push(url)
      })
      setState(previous => previous.assets.size === assets.size && previous.failed.length === failed.length
        && failed.every(url => previous.failed.includes(url)) && [...assets].every(([url, image]) => previous.assets.get(url) === image)
        ? previous : { assets, failed })
    })
    return () => { current = false }
  }, [data])

  return {
    assets: state.assets,
    failed: state.failed,
    ready: data.every(url => state.assets.has(url)),
    error: data.some(url => state.failed.includes(url)) ? 'An embedded image could not be decoded. Remove it or open a backup.' : '',
  }
}
