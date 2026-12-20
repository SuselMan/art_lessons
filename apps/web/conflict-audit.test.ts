// Audit probes for docs/qa/conflict-audit.md. Keep fixture checks outside
// expected failures so a broken setup cannot masquerade as reproduction.
import { createLostWorkBatcher, isRecoverableContentOp } from './src/pages/Room/net/lostWork'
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
  return { room: {}, lockedLayerIds: new Set<string>(), sharedLockedLayerIds: new Set<string>(),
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
  rooms.set('room', { nextSeq: 3, coveredSeqByLayer: new Map(), operationsById: new Map(history.map(op => [op.id, op])) })
  const accepted = !operationRejectReason(board(history), lesson, 'A', undo)
    && Array.isArray(await checkStrokeUndoExpiry('room', undo))
  if (accepted) b.appendOperation({ ...undo, seq: 3 }, 'remote')
  visible = hasLayerBuffer(b, 'L') && !!readLayerPixels(b, 'L')?.some(value => value > 0)

  // Reverse order: the server has already applied Undo to an empty layer.
  // This must still exercise the missing target after stale Undo is fixed.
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

it.fails('a stale Undo must not hide a peer’s painted layer without consent', () => expect(visible).toBe(true))
it.fails('a late stroke needs a live layer or a recovery verdict', () => expect(lateStrokeProtected).toBe(true))
it.fails('paper_dry between Undo and Redo must leave server and client in agreement', () => expect(redoAgrees).toBe(true))

let recoverable: boolean
let clearProtected: boolean
beforeAll(async () => {
  const storage = createInMemoryOutboxStorage()
  let scheduled: (() => void) | undefined
  let restored = false
  const batch = createLostWorkBatcher({
    onFlush: () => { restored = true }, quietMs: 800, maxWaitMs: 5000, now: () => 0,
    timers: { set: fn => { scheduled = fn; return 1 }, clear: () => { scheduled = undefined } },
  })
  const outbox = new Outbox({
    roomId: 'room', storage, send: async () => ({ ok: false, reason: 'target_gone' }),
    onSettled: (op, result) => {
      if (!result.ok && result.reason === 'target_gone' && isRecoverableContentOp(op)) batch.add(op)
    },
  })
  await outbox.enqueue(fillStroke('B', 'L', 3, 3, 1))
  await vi.waitFor(() => expect(scheduled).toBeDefined())
  batch.reset() // Room unmounted before the quiet period elapsed.
  outbox.dispose()
  recoverable = restored || !!scheduled || (await storage.getAll('room')).length > 0

  const add = makeLayerAdd('A', 'L')
  const paint = fillStroke('B', 'L', 4, 4, 3)
  const clear: Operation = { type: 'layer_clear', id: 'clear', userId: 'A', layerId: 'L', timestamp: 3 }
  const b = createTestEngine({ userId: 'B' }).engine
  b.appendOperation(add, 'remote')
  b.appendOperation(paint, 'remote')
  expect(readLayerPixels(b, 'L')?.some(value => value > 0)).toBe(true)
  if (isLocalIslandSafe(clear, new Set()) && !operationRejectReason(board([add, paint]), lesson, 'A', clear)) {
    b.appendOperation(clear, 'remote')
  }
  clearProtected = !!readLayerPixels(b, 'L')?.some(value => value > 0)
})

it.fails('a rejected stroke must survive leaving during recovery', () => expect(recoverable).toBe(true))
it.fails('an offline clear must not silently erase unseen peer pixels', () => expect(clearProtected).toBe(true))
