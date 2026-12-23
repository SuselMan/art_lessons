import { GLAZE_REF } from '@grafetto/shared'
// Admission probes, not rendering or transport tests. The expected decisions
// come from the review page. A fixed mismatch must turn into a normal test.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { assignmentLayerId, isTransientReject, type Operation } from '@grafetto/shared'
import { beforeAll, expect, it, vi } from 'vitest'
import { operationRejectReason, type GateBoard } from './operationGate.js'
import { fixtureStrokeUndos, lesson, board, stamp, layerId, paints, pixels } from './conflict.testFixture.js'
import { checkStrokeUndoExpiry } from './strokeUndoExpiry.js'


const page = readFileSync(new URL('../../../../docs/qa/conflict-matrix.html', import.meta.url), 'utf8')
const model = page.split('<script>')[1].split('const $=')[0]
const expected: (a: string, b: string) => number = runInNewContext(model + `
  ;(a,b) => decide(ops.findIndex(o=>o[0]===a),ops.findIndex(o=>o[0]===b),false).mode
`, {}, { timeout: 2000 })
for (const first of pixels) {
  const op = stamp(first, 'A', 1)
  const current = board([op])
  it(first.type + ' is admissible on the original board', () => {
    expect(operationRejectReason(board([]), lesson, 'A', stamp(first, 'A'))).toBeNull()
  })
  for (const second of pixels) {
    const stop = expected(first.type, second.type) === 2
    const reason = operationRejectReason(current, lesson, 'B', stamp(second, 'B'))
    it(`[short ${first.type} ${second.type}] Сервер · допуск второй команды`, () => {
      expect(reason !== null).toBe(stop)
    })
  }
}
const folder = stamp({ type: 'folder_add', layerId: 'F', name: 'F' }, 'A', 1)
const deleted = board([folder, stamp({ type: 'layer_delete', layerIds: ['F'], visibleSeq: 1 }, 'A', 2)])
for (const type of ['layer_add', 'folder_add'] as const) {
  const child = stamp({ type, layerId: 'child', name: 'child', parentId: 'F' }, 'B')
  it(type + ' fixture uses a deleted parent and requires recovery', () => {
    expect(deleted.deletedIds.has('F')).toBe(true)
    expect(expected('layer_delete', type)).toBe(3)
    expect(operationRejectReason(board([folder]), lesson, 'B', child)).toBeNull()
  })
  it(`[short layer_delete ${type}] Сервер · создание внутри удалённой папки`, () => {
    expect(operationRejectReason(deleted, lesson, 'B', child)).not.toBeNull()
  })
}
const id = assignmentLayerId('task', 'L')
const add = stamp({ type: 'layer_add', layerId: id, name: 'L' }, 'B', 1)
function assignment(history: Operation[]): GateBoard {
  return { ...board(history), room: { boardOwnerId: 'B' },
    assignmentFolder: { id: 'task', findOperation: key => history.find(o => o.id === key) } }
}
const undo = stamp({ type: 'operation_undo', targetOpId: add.id }, 'B')
for (const draft of pixels) {
  const peer = stamp(draft, 'A', 2)
  if (peer.type === 'layer_transform') peer.transforms = [{ ...peer.transforms[0], layerId: id }]
  else if ('layerId' in peer) peer.layerId = id
  if (peer.type === 'layer_clear') peer.visibleSeq = 1
  const history = [add, peer]
  it(peer.type + ' assignment fixture has a real target, another author and a protected Undo', () => {
    expect(expected(peer.type, 'operation_undo')).toBe(2)
    expect(operationRejectReason(assignment([add]), lesson, 'A', peer)).toBeNull()
    expect(operationRejectReason(assignment([add]), lesson, 'B', undo)).toBeNull()
    expect(assignment(history).aliveIds.has(id)).toBe(true)
    expect(board([...history, { ...undo, seq: 3 }]).aliveIds.has(id)).toBe(false)
  })
  it(`[short ${peer.type} operation_undo] Задание · защита рисунка учителя`, () => {
    expect(operationRejectReason(assignment(history), lesson, 'B', undo)).toBe('peer_work')
  })
}

