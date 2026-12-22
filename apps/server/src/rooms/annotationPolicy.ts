import { isAnnotationOperation, type Operation, type RejectReason } from '@grafetto/shared'

// Notes and their controls stay resident even after pixel snapshot eviction.
// Fold controls first, then project the remaining notes in creation order.
export function annotationRejection(history: readonly Operation[], op: Operation, target?: Operation): RejectReason | null {
  const removal = op.type === 'operation_undo' && target?.type === 'annotation_add' ? [target.annotationId]
    : op.type === 'operation_redo' && target?.type === 'annotation_delete' ? target.annotationIds : null
  if (!removal && !isAnnotationOperation(op)) return null
  const ids = removal ?? (op.type === 'annotation_delete' ? op.annotationIds : 'annotationId' in op ? [op.annotationId] : [])
  if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string' || !id)) return 'invalid_operation'
  if (op.type === 'annotation_update' && (!op.patch || typeof op.patch !== 'object' || Array.isArray(op.patch))) return 'invalid_operation'
  const known = new Set<string>()
  const alive = new Set<string>()
  const done = new Map<string, boolean>()
  let since = op.reviewedSeq ?? 0
  if (!Number.isSafeInteger(since) || since < 0) return 'invalid_operation'
  for (const event of history) {
    if (isAnnotationOperation(event)) done.set(event.id, true)
    else if (event.type === 'operation_undo' || event.type === 'operation_redo' || event.type === 'operation_revoke') {
      if (done.has(event.targetOpId)) done.set(event.targetOpId, event.type === 'operation_redo')
      if (removal && event.targetOpId === target?.id && event.type === 'operation_undo') since = event.seq ?? 0
    }
  }
  if (removal && op.type === 'operation_undo') since = target?.seq ?? 0
  for (const event of history) {
    if (event.type === 'annotation_add') known.add(event.annotationId)
    if (!done.get(event.id)) continue
    if (event.type === 'annotation_add') alive.add(event.annotationId)
    if (event.type === 'annotation_delete') for (const id of event.annotationIds) alive.delete(id)
    if (event.type === 'annotation_update' && ids.includes(event.annotationId) &&
        event.userId !== op.userId && (event.seq ?? 0) > since) {
      if (op.type !== 'annotation_update' || Object.keys(event.patch).some(key => Object.hasOwn(op.patch, key))) {
        return removal ? 'peer_work' : 'stale_source'
      }
    }
  }
  if (op.type === 'annotation_add') return known.has(op.annotationId) ? 'invalid_operation' : null
  if (ids.some(id => known.has(id) && !alive.has(id))) return 'target_gone'
  return ids.every(id => alive.has(id)) ? null : 'server_error'
}
