import { describe, expect, it, vi } from 'vitest'
import type { Operation, SendResult, StrokeOperation } from '@grafetto/shared'
import { Outbox } from './outbox'
import { createInMemoryOutboxStorage } from './outboxStorage'

const stroke: StrokeOperation = { type: 'stroke', id: 's', layerId: 'old', userId: 'A', timestamp: 1,
  tool: 'pencil', preset: 'HB', color: [0, 0, 0], dabs: [] }
const gone = { ok: false, reason: 'target_gone' } as const
const ok = { ok: true, seq: 4 } as const
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve() }

function setup() {
  const storage = createInMemoryOutboxStorage()
  const send = vi.fn(async (op: Operation): Promise<SendResult> => op.id === 's' ? gone : ok)
  const recovery = {
    author: () => 'A',
    plan: vi.fn(() => ({
      operations: [{ type: 'layer_add', id: 'add', userId: 'A', timestamp: 2, layerId: 'new', name: 'Recovered' },
        { ...stroke, id: 'copy', layerId: 'new' }] satisfies Operation[],
      restoredLayerIds: ['new'], layerNames: ['Sky'],
    })),
    complete: vi.fn(),
  }
  const open = (roomId = 'room') => new Outbox({ storage, roomId, send, recovery, schedule: () => {} })
  return { storage, send, recovery, open }
}