for (const draft of pixels) {
  const request = stamp(draft, 'B')
  for (const lock of ['layer_lock', 'layer_owner_lock'] as const) {
    const target = board([])
    const key = lock === 'layer_lock' ? 'sharedLockedLayerIds' : 'lockedLayerIds'
    target[key] = new Set([layerId])
    it(`[short ${lock} ${draft.type}] Сервер · допуск при блокировке`, () => {
      const mode = expected(lock, draft.type)
      expect(operationRejectReason(target, lesson, 'B', request) !== null).toBe(mode === 2 || mode === 3)
    })
  }
  const pending = request.type === 'layer_transform'
    ? { ...request, transforms: [{ ...request.transforms[0], layerId: 'pending' }] }
    : { ...request, layerId: 'pending' }
  const reason = operationRejectReason(board([]), lesson, 'B', pending)
  it(`[short ${draft.type} layer_add] Сервер · ожидание нового слоя`, () => {
    expect(reason !== null && isTransientReject(reason)).toBe(expected(draft.type, 'layer_add') === 4)
  })
}
const wet = stamp(paints[0], 'A', 1)
if (wet.type !== 'stroke') throw Error('Expected stroke')
wet.tool = 'digitalBrush'
wet.preset = `${GLAZE_REF}:water-100:pigment-0`
const dry = stamp({ type: 'paper_dry' }, 'B')
it('wet stroke is admissible and matrix protects it from unseen drying', () => {
  expect(operationRejectReason(board([]), lesson, 'A', wet)).toBeNull()
  expect(expected('stroke', 'paper_dry')).toBe(2)
})
it('[short stroke paper_dry] Сервер · сушка поверх нового мазка', () => {
  expect(operationRejectReason(board([wet]), lesson, 'B', dry)).not.toBeNull()
})
const note = stamp({ type: 'annotation_add', annotationId: 'n',
  shape: { kind: 'text', x: 0, y: 0, color: '#000000', size: 12, text: 'first' } }, 'A', 1)
const edit = stamp({ type: 'annotation_update', annotationId: 'n', patch: { text: 'second' } }, 'A', 2)
const remove = stamp({ type: 'annotation_delete', annotationIds: ['n'] }, 'B')
it('note can be deleted before a competing edit', () => {
  expect(operationRejectReason(board([note]), lesson, 'B', remove)).toBeNull()
  expect(expected('annotation_update', 'annotation_delete')).toBe(2)
})
it('[short annotation_update annotation_delete] Сервер · удаление изменённой заметки', () => {
  expect(operationRejectReason(board([note, edit]), lesson, 'B', remove)).not.toBeNull()
})

it('allows a reviewed deletion and independent note fields, refuses unseen overwrites', () => {
  const current = board([note, edit])
  expect(operationRejectReason(current, lesson, 'B', { ...remove, reviewedSeq: 2 })).toBeNull()
  const update = stamp({ type: 'annotation_update', annotationId: 'n', patch: { x: 8 } }, 'B')
  expect(operationRejectReason(current, lesson, 'B', update)).toBeNull()
  expect(operationRejectReason(current, lesson, 'B', { ...edit, id: 'later', userId: 'B' })).toBe('stale_source')
})

// A normal board has an additional async gate. Supply the entire recent log
// through the room record, with no older database rows or bitmap snapshots.
const rooms = vi.hoisted(() => new Map())
vi.mock('./roomRegistry.js', () => ({ rooms, flushRoomWrites: vi.fn() }))
vi.mock('./activeStrokeUndos.js', () => ({
  activeStrokeUndos: async (room: string, head: number, target: Operation) =>
    fixtureStrokeUndos(rooms.get(room).operations, head, target),
}))
vi.mock('../db/prisma.js', () => ({ prisma: {
  operation: { findMany: async () => [] }, roomLayerSnapshot: { findMany: async () => [] },
} }))
for (const lock of ['layer_lock', 'layer_owner_lock'] as const) {
  for (const type of ['operation_undo', 'operation_redo'] as const) {
    const target = stamp(paints[0], 'B', 1)
    const log = [target]
    if (type === 'operation_redo') log.push(stamp({ type: 'operation_undo', targetOpId: target.id }, 'B', 2))
    log.push(stamp({ type: lock, layerId, locked: true }, 'A', log.length + 1))
    const record = board(log)
    record[lock === 'layer_lock' ? 'sharedLockedLayerIds' : 'lockedLayerIds'] = new Set([layerId])
    const change = { type, targetOpId: target.id, userId: 'B', timestamp: 4, id: 'change' }
    let rejection: string | null
    beforeAll(async () => {
      const room = lock + type
      rooms.set(room, { ...record, operationsById: new Map(log.map(o => [o.id, o])), coveredSeqByLayer: new Map() })
      rejection = operationRejectReason(record, lesson, 'B', change)
      if (!rejection) {
        const verdict = await checkStrokeUndoExpiry(room, change)
        rejection = typeof verdict === 'string' ? verdict : null
      }
      rooms.delete(room)
    })
    it(`[short ${lock} ${type}] Сервер · история своего штриха при блокировке`, () => {
      expect(rejection).toBe(expected(lock, type) === 2 ? 'layer_owner_locked' : null)
    })
  }
}
