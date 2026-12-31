import { localAuthor } from './localAuthor'

// Private to this origin, deployment and author. Synthetic keys are never fetched.
// A stale server image must not replace a drawing which is still in the outbox.
function storage(author: string) {
  return caches.open('grafetto-previews-v1:' + import.meta.env.BASE_URL + ':' + author)
}

function key(boardId: string, local: boolean) {
  return new URL('/__board-preview/' + encodeURIComponent(boardId) + (local ? '/local' : '/server'), location.origin).href
}

export const thumbnailChanges = new EventTarget()

export async function saveBoardThumbnail(author: string, boardId: string, blob: Blob, local: boolean) {
  if (!author || author !== localAuthor() || !blob.size) return
  try {
    const cache = await storage(author)
    await cache.put(key(boardId, local), new Response(blob, { headers: { 'X-Saved-At': String(Date.now()) } }))
    thumbnailChanges.dispatchEvent(new CustomEvent('saved', { detail: boardId }))
  } catch { /* Optional cache. Never evict drawing data to make room for a preview. */ }
}

export async function readBoardThumbnail(author: string, boardId: string, pending: boolean) {
  try {
    const cache = await storage(author)
    const [local, server] = await Promise.all([cache.match(key(boardId, true)), cache.match(key(boardId, false))])
    const newest = local && (pending || !server || Number(local.headers.get('X-Saved-At')) >= Number(server.headers.get('X-Saved-At')))
      ? local : server
    return await newest?.blob()
  } catch { return undefined }
}

// Keep native lazy loading. Copy only successfully decoded pixels, without
// issuing a second authenticated request or persisting a server error page.
export function rememberThumbnail(author: string, boardId: string, image: HTMLImageElement) {
  if (!author || !image.naturalWidth) return
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 600 / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(blob => { if (blob) void saveBoardThumbnail(author, boardId, blob, false) }, 'image/webp', 0.9)
  } catch { /* Keep displaying the loaded image even if the canvas is unavailable. */ }
}
