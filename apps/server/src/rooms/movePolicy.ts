import {
  assignmentLayerId, BACKGROUND_LAYER_ID, canMoveHistory, canMoveLayers, operationLayerIds,
  type LayerMoveOperation, type Operation, type RejectReason,
} from '@grafetto/shared'
import type { StructuralBoard, StructuralEntry } from './structuralLog.js'

type History = Extract<Operation, { type: 'operation_undo' | 'operation_redo' }>
const validId = (id: unknown) => typeof id === 'string' && id.length > 0

export function validMove(op: LayerMoveOperation) {
  if ((op.layerIds !== undefined && (!Array.isArray(op.layerIds) || op.layerId !== undefined)) ||
      !Number.isSafeInteger(op.index) || op.index < 0 ||
      (op.parentId !== null && !validId(op.parentId)) ||
      (op.beforeId !== undefined && op.beforeId !== null && !validId(op.beforeId))) return false
  const ids = operationLayerIds(op)
  return ids.length > 0 && ids.every(validId) && new Set(ids).size === ids.length
}

function overlaps(parents: Map<string, string | null>, id: string | null, moving: Set<string>) {
  const seen = new Set<string>()
  while (id != null) {
    if (moving.has(id) || seen.has(id)) return true
    seen.add(id)
    id = parents.get(id) ?? null
  }
  return false
}

// Replay membership in log order, including the old recordings where the
// client ignored a cyclic move. A history toggle must not wake one up.
export function projectTree(log: readonly StructuralEntry[], toggle?: StructuralEntry) {
  const parents = new Map<string, string | null>()
  const folders = new Set<string>()
  const ignored = new Set<string>()
  for (const entry of log) {
    if ((entry.state === 'done') === (entry === toggle)) continue
    const { op } = entry
    if (op.type === 'layer_delete') {
      for (const id of op.layerIds) folders.delete(id)
      continue
    }
    if (op.type === 'folder_add') folders.add(op.layerId)
    const ids = operationLayerIds(op)
    if (op.type === 'layer_move') {
      const moving = new Set(ids)
      if (overlaps(parents, op.parentId, moving)) {
        ignored.add(op.id)
        continue
      }
      const roots = ids.filter(id => !overlaps(parents, parents.get(id) ?? null, moving))
      for (const id of roots) parents.set(id, op.parentId)
    } else parents.set(op.layerId, op.parentId ?? null)
  }
  return { parents, folders, ignored }
}

export function moveRejection(board: StructuralBoard & { assignmentFolder?: { id: string } }, request: LayerMoveOperation | History, user: string, owner: boolean): RejectReason | null {
  const log = board.structuralLog
  const entry = request.type === 'layer_move' ? undefined : log.find(e => e.op.id === request.targetOpId)
  const op = request.type === 'layer_move' ? request : entry?.op
  if (op?.type !== 'layer_move') return null
  if (request.userId !== user || (request.type !== 'layer_move' &&
      (!entry || !canMoveHistory(entry, request.type, request.targetOpId, user)))) return 'invalid_operation'
  const root = board.assignmentFolder ? assignmentLayerId(board.assignmentFolder.id, '') : null
  const background = board.assignmentFolder ? assignmentLayerId(board.assignmentFolder.id, BACKGROUND_LAYER_ID) : BACKGROUND_LAYER_ID
  const ids = operationLayerIds(op)
  const moving = new Set(ids)
  if (ids.some(id => id === background || id === root)) return 'invalid_operation'
  if (ids.some(id => !board.aliveIds.has(id))) return 'target_gone'
  const current = projectTree(log)
  const locked = (id: string | null) => !owner && id !== null && board.lockedLayerIds.has(id)
  const missing = (id: string | null) => id !== root && id !== null && (!current.folders.has(id) || !board.aliveIds.has(id))
  if (ids.some(locked)) return 'layer_owner_locked'
  if (entry) {
    // Undo restores the previous parent, which may have since been deleted.
    // Replaying the whole structural log also catches cycles in later moves.
    if (log.slice(log.indexOf(entry) + 1).some(e => e.state === 'done' && e.op.type === 'layer_move' &&
        operationLayerIds(e.op).some(id => moving.has(id)))) return 'dependent_work'
    const next = projectTree(log, entry)
    if (current.ignored.has(op.id) || next.ignored.has(op.id) || current.ignored.size !== next.ignored.size ||
        [...current.ignored].some(id => !next.ignored.has(id))) return 'dependent_work'
    for (const id of ids) {
      const parent = next.parents.get(id) ?? root
      if (missing(parent)) return 'target_gone'
      if (locked(parent)) return 'layer_owner_locked'
    }
    if (request.type === 'operation_undo') return null
  }
  if (missing(op.parentId)) return 'target_gone'
  if (locked(op.parentId)) return 'layer_owner_locked'
  if (overlaps(current.parents, op.parentId, moving) ||
      ids.some(id => overlaps(current.parents, current.parents.get(id) ?? null, moving))) return 'stale_move'
  if (op.beforeId != null && (moving.has(op.beforeId) || !board.aliveIds.has(op.beforeId) ||
      (current.parents.get(op.beforeId) ?? root) !== (op.parentId ?? root))) return 'stale_move'
  if (entry) return null
  if (op.beforeId === undefined) return 'stale_move'
  const reviewed = new Set(ids)
  if (op.beforeId) reviewed.add(op.beforeId)
  if (op.parentId) reviewed.add(op.parentId)
  return canMoveLayers(reviewed, op.visibleSeq, board.nextSeq, board.operations) ? null : 'stale_move'
}
