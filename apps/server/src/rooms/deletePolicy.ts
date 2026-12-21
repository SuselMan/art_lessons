import {
  canDeleteLayers, decideConflict, describeConflict, operationLayerIds, operationReadLayerIds, paintedLayerIds,
  type LayerFacts, type Operation, type RejectReason,
} from '@grafetto/shared'
import type { StructuralEntry } from './structuralLog.js'

export interface DeleteBoard {
  structuralLog: readonly StructuralEntry[]
  operations: readonly Operation[]
  nextSeq: number
  lockedLayerIds: ReadonlySet<string>
  aliveIds: ReadonlySet<string>
}

type Delete = Extract<Operation, { type: 'layer_delete' }>
type History = Extract<Operation, { type: 'operation_redo' | 'operation_undo' }>

// The client expands folders before confirmation. Independently check closure
// on the server, including moves that were subsequently undone. The structural
// log retains moves even after a snapshot trims the operation window.
function layerParents(board: DeleteBoard) {
  const parents = new Map<string, string | null>()
  for (const { op, state } of board.structuralLog) {
    if (state !== 'done' || op.type === 'layer_delete') continue
    for (const id of operationLayerIds(op)) parents.set(id, op.parentId ?? null)
  }
  return parents
}

export function sourceAppearanceIds(board: DeleteBoard, sources: readonly string[]) {
  const parents = layerParents(board)
  const ids = new Set(sources)
  for (const id of ids) {
    const parent = parents.get(id)
    if (parent) ids.add(parent)
  }
  return ids
}

function completeSelection(board: DeleteBoard, ids: Set<string>) {
  for (const [id, parent] of layerParents(board)) {
    if (parent && ids.has(parent) && board.aliveIds.has(id) && !ids.has(id)) return false
  }
  return true
}

export function deleteRejection(board: DeleteBoard, request: Delete | History, userId: string, owner: boolean, assignment = false): RejectReason | null {
  if (request.type === 'layer_delete') {
    const ids = new Set(request.layerIds)
    if (!ids.size || ids.size !== request.layerIds.length) return 'invalid_operation'
    if (request.layerIds.some(id => !board.aliveIds.has(id))) return 'target_gone'
    if (!owner && request.layerIds.some(id => board.lockedLayerIds.has(id))) return 'layer_owner_locked'
    return completeSelection(board, ids) && canDeleteLayers(request.layerIds, request.visibleSeq, board.nextSeq, board.operations)
      ? null : 'stale_delete'
  }
  const entry = board.structuralLog.find(e => e.op.id === request.targetOpId)
  if (!entry) return null
  const target = entry.op
  if (target.type !== 'layer_merge' && target.type !== 'layer_duplicate' && target.type !== 'layer_delete') return null
  if (request.userId !== userId || target.userId !== userId) return 'invalid_operation'
  if (!owner && target.type !== 'layer_delete' && board.lockedLayerIds.has(target.layerId)) return 'layer_owner_locked'
  if (target.type === 'layer_delete' && request.type === 'operation_undo') return null
  // Ordinary duplicate Undo also has a database fallback in checkCreationUndo.
  if (target.type === 'layer_duplicate' && (!assignment || request.type === 'operation_redo')) return null
  const effect = describeConflict(request, { ...entry, restoredAt: entry.undoneAt })
  if (effect.kind !== 'remove') return effect.kind === 'incomplete' ? 'history_expired' : 'invalid_operation'
  const ids = new Set(effect.targets)
  if (effect.targets.some(id => !board.aliveIds.has(id))) return 'target_gone'
  if (!owner && effect.targets.some(id => board.lockedLayerIds.has(id))) return 'layer_owner_locked'
  if (target.type === 'layer_delete' && !completeSelection(board, ids)) return 'dependent_work'
  const facts = new Map<string, Extract<LayerFacts, { status: 'alive' }>>()
  for (const id of ids) facts.set(id, { status: 'alive', lastPeerEdit: 0, dependency: 'none' })
  const hasFolder = board.structuralLog.some(e => e.op.type === 'folder_add' && ids.has(e.op.layerId))
  const appearance = target.type === 'layer_merge' && request.type === 'operation_redo'
    ? sourceAppearanceIds(board, effect.targets) : undefined
  let byId: Map<string, Operation> | undefined
  let expected = board.nextSeq - 1
  if (effect.since > expected) return 'history_expired'
  for (let i = board.operations.length - 1; expected > effect.since; i--, expected--) {
    const event = board.operations[i]
    if (event?.seq !== expected) return 'history_expired'
    // A peer may restore a stroke which predates the original deletion.
    let op: Operation | undefined = event
    if (event.type === 'operation_undo' || event.type === 'operation_redo' || event.type === 'operation_revoke') {
      byId ??= new Map(board.operations.map(o => [o.id, o]))
      op = byId.get(event.targetOpId)
    }
    if (!op) return 'history_expired'
    if (appearance && (op.type === 'layer_move' || op.type === 'layer_visibility' || op.type === 'layer_opacity') &&
        operationLayerIds(op).some(id => appearance.has(id))) return 'dependent_work'
    if (event.userId !== userId) {
      for (const id of paintedLayerIds(op)) {
        const layer = facts.get(id)
        if (layer) layer.lastPeerEdit = Math.max(layer.lastPeerEdit, expected)
      }
    }
    for (const id of operationReadLayerIds(op)) {
      const layer = facts.get(id)
      if (layer) layer.dependency = 'copy'
    }
    if (hasFolder && op.type === 'layer_move' && operationLayerIds(op).some(id => ids.has(id))) {
      return 'dependent_work'
    }
  }
  const result = decideConflict(effect, facts)
  if (result.action === 'apply') return null
  return result.action === 'reject' && result.reason === 'peer_work' ? 'peer_work' : 'dependent_work'
}
