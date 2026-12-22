import { beforeAll, describe, expect, it, vi } from 'vitest'
import { isTransientReject, type Operation, type OperationDraft } from '@grafetto/shared'
import { pixels, stamp } from '../server/src/rooms/conflict.testFixture'
import { doneOperationsFromHistory } from './src/engine'
import { Outbox } from './src/pages/Room/net/outbox'
import { createInMemoryOutboxStorage } from './src/pages/Room/net/outboxStorage'
import { gate } from './conflict-historyGate.testFixture'
import { add, checkEffects, folder, gap, layerId, locks, note, notes, properties, request, rule, times, tree } from './conflict-cases.testFixture'

const base = [stamp({ ...add, layerId: 'lower' }, 'A', 1)]
const place = { parentId: null, index: 0, visibleSeq: 2 }
const copy: OperationDraft = { type: 'layer_duplicate', ...place, sourceId: layerId,
  layerId: 'copy', name: 'Copy', sourceOpacity: 1, sourceVisible: true }
const merge: OperationDraft = { type: 'layer_merge', ...place, layerId: 'merged', name: 'Merged',
  sources: [{ id: 'lower', opacity: 1 }, { id: layerId, opacity: 1 }] }
const undo: OperationDraft = { type: 'operation_undo', targetOpId: 'creator' }
const cases: [OperationDraft, OperationDraft[]][] = [
  [add, [...pixels, ...properties, ...locks, copy, merge, undo]],
  [folder, [undo]],
  [note, notes.slice(1)],
]

// Simulate two delivery paths. Keep the dependent request in the actual
// outbox, including its retry and durable entry if the creator arrives late.
async function deliver(creator: Operation, child: Operation, early: boolean, elapsed: number) {
  const log = [...base]
  const created = { ...creator, seq: 2 }
  expect(await gate(base, creator)).toBeNull()
  expect(await gate([...base, created], child)).toBeNull()
  const storage = createInMemoryOutboxStorage()
  let now = child.timestamp
  let online = false
  let retry: (() => void) | undefined
  let delay = 0
  const ack = vi.fn()
  const sent: string[] = []
  const queue = new Outbox({
    roomId: 'room', storage, now: () => now, canSend: () => online,
    schedule: (fn, ms) => { retry = fn; delay = ms }, onSettled: ack,
    send: async op => {
      const reason = await gate(log, op)
      sent.push(op.id)
      if (reason) return { ok: false, reason }
      const seq = log.length + 1
      log.push({ ...op, seq })
      return { ok: true, seq }
    },
  })
  try {
    await queue.enqueue(child)
    expect(sent).toHaveLength(0)
    if (!early) log.push(created)
    online = true
    now += elapsed
    await queue.resendAll()
    await vi.waitFor(() => expect(!!retry || ack.mock.calls.length === 1).toBe(true), { interval: 2 })
    const waiting = !!retry && !ack.mock.calls.length && queue.pendingCount === 1 &&
      (await storage.getAll('room')).some(e => e.op.id === child.id)
    const premature = log.some(op => op.id === child.id)
    const rejected = ack.mock.calls[0]?.[1].ok === false
    if (early) log.push({ ...creator, seq: log.length + 1 })
    if (retry) {
      expect(isTransientReject((await gate(base, child))!)).toBe(true)
      now += delay
      retry()
      await vi.waitFor(() => expect(ack).toHaveBeenCalledTimes(1), { interval: 2 })
    }
    return { log, sent, waiting, premature, rejected, pending: queue.pendingCount, accepted: ack.mock.calls[0][1].ok }
  } finally { queue.dispose() }
}

for (const [source, children] of cases) for (const draft of children) {
  const creator = request(source, 'A', 1, 'creator')
  const child = request(draft, 'A', 2, 'child')
  for (const early of [false, true]) for (const [mode, elapsed] of times) {
    const [a, b] = early ? [child, creator] : [creator, child]
    const key = `[${mode} ${a.type} ${b.type}]`
    describe(key, () => {
      let result: Awaited<ReturnType<typeof deliver>>
      beforeAll(async () => {
        expect(rule(a, b, elapsed)).toBe(early ? 4 : 1)
        result = await deliver(creator, child, early, elapsed)
      })
      if (early) {
        const terminal = ['layer_transform', 'layer_clear', 'layer_duplicate', 'layer_merge', 'operation_undo'].includes(child.type)
        const inOrder = terminal || child.type === 'stroke' ? it : gap
        const durable = terminal ? gap : it
        inOrder(key + ' Сервер · до создания цели зависимая команда не попадает в журнал', () => {
          expect(result.premature).toBe(false)
        })
        durable(key + ' Сервер · нет окончательного отказа до создания цели', () => {
          expect(result.rejected).toBe(false)
        })
      }
      const test = early && draft.type !== 'stroke' ? gap : it
      test(key + ' Зависимость · порядок записи, тот же ID и применение ровно один раз', () => {
        expect(result.waiting).toBe(early)
        expect(result.sent).toEqual(early ? ['child', 'child'] : ['child'])
        expect(result.accepted).toBe(true)
        expect(result.pending).toBe(0)
        expect(result.log.slice(1).map(o => o.id)).toEqual(['creator', 'child'])
        const done = doneOperationsFromHistory(result.log)
        const layers = tree(done)
        if (draft === undo) expect(layers.items[source === add ? layerId : 'group']).toBeUndefined()
        else if (draft === merge) {
          expect(layers.items.merged).toBeDefined()
          expect(layers.items.sky).toBeUndefined()
          expect(layers.items.lower).toBeUndefined()
        } else if (draft === copy) {
          expect(layers.items.copy).toBeDefined()
          expect(layers.items.sky).toBeDefined()
        } else {
          if (source === add) expect(layers.items.sky).toBeDefined()
          checkEffects(done, [child])
        }
      })
    })
  }
}
