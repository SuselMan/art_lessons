// A device-local namespace only. The server still authenticates every join.
const key = 'grafetto.last-author'
export function localAuthor() {
  try { return localStorage.getItem(key) } catch { return null }
}
export function rememberAuthor(userId: string) {
  try { localStorage.setItem(key, userId) } catch { /* private browsing */ }
}