describe('durable recovery', () => {
  it('keeps restored Undo and Redo ahead of later strokes during publication', async () => {
    const { storage, open, send } = setup()
    const undo = { id: 'u', type: 'operation_undo', targetOpId: 's', userId: 'A', timestamp: 2 } as const
    const ops = [stroke, undo, { ...undo, id: 'r', type: 'operation_redo' as const, timestamp: 3 },
      { ...stroke, id: 'later', timestamp: 4 }]
    for (const op of ops) await storage.put({ op, roomId: 'room', attempts: 0, nextRetryAt: 0 })
    send.mockResolvedValue(ok)
    const queue = open()
    await queue.resendAll()
    await flush()
    expect(send.mock.calls.map(([op]) => op.id)).toEqual(['s', 'u', 'r', 'later'])
    expect(queue.pendingCount).toBe(0)
    queue.dispose()
  })

  it('does not age an offline Undo out of server history while drawing continues', async () => {
    const { storage, open, send } = setup()
    const undo = { id: 'u', type: 'operation_undo' as const, targetOpId: 's', userId: 'A', timestamp: 2 }
    const backlog = Array.from({ length: 250 }, (_, i) => ({ ...stroke, id: String(i), timestamp: i + 3 }))
    for (const op of [stroke, undo, ...backlog]) {
      await storage.put({ op, roomId: 'room', attempts: 0, nextRetryAt: 0 })
    }
    let release!: () => void
    const ack = new Promise<void>(resolve => { release = resolve })
    send.mockImplementation(async op => {
      if (op.id === 's') await ack
      return ok
    })
    const queue = open()
    await queue.resendAll()
    await queue.enqueue({ ...stroke, id: 'live', timestamp: 300 })
    await flush()
    expect(send.mock.calls.map(([op]) => op.id)).toEqual(['s'])
    release()
    await queue.whenIdle(2000)
    expect(send.mock.calls.map(([op]) => op.id)).toEqual(['s', 'u', ...backlog.map(op => op.id), 'live'])
    expect(queue.pendingCount).toBe(0)
    queue.dispose()
  })

  it.each(['s', 'u'])('preserves the history boundary when %s needs a retry', async slow => {
    const { storage, recovery, send } = setup()
    const retries: Array<() => void> = []
    const queue = new Outbox({ storage, roomId: 'room', recovery, send, schedule: fn => retries.push(fn) })
    let failed = false
    send.mockImplementation(async op => {
      if (!failed && op.id === slow) {
        failed = true
        return { ok: false, reason: 'server_error' }
      }
      return ok
    })
    for (const op of [stroke, { id: 'u', type: 'operation_undo' as const, targetOpId: 's', userId: 'A', timestamp: 2 },
      { ...stroke, id: 'later', timestamp: 3 }]) {
      await storage.put({ op, roomId: 'room', attempts: 0, nextRetryAt: 0 })
    }
    await queue.resendAll()
    await flush()
    expect(send.mock.calls.map(([op]) => op.id)).toEqual(slow === 's' ? ['s'] : ['s', 'u'])
    retries[0]!()
    await flush()
    expect(send.mock.calls.map(([op]) => op.id)).toEqual(slow === 's' ? ['s', 's', 'u', 'later'] : ['s', 'u', 'u', 'later'])
    expect(queue.pendingCount).toBe(0)
    queue.dispose()
  })

  it.each(['first', 'last'])('keeps an undone gesture together when the %s part is slow', async slow => {
    vi.useFakeTimers()
    try {
      const { storage, open, send, recovery } = setup()
      const part = { ...stroke, strokeId: 'gesture' }
      for (const op of [{ ...part, id: 'first' }, { ...part, id: 'last', timestamp: 2 },
        { id: 'u', type: 'operation_undo' as const, targetOpId: 'last', userId: 'A', timestamp: 3 }]) {
        await storage.put({ op, roomId: 'room', attempts: 0, nextRetryAt: 0 })
      }
      send.mockImplementation(async op => {
        if (op.id === slow) await new Promise(resolve => setTimeout(resolve, 1200))
        return op.type === 'stroke' && op.layerId === 'old' ? gone : ok
      })
      const queue = open()
      await queue.resendAll()
      await vi.advanceTimersByTimeAsync(2500)
      expect(recovery.plan).not.toHaveBeenCalled()
      expect(send.mock.calls.map(([op]) => op.id)).toEqual(['first', 'last'])
      expect(await storage.getAll()).toEqual([])
      expect(queue.pendingCount).toBe(0)
      queue.dispose()
    } finally { vi.useRealTimers() }
  })

  it.each([false, true])('folds offline history before publishing recovered work (redo %s)', async redo => {
    vi.useFakeTimers()
    try {
      const { storage, open, send } = setup()
      const undo = { id: 'u', type: 'operation_undo', targetOpId: 's', userId: 'A', timestamp: 2 } as const
      for (const op of [stroke, undo, ...(redo ? [{ ...undo, id: 'r', type: 'operation_redo' as const, timestamp: 3 }] : [])]) {
        await storage.put({ op, roomId: 'room', attempts: 0, nextRetryAt: 0 })
      }
      const queue = open()
      await queue.resendAll()
      await vi.advanceTimersByTimeAsync(801)
      expect(send.mock.calls.map(([op]) => op.id)).toEqual(redo ? ['s', 'add', 'copy'] : ['s'])
      expect(await storage.getAll()).toEqual([])
      expect(queue.pendingCount).toBe(0)
      queue.dispose()
    } finally { vi.useRealTimers() }
  })

  it.each(['stale_clear', 'stale_delete'] as const)('retries the reviewed version after a lost ack and stops on %s', async reason => {
    const { storage, open, send, recovery } = setup()
    const common = { id: 'reviewed', userId: 'A', timestamp: 2, visibleSeq: 3 }
    const reviewed = reason === 'stale_clear'
      ? { ...common, type: 'layer_clear' as const, layerId: 'old' }
      : { ...common, type: 'layer_delete' as const, layerIds: ['old'] }
    send.mockRejectedValueOnce(new Error('lost ack')).mockResolvedValueOnce({ ok: false, reason })
    const first = open()
    await first.enqueue(reviewed)
    await flush()
    first.dispose()
    const next = open()
    await next.resendAll()
    await flush()
    await next.resendAll()
    await flush()
    expect(send.mock.calls.map(([op]) => op)).toEqual([reviewed, reviewed])
    expect(await storage.getAll()).toEqual([])
    expect(recovery.plan).not.toHaveBeenCalled()
    next.dispose()
  })

  it('resumes before the timer, waits for the layer, reuses the same copy after a lost ack', async () => {
    vi.useFakeTimers()
    try {
      const { storage, open, send, recovery } = setup()
      const first = open()
      await first.enqueue(stroke)
      await flush()
      first.dispose()
      expect(await storage.getAll()).toMatchObject([{ op: { id: 's' }, recovery: 'source' }])
      const other = open('other')
      await other.resendAll()
      other.dispose()
      const next = open()
      send.mockResolvedValueOnce(ok).mockRejectedValueOnce(new Error('ack lost'))
      await next.resendAll()
      await next.resendAll()
      await vi.advanceTimersByTimeAsync(801)
      expect(send.mock.calls.map(([op]) => op.id)).toEqual(['s', 'add', 'copy'])
      next.dispose()
      const last = open()
      await last.resendAll()
      await flush()
      expect(send.mock.calls.map(([op]) => op.id)).toEqual(['s', 'add', 'copy', 'copy'])
      expect(recovery.complete).toHaveBeenCalledTimes(1)
      expect(await storage.getAll()).toEqual([])
      last.dispose()
    } finally { vi.useRealTimers() }
  })

  it('keeps the original when the replacement transaction aborts and can retry later', async () => {
    vi.useFakeTimers()
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const { storage, open, send } = setup()
      const queue = open()
      await queue.enqueue(stroke)
      await flush()
      vi.spyOn(storage, 'replace').mockRejectedValueOnce(new Error('quota'))
      await vi.advanceTimersByTimeAsync(801)
      expect(await storage.getAll()).toMatchObject([{ op: stroke, recovery: 'source' }])
      expect(queue.stalledCount).toBe(1)
      await queue.resendAll()
      await vi.advanceTimersByTimeAsync(801)
      expect(send.mock.calls.map(([op]) => op.id)).toEqual(['s', 'add', 'copy'])
      expect(await storage.getAll()).toEqual([])
      queue.dispose()
    } finally { error.mockRestore(); vi.useRealTimers() }
  })

  it('isolates the saved author and never publishes two plans from competing tabs', async () => {
    vi.useFakeTimers()
    try {
      const { storage, open, send, recovery } = setup()
      const initial = open()
      await initial.enqueue(stroke)
      await flush()
      initial.dispose()
      recovery.author = () => 'B'
      const other = open()
      await other.resendAll()
      await vi.advanceTimersByTimeAsync(801)
      expect(recovery.plan).not.toHaveBeenCalled()
      other.dispose()
      recovery.author = () => 'A'
      const one = open(), two = open()
      await Promise.all([one.resendAll(), two.resendAll()])
      await vi.advanceTimersByTimeAsync(801)
      expect(send.mock.calls.map(([op]) => op.id)).toEqual(['s', 'add', 'copy'])
      expect(await storage.getAll()).toEqual([])
      one.dispose()
      two.dispose()
    } finally { vi.useRealTimers() }
  })

  it('keeps a refused replacement and its dependent stroke without recursive recovery', async () => {
    vi.useFakeTimers()
    try {
      const { storage, open, send, recovery } = setup()
      send.mockResolvedValue(gone)
      const queue = open()
      await queue.enqueue(stroke)
      await vi.advanceTimersByTimeAsync(801)
      queue.dispose()
      const next = open()
      await next.resendAll()
      await vi.advanceTimersByTimeAsync(1601)
      expect(send.mock.calls.map(([op]) => op.id)).toEqual(['s', 'add'])
      expect(recovery.complete).not.toHaveBeenCalled()
      expect(next.stalledCount).toBe(2)
      expect((await storage.getAll()).sort((a, b) => a.op.id.localeCompare(b.op.id))).toMatchObject([
        { op: { id: 'add' }, recovery: 'blocked' }, { op: { id: 'copy' }, after: 'add' },
      ])
      next.dispose()
    } finally { vi.useRealTimers() }
  })
})

