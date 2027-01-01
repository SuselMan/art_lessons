import type { Page } from '@playwright/test'

export function watchSnapshotClaims(page: Page, errors: string[]) {
  // Two writers can compete for the same lease. Validate the server's
  // refusal before allowing its matching browser console message.
  const claims = new Map<string, Promise<boolean>[]>()
  page.on('response', response => {
    const url = response.url()
    if (response.status() !== 409 || !url.endsWith('/snapshots/index')
      || !response.request().headers()['x-snapshot-client']) return
    const queue = claims.get(url) ?? []
    queue.push(response.json().then(body => body?.error === 'snapshot_busy', () => false))
    claims.set(url, queue)
  })
  const checks: Promise<void>[] = []
  return {
    check(url: string, message: string) {
      const claim = claims.get(url)?.shift()
      checks.push(Promise.resolve(claim).then(valid => {
        if (!valid) errors.push(message)
      }))
    },
    async finish() { await Promise.all(checks) },
  }
}
