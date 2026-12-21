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
type Redo = Extract<Operation, { type: 'operation_redo' }>

// The client expands folders before confirmation. Independently check closure
// on the server, including moves that were subsequently undone. The structural
// log retains moves even after a snapshot trims the operation window.
function completeSelection(board: DeleteBoard, ids: Set<string>) {
  const parents = new Map<string, string | null>()
  for (const { op, state } of board.structuralLog) {
    if (state !== 'done' || op.type === 'layer_delete') continue
    for (const id of operationLayerIds(op)) parents.set(id, op.parentId ?? null)
  }
  for (const [id, parent] of parents) {
    if (parent && ids.has(parent) && board.aliveIds.has(id) && !ids.has(id)) return false
  }
  return true
}

export function deleteRejection(board: DeleteBoard, request: Delete | Redo, userId: string, owner: boolean): RejectReason | null {
  const entry = request.type === 'operation_redo'
    ? board.structuralLog.find(e => e.op.id === request.targetOpId) : undefined
  const target = request.type === 'layer_delete' ? request : entry?.op
  if (target?.type !== 'layer_delete') return null
  const ids = new Set(target.layerIds)
  if (!ids.size || ids.size !== target.layerIds.length) return 'invalid_operation'
  if (target.layerIds.some(id => !board.aliveIds.has(id))) return 'target_gone'
  if (!owner && target.layerIds.some(id => board.lockedLayerIds.has(id))) return 'layer_owner_locked'
  if (!completeSelection(board, ids)) return request.type === 'layer_delete' ? 'stale_delete' : 'dependent_work'
  if (request.type === 'layer_delete') {
    return canDeleteLayers(target.layerIds, request.visibleSeq, board.nextSeq, board.operations) ? null : 'stale_delete'
  }
  if (!entry || request.userId !== userId) return 'invalid_operation'
  const effect = describeConflict(request, { ...entry, restoredAt: entry.undoneAt })
  if (effect.kind !== 'remove') return effect.kind === 'incomplete' ? 'history_expired' : 'invalid_operation'
  const facts = new Map<string, Extract<LayerFacts, { status: 'alive' }>>()
  for (const id of ids) facts.set(id, { status: 'alive', lastPeerEdit: 0, dependency: 'none' })
  const hasFolder = board.structuralLog.some(e => e.op.type === 'folder_add' && ids.has(e.op.layerId))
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