it('retires a legacy rejected clear without erasing any recovered marks', async () => {
  const { storage, open, send, recovery } = setup()
  await storage.put({ op: { id: 'legacy', type: 'layer_clear', layerId: 'old', userId: 'A', timestamp: 0 },
    roomId: 'room', recovery: 'source', attempts: 0, nextRetryAt: 0 })
  const box = open()
  await box.resendAll()
  await flush()
  expect(await storage.getAll()).toEqual([])
  expect(send).not.toHaveBeenCalled()
  expect(recovery.plan).not.toHaveBeenCalled()
  box.dispose()
})

describe('offline layer reviews', () => {
  const remove = { type: 'layer_delete', layerIds: ['old'], userId: 'A', id: 'delete', timestamp: 2, visibleSeq: 3 } as const
  const deletion: Operation = { ...remove, layerIds: [...remove.layerIds] }
  it('persists the contiguous ACK prefix through restart without swallowing an unseen edit', async () => {
    const { storage, open, send } = setup()
    const first = open()
    first.noteDisconnect()
    await first.enqueue(stroke)
    await first.enqueue(deletion)
    await first.enqueue({ ...stroke, id: 'later', timestamp: 3 })
    send.mockResolvedValueOnce(ok).mockRejectedValueOnce(new Error('lost connection'))
    await first.resendAll()
    await flush()
    expect(send.mock.calls[1][0]).toMatchObject({ visibleSeq: 4 })
    first.dispose()
    const second = open()
    send.mockResolvedValueOnce({ ok: false, reason: 'stale_delete' })
    await second.resendAll()
    await flush()
    expect(send.mock.calls.map(([op]) => op.id)).toEqual(['s', 'delete', 'delete'])
    expect(second.heldChanges().forkBase).toBe(4)
    expect(await storage.getAll('room')).toHaveLength(2)
    second.dispose()
    const third = open()
    await third.resendAll()
    await flush()
    const create = vi.fn(async () => 'copy')
    expect(await third.forkHeldChanges(create)).toBe('copy')
    expect(create).toHaveBeenCalledWith('room', 4)
    expect(await storage.getAll('room')).toEqual([])
    const edits = await storage.getAll('copy')
    expect(edits.map(e => e.op.type)).toEqual(['layer_delete', 'stroke'])
    expect(edits.map(e => e.op.id)).not.toContain('delete')
    third.dispose()
  })

  it('never advances a destructive review past a missing peer sequence', async () => {
    const { open, send, storage } = setup()
    const queue = open()
    queue.noteDisconnect()
    await queue.enqueue(stroke)
    await queue.enqueue(deletion)
    send.mockResolvedValueOnce({ ok: true, seq: 5 }).mockResolvedValueOnce({ ok: false, reason: 'stale_delete' })
    await queue.resendAll()
    await flush()
    expect(send.mock.calls[1][0]).toMatchObject({ visibleSeq: 3 })
    expect(queue.heldChanges().forkBase).toBe(3)
    await queue.forkHeldChanges(async () => 'copy')
    expect((await storage.getAll('copy')).map(e => e.op.type)).toEqual(['stroke', 'layer_delete'])
    queue.dispose()
  })

  it('keeps offline history linked when a source conflict precedes a deletion', async () => {
    const { open, send, storage } = setup()
    const queue = open()
    queue.noteDisconnect()
    await queue.enqueue({ ...stroke, reviewedSeq: 3 })
    await queue.enqueue({ type: 'operation_undo', targetOpId: 's', id: 'undo', timestamp: 2, userId: 'A' })
    await queue.enqueue(deletion)
    send.mockResolvedValueOnce({ ok: false, reason: 'stale_source' })
    await queue.resendAll()
    await flush()
    expect(send).toHaveBeenCalledTimes(1)
    expect(await queue.forkHeldChanges(async () => 'copy')).toBe('copy')
    const edits = await storage.getAll('copy')
    expect(edits.map(e => e.op.type)).toEqual(['stroke', 'operation_undo', 'layer_delete'])
    expect(edits[1].op).toMatchObject({ targetOpId: edits[0].op.id })
    queue.dispose()
  })

  it('advances consecutive offline reviews, respecting same-millisecond order', async () => {
    const { open, send } = setup()
    const queue = open()
    queue.noteDisconnect()
    await queue.enqueue(stroke)
    await queue.enqueue({ ...stroke, type: 'layer_clear', id: 'clear', timestamp: 2, visibleSeq: 3 })
    await queue.enqueue(deletion)
    queue.dispose()
    let seq = 3
    send.mockImplementation(async () => ({ ok: true, seq: ++seq }))
    const restored = open()
    await restored.resendAll()
    await flush()
    expect(send.mock.calls.map(([op]) => [op.id, 'visibleSeq' in op && op.visibleSeq])).toEqual([
      ['s', false], ['clear', 4], ['delete', 5],
    ])
    expect(restored.pendingCount).toBe(0)
    restored.dispose()
  })
})

