/** The server returns root-relative preview URLs even on a subpath deployment. */
export function brushPreviewUrl(src: string): string {
  return src.startsWith('/api/brush-gallery/previews/') ? import.meta.env.BASE_URL.replace(/\/$/, '') + src : src
}
