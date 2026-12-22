// One complete resident history per case. No compacted snapshots or database.
// Test both arrival orders, including queue durability before recovery starts.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Operation, OperationDraft, RejectReason } from '@grafetto/shared'
import { board, lesson, paints, pixels, stamp } from '../server/src/rooms/conflict.testFixture'
import { operationRejectReason } from '../server/src/rooms/operationGate'
import { checkStrokeUndoExpiry } from '../server/src/rooms/strokeUndoExpiry'
import { createTestEngine, fillStroke, readLayerPixels } from './src/engine/testing/engineTestUtils'
import { Outbox } from './src/pages/Room/net/outbox'
import { createInMemoryOutboxStorage } from './src/pages/Room/net/outboxStorage'

const rooms = vi.hoisted(() => new Map())
vi.mock('../server/src/rooms/roomRegistry.js', () => ({ rooms, flushRoomWrites: vi.fn() }))
vi.mock('../server/src/db/prisma.js', () => ({ prisma: {} }))
const gap = process.env.GRAFETTO_STRICT_AUDIT === '1' ? it : it.fails
const layerId = 'sky'
const copy: OperationDraft = { type: 'layer_duplicate', sourceId: layerId, layerId: 'copy', name: 'Copy',
  sourceOpacity: 1, sourceVisible: true, parentId: null, index: 0 }
const properties: OperationDraft[] = [
  { type: 'layer_rename', layerId, name: 'Cloud' },
  { type: 'layer_opacity', layerId, opacity: 0.5 },
  { type: 'layer_visibility', layerId, visible: false },
  { type: 'layer_move', layerIds: [layerId], parentId: 'folder', index: 0, beforeId: null },
]

async function verdict(log: Operation[], op: Operation) {
  const record = board(log)
  const reason = operationRejectReason(record, lesson, op.userId, op)
  if (reason || (op.type !== 'operation_undo' && op.type !== 'operation_redo')) return reason
  rooms.set('room', { ...record, coveredSeqByLayer: new Map(), operationsById: new Map(log.map(o => [o.id,o])) })
  try {
    const result = await checkStrokeUndoExpiry('room', op)
    return typeof result === 'string' ? result : null
  } finally { rooms.delete('room') }
}

async function race(base: Operation[], first: Operation, second: Operation, elapsed: number) {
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
    onSettled: (_, result) => responses.push(result.ok ? null : result.reason),
  })
  try {
    expect(await verdict(base, first)).toBeNull()
    expect(await verdict(base, second)).toBeNull()
    await queue.enqueue(second)
    expect(queue.pendingCount).toBe(1)
    expect(responses).toHaveLength(0)
    log.push({ ...first, seq: log.length + 1 })
    time += elapsed
    online = true
    await queue.resendAll()
    await vi.waitFor(() => expect(responses).toHaveLength(1), { interval: 2 })
  } finally { queue.dispose() }
  const retained = (await storage.getAll('room')).some(e => e.op.id === second.id && e.recovery === 'source')
  return { reason: responses[0], alive: board(log).aliveIds.has(layerId), copied: board(log).aliveIds.has('copy'), retained }
}

for (const type of ['operation_undo','operation_redo','layer_delete'] as const) {
  const add = stamp({ type: 'layer_add', layerId, name: 'Sky' }, 'A', 2)
  const base = [stamp({ type: 'folder_add', layerId: 'folder', name: 'Folder' }, 'A', 1), add]
  const remove = stamp({ type: 'layer_delete', layerIds: [layerId], visibleSeq: base.length }, 'A', 3)
  if (type === 'operation_redo') {
    base.push(remove, stamp({ type: 'operation_undo', targetOpId: remove.id }, 'A', 4))
  }
  const change = type === 'layer_delete' ? { ...remove, seq: undefined }
    : stamp({ type, targetOpId: type === 'operation_undo' ? add.id : remove.id }, 'A')
  for (const draft of [...pixels, ...properties, copy]) {
    const pixel = pixels.includes(draft)
    const peer = stamp(draft, 'B')
    if (peer.type === 'layer_duplicate') peer.visibleSeq = base.length
    else if (peer.type === 'layer_transform') peer.transforms = [{ ...peer.transforms[0], layerId }]
    else if ('layerId' in peer) peer.layerId = layerId
    if (peer.type === 'layer_move' || peer.type === 'layer_clear') peer.visibleSeq = base.length
    for (const mode of ['short','long']) {
      const elapsed = mode === 'short' ? 60000 : 60001
      for (const early of [false,true]) {
        const [first, second] = early ? [change, peer] : [peer, change]
        const key = `[${mode} ${first.type} ${second.type}]`
        describe(key, () => {
          let result: Awaited<ReturnType<typeof race>>
          beforeAll(async () => {
            expect(board(base).aliveIds.has(layerId)).toBe(true)
            expect(board([...base, { ...change, seq: base.length + 1 }]).aliveIds.has(layerId)).toBe(false)
            result = await race(base, first, second, elapsed)
          })
          const staleProperty = properties.includes(draft) && draft.type !== 'layer_move'
          const blockedCopy = draft === copy && !early && type !== 'layer_delete'
          const test = blockedCopy || (staleProperty && (early || type === 'layer_delete')) ? gap : it
          test(key + ' Сервер · решение и наличие слоя после подключения', () => {
            const reason = early ? 'target_gone' : draft === copy ? null : type === 'layer_delete' ? 'stale_delete' : pixel ? 'peer_work' : null
            if (draft === copy) expect(result.copied).toBe(!early)
            expect({ reason: result.reason, alive: result.alive }).toEqual({ reason, alive: !early && !!reason })
          })
          if (early && pixel) {
            const recovery = paints.includes(draft) ? it : gap
            recovery(key + ' Очередь · исходная правка сохранена до восстановления', () => {
              expect(result.retained).toBe(true)
            })
          }
        })
      }
    }
  }
}

