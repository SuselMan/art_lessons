// Admission probes, not rendering or transport tests. The expected decisions
// come from the review page. A fixed mismatch must turn into a normal test.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { assignmentLayerId, isTransientReject, type Operation, type OperationDraft } from '@grafetto/shared'
import { beforeAll, expect, it, vi } from 'vitest'
import { operationRejectReason, type GateBoard, type GateLesson } from './operationGate.js'
import { buildStructuralLog, deriveLayerIds } from './structuralLog.js'
import { checkStrokeUndoExpiry } from './strokeUndoExpiry.js'

const gap = process.env.GRAFETTO_STRICT_AUDIT === '1' ? it : it.fails

const page = readFileSync(new URL('../../../../docs/qa/conflict-matrix.html', import.meta.url), 'utf8')
const model = page.split('<script>')[1].split('const $=')[0]
const expected: (a: string, b: string) => number = runInNewContext(model + `
  ;(a,b) => decide(ops.findIndex(o=>o[0]===a),ops.findIndex(o=>o[0]===b),false).mode
`, {}, { timeout: 2000 })
const lesson: GateLesson = { room: { ownerId: 'A' }, participants: new Map([
  ['A', { role: 'owner' }], ['B', { role: 'member' }],
]), frozenUserIds: new Set(), targetFrozen: false }
function board(operations: Operation[]): GateBoard {
  const structuralLog = buildStructuralLog(operations)
  return { room: {}, operations, structuralLog, ...deriveLayerIds(structuralLog), nextSeq: operations.length + 1,
    lockedLayerIds: new Set(), sharedLockedLayerIds: new Set() }
}
function stamp(op: OperationDraft, userId: string, seq?: number): Operation {
  return { ...op, id: userId + (seq ?? 'new'), timestamp: seq ?? 10, seq, userId }
}
const layerId = 'layer-1'
const selection = { points: [0,0, 10,0, 10,10, 0,10] }
const matrix: [number, number, number, number, number, number] = [1,0,0,1,1,1]
const image = { image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', x: 0, y: 0, width: 1, height: 1 }
const paints: OperationDraft[] = [
  { type: 'stroke', layerId, tool: 'pencil', preset: 'HB', color: [0,0,0],
    dabs: [{ x: 1, y: 1, pressure: 1, size: 1, opacity: 1, tiltX: 0, tiltY: 0, aspectRatio: 1, angle: 0, t: 0 }] },
  { type: 'shape', layerId, geometry: { kind: 'rectangle', cornerRadius: 0 },
    frame: { x: 0, y: 0, width: 2, height: 2, angle: 0 }, fill: { color: [0,0,0] }, stroke: null },
  { type: 'image_import', layerId, ...image },
  { type: 'area_paste', layerId, ...image },
  { type: 'area_fill', layerId, ...image, seedX: 0, seedY: 0, color: [0,0,0], tolerance: 0, gapClose: 0, expand: 0, source: 'layer' },
]
const edits: OperationDraft[] = [
  { type: 'area_clear', layerId, selection },
  { type: 'area_transform', layerId, selection, matrix },
  { type: 'layer_transform', transforms: [{ layerId, matrix }] },
  { type: 'layer_filter', layerId, filter: { kind: 'gaussian_blur', radius: 2 } },
]
const clear = { type: 'layer_clear', layerId, visibleSeq: 0 } as const
const pixels = [...paints, clear, ...edits]
for (const first of pixels) {
  const op = stamp(first, 'A', 1)
  const current = board([op])
  it(first.type + ' is admissible on the original board', () => {
    expect(operationRejectReason(board([]), lesson, 'A', stamp(first, 'A'))).toBeNull()
  })
  for (const second of pixels) {
    const stop = expected(first.type, second.type) === 2
    const reason = operationRejectReason(current, lesson, 'B', stamp(second, 'B'))
    const test = edits.includes(second) ? gap : it
    test(first.type + ' → ' + second.type, () => {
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
  gap(type + ' must not be published under a vanished folder', () => {
    expect(operationRejectReason(deleted, lesson, 'B', child)).not.toBeNull()
  })
}
const id = assignmentLayerId('task', 'L')
const add = stamp({ type: 'layer_add', layerId: id, name: 'L' }, 'B', 1)
const peer = stamp(paints[0], 'A', 2)
if (peer.type !== 'stroke') throw Error('Expected stroke')
peer.layerId = id
const history = [add, peer]
const assignment: GateBoard = { ...board(history), room: { boardOwnerId: 'B' },
  assignmentFolder: { id: 'task', findOperation: key => history.find(o => o.id === key) } }
const undo = stamp({ type: 'operation_undo', targetOpId: add.id }, 'B')
it('assignment fixture has a real target, another author and a protected Undo', () => {
  expect(expected('stroke', 'operation_undo')).toBe(2)
  expect(operationRejectReason({ ...board([add]), room: assignment.room, assignmentFolder: assignment.assignmentFolder }, lesson, 'A', peer)).toBeNull()
  expect(assignment.aliveIds.has(id)).toBe(true)
  expect(board([...history, { ...undo, seq: 3 }]).aliveIds.has(id)).toBe(false)
})
gap('assignment Undo must protect work by the teacher', () => {
  expect(operationRejectReason(assignment, lesson, 'B', undo)).not.toBeNull()
})

for (const draft of pixels) {
  const request = stamp(draft, 'B')
  for (const lock of ['layer_lock', 'layer_owner_lock'] as const) {
    const target = board([])
    const key = lock === 'layer_lock' ? 'sharedLockedLayerIds' : 'lockedLayerIds'
    target[key] = new Set([layerId])
    it(lock + ' → ' + draft.type + ' admission only', () => {
      const mode = expected(lock, draft.type)
      expect(operationRejectReason(target, lesson, 'B', request) !== null).toBe(mode === 2 || mode === 3)
    })
  }
  const pending = request.type === 'layer_transform'
    ? { ...request, transforms: [{ ...request.transforms[0], layerId: 'pending' }] }
    : { ...request, layerId: 'pending' }
  const reason = operationRejectReason(board([]), lesson, 'B', pending)
  const test = request.type === 'stroke' ? it : gap
  test(draft.type + ' before layer creation should wait', () => {
    expect(reason !== null && isTransientReject(reason)).toBe(expected(draft.type, 'layer_add') === 4)
  })
}
const wet = stamp(paints[0], 'A', 1)
if (wet.type !== 'stroke') throw Error('Expected stroke')
wet.tool = 'watercolor'
wet.preset = 'normal:100:0:PB29:round'
const dry = stamp({ type: 'paper_dry' }, 'B')
it('wet stroke is admissible and matrix protects it from unseen drying', () => {
  expect(operationRejectReason(board([]), lesson, 'A', wet)).toBeNull()
  expect(expected('stroke', 'paper_dry')).toBe(2)
})
gap('unseen wet stroke → paper_dry', () => {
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
gap('a stale deletion must not discard the latest note text', () => {
  expect(operationRejectReason(board([note, edit]), lesson, 'B', remove)).not.toBeNull()
})

// A normal board has an additional async gate. Supply the entire recent log
// through the room record, with no older database rows or bitmap snapshots.
const rooms = vi.hoisted(() => new Map())
vi.mock('./roomRegistry.js', () => ({ rooms, flushRoomWrites: vi.fn() }))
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
    const test = lock === 'layer_lock' ? it : gap
    test(lock + ' → ' + type + ' of own stroke', () => {
      expect(rejection).toBe(expected(lock, type) === 2 ? 'layer_owner_locked' : null)
    })
  }
}
