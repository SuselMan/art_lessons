import type { Operation, OperationDraft } from '@grafetto/shared'
import type { GateBoard, GateLesson } from './operationGate.js'
import { buildStructuralLog, deriveLayerIds } from './structuralLog.js'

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

export { lesson, board, stamp, layerId, paints, edits, pixels }

// Conflict probes have a single-chunk stroke and no evicted operations.
// Match the latest control, so a consumed Undo cannot authorize another Redo.
export function fixtureStrokeUndos(log: Operation[], head: number, target: Operation) {
  const last = [...log].reverse().find(op =>
    (op.type === 'operation_undo' || op.type === 'operation_redo') &&
    op.userId === target.userId && op.targetOpId === target.id && (op.seq ?? Infinity) <= head)
  return last?.type === 'operation_undo' ? [{ seq: last.seq, data: last }] : []
}