// A repeated history command carries a new request ID but the same target.
// The preceding stroke must remain untouched, including after a second Undo.
const controls = ['operation_undo', 'operation_redo'] as const
for (const first of controls) for (const second of controls) {
  it(`[short ${first} ${second}] Движок · пиксели обоих штрихов после каждого шага`, () => {
    const { engine } = createTestEngine({ userId: 'B' })
    let seq = 0
    const append = (op: Operation) => engine.appendOperation({ ...op, seq: ++seq }, 'remote')
    append(stamp({ type: 'layer_add', layerId, name: 'Sky' }, 'A', 1))
    append(fillStroke('A', layerId, 2, 2, 1))
    const sample = () => Array.from(readLayerPixels(engine, layerId) ?? [])
    const one = sample()
    expect(one.some(Boolean)).toBe(true)
    const target = fillStroke('A', layerId, 6, 6, 1)
    append(target)
    const both = sample()
    expect(both).not.toEqual(one)
    const history = (type: typeof first) => {
      append(stamp({ type, targetOpId: target.id }, 'A', seq + 1))
      expect(sample()).toEqual(type === 'operation_undo' ? one : both)
    }
    if (first === 'operation_redo') history('operation_undo')
    history(first)
    history(second)
  })
}

for (const mode of ['short', 'long']) {
  const elapsed = mode === 'short' ? 60000 : 60001
  const folder = stamp({ type: 'folder_add', layerId, name: 'Sky' }, 'A', 1)
  const remove = stamp({ type: 'layer_delete', layerIds: [layerId], visibleSeq: 1 }, 'A')
  for (const type of ['layer_add', 'folder_add'] as const) {
    it(`[${mode} ${type} layer_delete] Сервер · защита нового дочернего объекта`, async () => {
      const child = stamp({ type, layerId: 'child', name: 'Child', parentId: layerId }, 'B')
      const result = await race([folder], child, remove, elapsed)
      expect(result).toMatchObject({ reason: 'stale_delete', alive: true })
    })
  }
  it(`[${mode} layer_delete layer_delete] Сервер · повторное удаление той же цели`, async () => {
    const add = stamp({ type: 'layer_add', layerId, name: 'Sky' }, 'A', 1)
    const other = stamp({ type: 'layer_delete', layerIds: [layerId], visibleSeq: 1 }, 'B')
    expect(await race([add], remove, other, elapsed)).toMatchObject({ reason: 'target_gone', alive: false })
  })
}

// Check a nonempty layer as well: removing the teacher's work visually must
// not strip their ability to undo the erasure later.
for (const draft of pixels.filter(op => !paints.includes(op))) {
  it(`[short ${draft.type} operation_undo] Сервер · защита истории уже нарисованного штриха`, async () => {
    const add = stamp({ type: 'layer_add', layerId, name: 'Sky' }, 'A', 1)
    const paint = { ...fillStroke('B', layerId, 4, 4, 2), seq: 2 }
    const edit = stamp(draft, 'B', 3)
    if (edit.type === 'layer_transform') edit.transforms = [{ ...edit.transforms[0], layerId }]
    else if ('layerId' in edit) edit.layerId = layerId
    if (edit.type === 'layer_clear') edit.visibleSeq = 2
    const undo = stamp({ type: 'operation_undo', targetOpId: add.id }, 'A')
    expect(await verdict([add], paint)).toBeNull()
    expect(await verdict([add, paint], edit)).toBeNull()
    expect(await verdict([add, paint, edit], undo)).toBe('peer_work')
  })
}