describe('reviewing a deletion behind a burst of local undos', () => {
  it.each([
    { undoSeq: 4, visible: true, expected: 5 },
    { undoSeq: 5, visible: true, expected: 3 },
    { undoSeq: 4, visible: false, expected: 4 },
  ])('advances only across contiguous applied edits ($undoSeq, $visible)', async ({ undoSeq, visible, expected }) => {
    const { open, send } = setup()
    const queue = open()
    let release!: () => void
    send.mockImplementationOnce(() => new Promise(resolve => {
      release = () => resolve({ ok: true, seq: undoSeq })
    })).mockResolvedValueOnce({ ok: true, seq: undoSeq + 1 })
    await queue.enqueue({ id: 'u', type: 'operation_undo', targetOpId: 'earlier', userId: 'A', timestamp: 2 })
    await queue.enqueue({ ...stroke, id: 'paint' })
    const reviewedIds = queue.captureApplied(new Set(visible ? ['u', 'paint'] : ['u']))
    await queue.enqueue({ type: 'layer_delete', layerIds: ['old'], visibleSeq: 3,
      userId: 'A', id: 'delete', timestamp: 3 }, { reviewedIds })
    expect(send).toHaveBeenCalledTimes(1)
    release()
    await flush()
    expect(send.mock.calls[2][0]).toMatchObject({ type: 'layer_delete', visibleSeq: expected })
  })
})
