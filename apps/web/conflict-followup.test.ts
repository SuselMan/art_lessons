// Findings from the second audit. Keep setup and positive controls outside
// it.fails, and remove .fails once the corresponding guarantee is implemented.
import { beforeAll, expect, it, vi } from 'vitest'
import type { Operation } from '@grafetto/shared'
import { createTestEngine, fillStroke, makeAreaClear, makeLayerAdd, readLayerPixels } from './src/engine/testing/engineTestUtils'
import { replayAnnotations } from './src/lib/annotations/annotations'
import { replayLayerState } from './src/lib/layers/layers'
import { Outbox } from './src/pages/Room/net/outbox'
import { createInMemoryOutboxStorage } from './src/pages/Room/net/outboxStorage'
import { operationRejectReason } from '../server/src/rooms/operationGate'
import { buildStructuralLog, deriveLayerIds } from '../server/src/rooms/structuralLog'

const gap = process.env.GRAFETTO_STRICT_AUDIT === '1' ? it : it.fails

const reason = (ops: Operation[], op: Operation) => {
  const structuralLog = buildStructuralLog(ops)
  return operationRejectReason({
    room: {}, operations: ops, structuralLog, ...deriveLayerIds(structuralLog), nextSeq: ops.length + 1,
    lockedLayerIds: new Set(), sharedLockedLayerIds: new Set(),
  }, { room: { ownerId: 'A' }, participants: new Map([['A', { role: 'owner' }], ['B', { role: 'member' }]]),
    targetFrozen: false, frozenUserIds: new Set() }, op.userId, op)
}
let survives: boolean
beforeAll(() => {
  const { engine } = createTestEngine({ userId: 'B' })
  const add = { ...makeLayerAdd('A', 'L'), seq: 1 }
  const paint = { ...fillStroke('B', 'L', 4, 4, 2), seq: 2 }
  const erase = makeAreaClear('A', 'L', { points: [0,0, 12,0, 12,12, 0,12] })
  engine.appendOperation(add, 'remote')
  engine.appendOperation(paint, 'remote')
  expect(readLayerPixels(engine, 'L')?.some(v => v > 0)).toBe(true)
  expect(reason([add], erase)).toBeNull()
  if (!reason([add, paint], erase)) engine.appendOperation({ ...erase, seq: 3 }, 'remote')
  const pixels = readLayerPixels(engine, 'L')
  expect(pixels).toBeDefined()
  survives = !!pixels?.some(v => v > 0)
})
gap('[short stroke area_clear] Движок · сохранность пикселей при очистке области', () => expect(survives).toBe(true))

for (const rejection of ['target_gone', 'layer_locked', 'layer_owner_locked', 'room_frozen', 'participant_frozen', 'room_closed'] as const) {
  let retained: boolean
  beforeAll(async () => {
    const storage = createInMemoryOutboxStorage()
    const source = fillStroke('B', 'L', 4, 4, 2)
    const settled = vi.fn()
    const queue = new Outbox({ roomId: 'room', storage, send: async () => ({ ok: false, reason: rejection }),
      onSettled: settled, recovery: { author: () => 'B', plan: () => { throw Error('Queue must close before the recovery timer') }, complete: vi.fn() } })
    try {
      await queue.enqueue(source)
      await vi.waitFor(() => expect(settled).toHaveBeenCalledTimes(1))
    } finally { queue.dispose() }
    const restored = new Outbox({ roomId: 'room', storage, send: vi.fn(), canSend: () => false })
    try {
      await restored.hydrate(true)
      retained = restored.pendingCount > 0 && (await storage.getAll('room')).some(e => e.op.id === source.id)
    } finally { restored.dispose() }
  })
  const test = rejection === 'target_gone' ? it : gap
  const source = { target_gone: 'layer_delete', layer_locked: 'layer_lock', layer_owner_locked: 'layer_owner_lock',
    room_frozen: null, participant_frozen: null, room_closed: null }[rejection]
  const title = source ? `[short ${source} stroke] Очередь · сохранность после перезапуска при отказе ${rejection}`
    : '[outside] ' + rejection + ' must preserve rejected work across queue restart'
  test(title, () => expect(retained).toBe(true))
}

const addNote: Operation = { type: 'annotation_add', annotationId: 'n', id: 'a', userId: 'A', timestamp: 1,
  shape: { kind: 'text', x: 1, y: 1, color: '#000000', size: 12, text: 'initial' } }
const update: Operation = { type: 'annotation_update', annotationId: 'n', id: 'b', userId: 'A', timestamp: 2, patch: { text: 'new' } }
it('note fixture applies in causal order', () => {
  expect(replayAnnotations([addNote, update]).items.n).toMatchObject({ text: 'new' })
})
gap('[short annotation_update annotation_add] Заметка · правка пришла раньше создания', () => {
  const blocked = reason([], update)
  if (!blocked) expect(replayAnnotations([update, addNote]).items.n).toMatchObject({ text: 'new' })
  else expect(blocked).toBe('server_error')
})
const folder: Operation = { type: 'folder_add', id: 'f', layerId: 'F', name: 'F', userId: 'A', timestamp: 1, seq: 1 }
const deletion: Operation = { type: 'layer_delete', id: 'd', layerIds: ['F'], visibleSeq: 1, userId: 'A', timestamp: 2, seq: 2 }
const child = makeLayerAdd('B', 'child', 'child', { parentId: 'F' })
const base = { items: {}, rootOrder: [], activeId: '', selectedIds: [] }
it('folder fixture holds the child when present', () => {
  expect(replayLayerState(base, [folder, child]).rootOrder).toEqual(['F'])
})
gap('[short layer_delete layer_add] Дерево · слой не перемещается в корень', () => {
  const ops = [folder, deletion]
  if (!reason(ops, child)) expect(replayLayerState(base, [...ops, child]).rootOrder).not.toContain('child')
  else expect(reason(ops, child)).toBe('target_gone')
})
