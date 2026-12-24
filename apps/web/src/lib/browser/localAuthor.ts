// A device-local namespace only. The server still authenticates every join.
const key = 'grafetto.last-author' + (import.meta.env.VITE_SCOPED_PREVIEW === '1' ? import.meta.env.BASE_URL : '')
export function localAuthor() {
  try { return localStorage.getItem(key) } catch { return null }
}
export function rememberAuthor(userId: string) {
  try { localStorage.setItem(key, userId) } catch { /* private browsing */ }
}
