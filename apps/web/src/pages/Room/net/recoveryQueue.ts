import { createLostWorkBatcher, type LostContentOp, type recoveryOperations } from './lostWork'
import type { OutboxEntry, OutboxStorage } from './outboxStorage'

export interface Recovery {
  author: () => string
  plan: (lost: LostContentOp[]) => ReturnType<typeof recoveryOperations>
  complete: (report: NonNullable<OutboxEntry['report']>) => void
}

/** The timer only groups strokes. The source remains in IndexedDB until the
 * entire ordered replacement is committed, including its new operation ids. */
export function recoveryQueue(recovery: Recovery, storage: OutboxStorage, active: () => boolean,
  install: (sources: OutboxEntry[], replacements: OutboxEntry[]) => void,
  fail: (entries: OutboxEntry[]) => void) {
  const queued = new Map<string, OutboxEntry>()
  async function flush(ops: LostContentOp[]) {
    const sources = ops.map(op => queued.get(op.id)!)
    try {
      if (!active() || ops.some(op => op.userId !== recovery.author())) return
      const { operations, ...report } = recovery.plan(ops)
      if (!operations.length) throw new Error('empty recovery')
      const next = operations.map((op, i): OutboxEntry => ({
        op, roomId: sources[0].roomId, attempts: 0, nextRetryAt: 0, recovery: 'replacement',
        ...(i ? { after: operations[i - 1].id } : {}),
        ...(i === operations.length - 1 ? { report } : {}),
      }))
      const won = await storage.replace(sources, next)
      // A competing tab may already have consumed part of this batch.
      // Reload the winning ids instead of publishing a second plan.
      install(sources, won ? next : [])
    } catch (error) {
      console.error('outbox: recovery handoff failed', error)
      fail(sources)
    } finally {
      for (const op of ops) queued.delete(op.id)
    }
  }
  const batch = createLostWorkBatcher({
    onFlush: ops => { void flush(ops) }, quietMs: 800, maxWaitMs: 5000, now: Date.now,
    timers: { set: (fn, ms) => globalThis.setTimeout(fn, ms) as unknown as number, clear: id => clearTimeout(id) },
  })
  return {
    add(entry: OutboxEntry, op: LostContentOp) {
      if (queued.has(op.id)) return
      queued.set(op.id, entry)
      batch.add(op)
    },
    reset() { batch.reset(); queued.clear() },
  }
}
