import { expect, vi } from 'vitest'
import type { Operation, RejectReason } from '@grafetto/shared'
import { Outbox } from './src/pages/Room/net/outbox'
import { createInMemoryOutboxStorage } from './src/pages/Room/net/outboxStorage'

export async function reconnectPair(
  verdict: (log: Operation[], op: Operation) => Promise<RejectReason | null>,
  base: Operation[], first: Operation, second: Operation, elapsed: number) {
  const log = [...base]
  const storage = createInMemoryOutboxStorage()
  let online = false
  let time = second.timestamp
  const responses: (RejectReason | null)[] = []
  const queue = new Outbox({
    roomId: 'room', storage, now: () => time, canSend: () => online,
    recovery: { author: () => second.userId, complete: vi.fn(), plan: () => { throw Error('Unexpected recovery timer') } },
    send: async op => {
      const reason = await verdict(log, op)
      if (reason) return { ok: false, reason }
      const seq = log.length + 1
      log.push({ ...op, seq })
      return { ok: true, seq }
    },
    // A conflicting offline edit can be parked for a fork instead of
    // settling. Observe that verdict only after the durable handoff.
    onReviewHeld: (ops, reason) => {
      expect(ops.map(op => op.id)).toEqual([second.id])
      responses.push(reason)
    },
    onSettled: (_, result) => responses.push(result.ok ? null : result.reason),
  })
  try {
    expect(await verdict(base, first)).toBeNull()
    // Redo can be queued locally before its prerequisite Undo reaches the server.
    const needsUndo = first.type === 'operation_undo' && second.type === 'operation_redo' &&
      first.targetOpId === second.targetOpId && base.some(op => op.id === first.targetOpId && op.type === 'stroke')
    expect(await verdict(base, second)).toBe(needsUndo ? 'history_expired' : null)
    await queue.enqueue(second)
    expect(queue.pendingCount).toBe(1)
    expect(responses).toHaveLength(0)
    log.push({ ...first, seq: log.length + 1 })
    time += elapsed
    online = true
    await queue.resendAll()
    await vi.waitFor(() => expect(responses).toHaveLength(1), { interval: 2 })
  } finally { queue.dispose() }
  const saved = (await storage.getAll('room')).find(e => e.op.id === second.id)
  const parked = saved?.recovery === 'blocked' && saved.offlineBase !== undefined &&
    !!saved.heldReason && saved.heldReason === responses[0]
  const retained = saved?.recovery === 'source' || parked
  return { reason: responses[0], log, retained }
}
