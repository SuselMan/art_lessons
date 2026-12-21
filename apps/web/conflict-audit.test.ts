// Audit probes for docs/qa/conflict-audit.md. Keep fixture checks outside
// expected failures so a broken setup cannot masquerade as reproduction.
import { Outbox } from './src/pages/Room/net/outbox'
import { createInMemoryOutboxStorage } from './src/pages/Room/net/outboxStorage'
import { isLocalIslandSafe } from './src/pages/Room/net/optimism'
import { beforeAll, expect, it, vi } from 'vitest'
import type { Operation } from '@grafetto/shared'
import { createTestEngine, fillStroke, hasLayerBuffer, makeLayerAdd, readLayerPixels } from './src/engine/testing/engineTestUtils'
import { operationRejectReason } from '../server/src/rooms/operationGate'
import { buildStructuralLog, deriveLayerIds } from '../server/src/rooms/structuralLog'
import { checkStrokeUndoExpiry } from '../server/src/rooms/strokeUndoExpiry'

const rooms = vi.hoisted(() => new Map())
vi.mock('../server/src/rooms/roomRegistry.js', () => ({ rooms, flushRoomWrites: vi.fn() }))
vi.mock('../server/src/db/prisma.js', () => ({ prisma: {} }))

const lesson = {
  room: { ownerId: 'A' }, participants: new Map([['A', { role: 'owner' as const }], ['B', { role: 'member' as const }]]),
  targetFrozen: false, frozenUserIds: new Set<string>(),
}
function board(ops: Operation[]) {
  return { room: {}, structuralLog: buildStructuralLog(ops), operations: ops, nextSeq: ops.length + 1, lockedLayerIds: new Set<string>(), sharedLockedLayerIds: new Set<string>(),
    ...deriveLayerIds(buildStructuralLog(ops)) }
}

let visible: boolean
let lateStrokeProtected: boolean
let redoAgrees: boolean

beforeAll(async () => {
  const outgoing: Operation[] = []
  const a = createTestEngine({ userId: 'A', onLocalOperation: op => outgoing.push(op) }).engine
  const b = createTestEngine({ userId: 'B' }).engine
  const add = { ...makeLayerAdd('A', 'L'), seq: 1 }
  const paint = { ...fillStroke('B', 'L', 4, 4, 3), seq: 2 }
  a.appendOperation(add, 'remote')
  b.appendOperation(add, 'remote')
  b.appendOperation(paint, 'remote')
  expect(readLayerPixels(b, 'L')?.some(value => value > 0)).toBe(true)
  expect(a.peekUndo()).toEqual({ layerId: 'L', hasOtherContent: false })
  a.undo()
  const undo = outgoing[0]
  if (undo?.type !== 'operation_undo' || undo.targetOpId !== add.id) throw new Error('Missing structural Undo')
  const history = [add, paint]
  rooms.set('room', { ...board(history), structuralLog: buildStructuralLog(history), operations: history, nextSeq: 3, coveredSeqByLayer: new Map(), operationsById: new Map(history.map(op => [op.id, op])) })
  expect(operationRejectReason(board(history), lesson, 'A', undo)).toBeFalsy()
  const verdict = await checkStrokeUndoExpiry('room', undo)
  expect(verdict).toBe('peer_work')
  const accepted = Array.isArray(verdict)
  if (accepted) b.appendOperation({ ...undo, seq: 3 }, 'remote')
  visible = hasLayerBuffer(b, 'L') && !!readLayerPixels(b, 'L')?.some(value => value > 0)

  // Reverse order: the server has already applied Undo to an empty layer.
  // This must still exercise the missing target after stale Undo is fixed.
  rooms.set('room', { ...board([add]), structuralLog: buildStructuralLog([add]), operations: [add],
    nextSeq: 2, coveredSeqByLayer: new Map(), operationsById: new Map([[add.id, add]]) })
  expect(await checkStrokeUndoExpiry('room', undo)).toEqual([])
  const current = board([add, { ...undo, seq: 2 }])
  expect(current.aliveIds.has('L')).toBe(false)
  lateStrokeProtected = operationRejectReason(current, lesson, 'B', fillStroke('B', 'L', 2, 2, 1)) === 'target_gone'

  const dry: Operation = { type: 'paper_dry', userId: 'A', id: 'dry', timestamp: 5 }
  a.appendOperation(dry)
  a.redo()
  const redo = outgoing.find(op => op.type === 'operation_redo')
  const server = board(redo ? [add, undo, dry, redo] : [add, undo, dry])
  redoAgrees = !!redo && server.aliveIds.has('L') && hasLayerBuffer(a, 'L')
})

it('[short stroke operation_undo] Обычная комната · видимость чужого рисунка после Undo', () => expect(visible).toBe(true))
it('[short operation_undo stroke] Сервер · поздний штрих после отмены слоя', () => expect(lateStrokeProtected).toBe(true))
it('[short paper_dry operation_redo] Движок и сервер · возврат слоя после сушки', () => expect(redoAgrees).toBe(true))

let recoverable: boolean
let clearProtected: boolean
beforeAll(async () => {
  const storage = createInMemoryOutboxStorage()
  const plan = vi.fn(() => { throw new Error('left before debounce') })
  const outbox = new Outbox({
    roomId: 'room', storage, send: async () => ({ ok: false, reason: 'target_gone' }),
    recovery: { author: () => 'B', plan, complete: vi.fn() },
  })
  const source = fillStroke('B', 'L', 3, 3, 1)
  await outbox.enqueue(source)
  await vi.waitFor(async () => expect((await storage.getAll('room'))[0]?.recovery).toBe('source'))
  outbox.dispose()
  expect(plan).not.toHaveBeenCalled()
  recoverable = (await storage.getAll('room')).some(entry => entry.op.id === source.id)

  const add = { ...makeLayerAdd('A', 'L'), seq: 1 }
  const paint = { ...fillStroke('B', 'L', 4, 4, 3), seq: 2 }
  const clear: Operation = { type: 'layer_clear', visibleSeq: 1, id: 'clear', userId: 'A', layerId: 'L', timestamp: 3 }
  const b = createTestEngine({ userId: 'B' }).engine
  b.appendOperation(add, 'remote')
  b.appendOperation(paint, 'remote')
  expect(readLayerPixels(b, 'L')?.some(value => value > 0)).toBe(true)
  expect(isLocalIslandSafe(clear, new Set())).toBe(false)
  const refusal = operationRejectReason(board([add, paint]), lesson, 'A', clear)
  expect(refusal).toBe('stale_clear')
  if (!refusal) {
    b.appendOperation(clear, 'remote')
  }
  clearProtected = !!readLayerPixels(b, 'L')?.some(value => value > 0)
})

it('[short layer_delete stroke] Очередь · выход до восстановления при потере слоя', () => expect(recoverable).toBe(true))
it('[short stroke layer_clear] Движок · сохранность пикселей при очистке слоя', () => expect(clearProtected).toBe(true))
