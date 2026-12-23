import { createLostWorkBatcher, type LostContentOp, type recoveryOperations } from './lostWork'
import type { OutboxEntry, OutboxStorage } from './outboxStorage'

export interface Recovery {
  author: () => string
  plan: (lost: LostContentOp[]) => ReturnType<typeof recoveryOperations>
  complete: (report: NonNullable<OutboxEntry['report']>) => void
}

export function recoveredContent(ops: LostContentOp[], pending: Iterable<OutboxEntry>) {
  const history: OutboxEntry[] = []
  const targets = new Map(ops.map(op => [op.id, op]))
  const hidden = new Set<LostContentOp>()
  for (const entry of [...pending].sort((a, b) => a.op.timestamp - b.op.timestamp)) {
    const { op } = entry
    if (op.type !== 'operation_undo' && op.type !== 'operation_redo') continue
    const target = targets.get(op.targetOpId)
    if (!target || target.userId !== op.userId) continue
    history.push(entry)
    for (const part of ops) {
      if (part !== target && !(target.type === 'stroke' && target.strokeId &&
        part.type === 'stroke' && part.strokeId === target.strokeId)) continue
      if (op.type === 'operation_undo') hidden.add(part)
      else hidden.delete(part)
    }
  }
  return { history, visible: ops.filter(op => !hidden.has(op)) }
}

/** The timer only groups strokes. The source remains in IndexedDB until the
 * entire ordered replacement is committed, including its new operation ids. */
export function recoveryQueue(recovery: Recovery, storage: OutboxStorage, active: () => boolean, pending: () => Iterable<OutboxEntry>,
  install: (sources: OutboxEntry[], replacements: OutboxEntry[] | null) => void,
  fail: (entries: OutboxEntry[]) => void) {
  const queued = new Map<string, OutboxEntry>()
  async function flush(ops: LostContentOp[]) {
    const sources = ops.map(op => queued.get(op.id)!)
    try {
      if (!active() || ops.some(op => op.userId !== recovery.author())) return
      // Consume local history in the same transaction. Publishing a copy and
      // undoing it later would briefly expose ink the author already removed.
      const { history, visible } = recoveredContent(ops, pending())
      sources.push(...history)
      const { operations, ...report } = visible.length ? recovery.plan(visible)
        : { operations: [], layerNames: [], restoredLayerIds: [] }
      if (visible.length && !operations.length) throw new Error('empty recovery')
      const next = operations.map((op, i): OutboxEntry => ({
        op, roomId: sources[0].roomId, attempts: 0, nextRetryAt: 0, recovery: 'replacement',
        ...(i ? { after: operations[i - 1].id } : {}),
        ...(i === operations.length - 1 ? { report } : {}),
      }))
      const won = await storage.replace(sources, next)
      // A competing tab may already have consumed part of this batch.
      // Reload the winning ids instead of publishing a second plan.
      install(sources, won ? next : null)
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
