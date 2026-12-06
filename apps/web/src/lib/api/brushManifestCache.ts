import type { BrushLibrary } from '@grafetto/shared'

const CACHE_NAME = 'grafetto-brush-manifests-v1'
const LEGACY_PREFIX = 'grafetto:brush-library:v1:'
const MAX_MANIFESTS = 32
const MAX_BYTES = 32 * 1024 * 1024
const cacheKey = (scope: string) => new URL('/__brush_manifest_cache/' + encodeURIComponent(scope), location.origin)

let migration: Promise<void> | undefined
let writes = Promise.resolve()

function updateCache(update: (cache: Cache) => Promise<void>): Promise<void> {
  if (typeof caches === 'undefined' || typeof location === 'undefined') return Promise.resolve()
  writes = writes.then(async () => {
    const cache = await caches.open(CACHE_NAME)
    await update(cache)
    const keys = await cache.keys()
    const sizes = await Promise.all(keys.map(async key => {
      const entry = await cache.match(key)
      return Number(entry?.headers.get('Content-Length') ?? 0)
    }))
    let total = sizes.reduce((sum, size) => sum + size, 0)
    for (const [index, key] of keys.entries()) {
      if (keys.length - index <= MAX_MANIFESTS && total <= MAX_BYTES) break
      await cache.delete(key)
      total -= sizes[index]
    }
  }).catch(() => { /* An offline cache is optional. */ })
  return writes
}

function manifestResponse(raw: string): Response | null {
  const blob = new Blob([raw], { type: 'application/json' })
  if (blob.size > MAX_BYTES) return null
  return new Response(blob, { headers: { 'Content-Length': String(blob.size) } })
}

export function migrateBrushManifests(): Promise<void> {
  return migration ??= updateCache(async cache => {
    const keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key?.startsWith(LEGACY_PREFIX)) keys.push(key)
    }
    for (const key of keys) {
      const raw = localStorage.getItem(key)
      if (raw === null) continue
      const url = cacheKey(key.slice(LEGACY_PREFIX.length))
      if (!await cache.match(url)) {
        const response = manifestResponse(raw)
        if (!response) continue
        await cache.put(url, response)
      }
      if (localStorage.getItem(key) === raw) localStorage.removeItem(key)
    }
  })
}

export async function cachedBrushManifest(scope: string): Promise<unknown> {
  await migrateBrushManifests()
  try {
    const response = await (await caches.open(CACHE_NAME)).match(cacheKey(scope))
    if (response) return await response.json()
  } catch { /* Try the legacy entry if migration could not run. */ }
  try {
    return JSON.parse(localStorage.getItem(LEGACY_PREFIX + scope) ?? 'null')
  } catch {
    return null
  }
}

export function cacheBrushManifest(scope: string, manifest: BrushLibrary): Promise<void> {
  return updateCache(async cache => {
    const response = manifestResponse(JSON.stringify(manifest))
    if (!response) return
    const url = cacheKey(scope)
    await cache.delete(url)
    await cache.put(url, response)
  })
}
