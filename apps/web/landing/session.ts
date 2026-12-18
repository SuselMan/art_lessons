import type { RouteResponse } from '@grafetto/shared'

if (['/', '/ru/'].includes(window.location.pathname)) {
  void fetch('/api/auth/session', { cache: 'no-store' }).then(async response => {
    if (!response.ok) return
    const session: Partial<RouteResponse<'GET /api/auth/session'>> = await response.json()
    if (session?.signedIn === true && ['/', '/ru/'].includes(window.location.pathname) && !window.location.hash) {
      window.location.replace('/my-lessons')
    }
  }).catch(() => {
    // The landing remains usable while the API is unavailable.
  })
}
