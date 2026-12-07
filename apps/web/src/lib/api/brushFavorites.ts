import type { BrushGalleryPage } from '@grafetto/shared'
import { api, apiResponse } from './api'

export async function listBrushFavorites(signal: AbortSignal): Promise<Set<string>> {
  const favorites = new Set<string>()
  let offset = 0
  let total = 1
  while (offset < total) {
    const response = await apiResponse('GET /api/brush-gallery', { query: { tab: 'favorites', offset, limit: 48 } }, { signal })
    const page: BrushGalleryPage = await response.json()
    for (const item of page.items) favorites.add(item.reference)
    offset += page.limit
    total = page.total
  }
  return favorites
}

export function setBrushFavorite(reference: string, favorite: boolean) {
  return api('PATCH /api/brush-gallery/favorites', { body: { reference, favorite } })
}
