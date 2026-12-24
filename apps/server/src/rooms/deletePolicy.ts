import { projectTree } from './movePolicy.js'
import {
  canDeleteLayers, decideConflict, describeConflict, operationLayerIds, operationReadLayerIds, paintedLayerIds,
  type LayerFacts, type Operation, type RejectReason,
} from '@grafetto/shared'
import type { StructuralBoard } from './structuralLog.js'

type Delete = Extract<Operation, { type: 'layer_delete' }>
type History = Extract<Operation, { type: 'operation_redo' | 'operation_undo' }>

// The client expands folders before confirmation. Independently check closure
// on the server, including moves that were subsequently undone. The structural
// log retains moves even after a snapshot trims the operation window.
function layerParents(board: StructuralBoard) {
  return projectTree(board.structuralLog).parents
}

export function sourceAppearanceIds(board: StructuralBoard, sources: readonly string[]) {
  const parents = layerParents(board)
  const ids = new Set(sources)
  for (const id of ids) {
    const parent = parents.get(id)
    if (parent) ids.add(parent)
  }
  return ids
}

function completeSelection(board: StructuralBoard, ids: Set<string>) {
  for (const [id, parent] of layerParents(board)) {
    if (parent && ids.has(parent) && board.aliveIds.has(id) && !ids.has(id)) return false
  }
  return true
}

export function deleteRejection(board: StructuralBoard, request: Delete | History, userId: string, owner: boolean, assignment = false): RejectReason | null {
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
  const creation = target.type === 'layer_add' || target.type === 'folder_add'
  if (creation && (!assignment || request.type !== 'operation_undo')) return null
  if (!creation && target.type !== 'layer_merge' && target.type !== 'layer_duplicate' && target.type !== 'layer_delete') return null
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
  if ((target.type === 'layer_delete' || target.type === 'folder_add') && !completeSelection(board, ids)) return 'dependent_work'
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
    if (appearance && (op.type === 'layer_move' || op.type === 'layer_visibility' || op.type === 'layer_style' || op.type === 'layer_opacity') &&
        operationLayerIds(op).some(id => appearance.has(id))) return 'dependent_work'
    if (event.userId !== userId) {
      for (const id of paintedLayerIds(op)) {
        const layer = facts.get(id)
        if (layer) layer.lastPeerEdit = Math.max(layer.lastPeerEdit, expected)
      }
    }
    // A duplicate replays the original at its own position in history.
    if (op.type === 'layer_duplicate') {
      if (target.type === 'layer_delete') continue
      if (target.type === 'layer_add' && !board.operations.some(prior =>
        (prior.seq ?? 0) < (op!.seq ?? expected) && paintedLayerIds(prior).includes(target.layerId))) continue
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
