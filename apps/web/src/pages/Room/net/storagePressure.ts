// The outbox and the disposable board cache are separate databases. Never
// retry a partial write: the caller supplies the entire transaction.
export async function withSpace<T>(id: string, write: () => Promise<T>): Promise<T> {
  for (;;) {
    try { return await write() }
    catch (error) {
      if (!(error instanceof DOMException && error.name === 'QuotaExceededError')) throw error
      const { evictOldest } = await import('./localBoard')
      if (!await evictOldest(id).catch(() => false)) throw error
    }
  }
}

const key = (id: string) => 'grafetto-board:' + id
export function pinBoard(id: string) {
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  void navigator.locks?.request(key(id), { mode: 'shared' }, () => held).catch(() => {})
  return release
}

export async function ifInactive(id: string, evict: () => Promise<boolean>) {
  // Without cross-tab exclusion keep the cache rather than risk a live base.
  if (!navigator.locks) return false
  return navigator.locks.request(key(id), { ifAvailable: true }, lock => lock ? evict() : false)
}
