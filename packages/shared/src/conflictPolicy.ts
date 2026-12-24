// ADR 019. Pure rules for a single accepted event or a proposed layer operation.
// Authentication, locks, deduplication and durable recovery belong to the callers.
import { isWashStroke } from './stroke.js'
import { operationLayerIds } from './layers.js'
import { paintedLayerIds, type Operation } from './operations.js'
import { operationReadLayerIds } from './pixelReadDependencies.js'

export const HISTORY_CONTROL_TYPES = ['operation_undo', 'operation_redo', 'operation_revoke', 'paper_dry'] as const
const controls = new Set<Operation['type']>(HISTORY_CONTROL_TYPES)
export function preservesRedo(type: Operation['type']): boolean {
  return controls.has(type)
}

export type HistoryState = 'done' | 'undone' | 'gone'
type Entry = { readonly op: Operation; readonly state: HistoryState }

export function canMoveHistory(entry: Entry, type: 'operation_undo' | 'operation_redo', targetOpId: string, userId: string): boolean {
  return entry.op.id === targetOpId && entry.op.userId === userId &&
    entry.state === (type === 'operation_undo' ? 'done' : 'undone')
}

/** Receives an accepted event, including legacy revocations during replay.
 * Gesture expansion is the engine's responsibility. */
export function advanceHistory(entry: Entry, event: Operation): HistoryState {
  const { op, state } = entry
  if (state === 'gone') return state
  if (event.type === 'operation_revoke') return event.targetOpId === op.id ? 'gone' : state
  if (event.type === 'operation_undo' || event.type === 'operation_redo') {
    if (!canMoveHistory(entry, event.type, event.targetOpId, event.userId)) return state
    return event.type === 'operation_undo' ? 'undone' : 'done'
  }
  return state === 'undone' && event.userId === op.userId && !preservesRedo(event.type) ? 'gone' : state
}

export type LayerFacts =
  | { status: 'pending' | 'undone' | 'deleted' }
  | {
    status: 'alive'
    /** Highest accepted content edit by another author, including clearing.
     * Zero means verified absence. Omit the layer from the map for incomplete history. */
    lastPeerEdit: number
    dependency: 'none' | 'child' | 'copy' | 'history'
  }

type Request = Extract<Operation, { type: 'stroke' | 'operation_undo' | 'operation_redo' }>
type Effect =
  | { kind: 'paint'; target: string; sources: readonly string[] }
  | { kind: 'remove'; targets: readonly string[]; since: number }
  | { kind: 'incomplete' | 'invalid' | 'unsupported' }

function validSeq(seq: number | undefined): seq is number {
  return seq !== undefined && Number.isSafeInteger(seq) && seq > 0
}

export function describeConflict(request: Request, target?: Entry & { restoredAt?: number }): Effect {
  if (request.type === 'stroke') {
    return { kind: 'paint', target: request.layerId, sources: operationReadLayerIds(request) }
  }
  if (!target) return { kind: 'incomplete' }
  const { op } = target
  if (!canMoveHistory(target, request.type, request.targetOpId, request.userId)) return { kind: 'invalid' }
  if (request.type === 'operation_undo' &&
      (op.type === 'layer_add' || op.type === 'folder_add' || op.type === 'layer_duplicate' || op.type === 'layer_merge')) {
    return !validSeq(op.seq) ? { kind: 'incomplete' } : { kind: 'remove', targets: [op.layerId], since: op.seq }
  }
  if (request.type === 'operation_redo' && (op.type === 'layer_delete' || op.type === 'layer_merge')) {
    if (!validSeq(target.restoredAt) || !validSeq(op.seq) || target.restoredAt <= op.seq) return { kind: 'incomplete' }
    return { kind: 'remove', targets: op.type === 'layer_delete' ? op.layerIds : op.sources.map(s => s.id), since: target.restoredAt }
  }
  return { kind: 'unsupported' }
}

type Decision =
  | { action: 'apply' }
  | { action: 'wait'; reason: 'missing_history'; layerId?: string }
  | { action: 'reject'; reason: 'invalid_history' | 'peer_work' | 'dependent_work' | 'target_gone'; layerId?: string }
  | { action: 'recover'; reason: 'target_gone'; layerId: string }
  | { action: 'unsupported' }

// The server also uses this for a single destination on every stroke,
// without building a facts map or traversing the room's operation history.
export function paintTargetAction(status: LayerFacts['status'] | undefined) {
  if (!status || status === 'pending') return 'wait'
  return status === 'alive' ? 'apply' : 'recover'
}

/** Scope: layer existence and protection of peer work only. An unsupported
 * request must go through its own policy, never fall through to approval. */
export function decideConflict(effect: Effect, layers: ReadonlyMap<string, LayerFacts>): Decision {
  switch (effect.kind) {
    case 'incomplete': return { action: 'wait', reason: 'missing_history' }
    case 'invalid': return { action: 'reject', reason: 'invalid_history' }
    case 'unsupported': return { action: 'unsupported' }
    case 'paint':
      for (const layerId of [effect.target, ...effect.sources]) {
        const action = paintTargetAction(layers.get(layerId)?.status)
        if (action === 'wait') return { action: 'wait', reason: 'missing_history', layerId }
        if (action === 'recover') return { action: 'recover', reason: 'target_gone', layerId }
      }
      break
    case 'remove':
      if (!effect.targets.length) return { action: 'reject', reason: 'invalid_history' }
      for (const layerId of effect.targets) {
        const layer = layers.get(layerId)
        if (!layer || layer.status === 'pending') return { action: 'wait', reason: 'missing_history', layerId }
        if (layer.status !== 'alive') return { action: 'reject', reason: 'target_gone', layerId }
        if (layer.lastPeerEdit !== 0 && !validSeq(layer.lastPeerEdit)) {
          return { action: 'wait', reason: 'missing_history', layerId }
        }
        if (layer.lastPeerEdit > effect.since) return { action: 'reject', reason: 'peer_work', layerId }
        if (layer.dependency !== 'none') return { action: 'reject', reason: 'dependent_work', layerId }
      }
  }
  return { action: 'apply' }
}

/** A4. Only inspect the suffix the author had not seen when opening Clear.
 * A snapshot may have evicted part of it. Missing evidence cannot authorize
 * destruction. A new review at the current head needs no history scan. */
export function canClearLayer(layerId: string, visibleSeq: number | undefined, nextSeq: number, operations: readonly Operation[]): boolean {
  return reviewedTargets(new Set([layerId]), 'clear', visibleSeq, nextSeq, operations)
}

export function canDeleteLayers(ids: readonly string[], visibleSeq: number | undefined, nextSeq: number, operations: readonly Operation[]) {
  return ids.length > 0 && reviewedTargets(new Set(ids), 'delete', visibleSeq, nextSeq, operations)
}

export function canReadSources(ids: readonly string[], visibleSeq: number | undefined, nextSeq: number, operations: readonly Operation[], appearance?: ReadonlySet<string>) {
  return ids.length > 0 && reviewedTargets(new Set(ids), 'source', visibleSeq, nextSeq, operations, appearance)
}

export function canMoveLayers(ids: Set<string>, visibleSeq: number | undefined, nextSeq: number, operations: readonly Operation[]) {
  return reviewedTargets(ids, 'move', visibleSeq, nextSeq, operations)
}

function reviewedTargets(ids: Set<string>, mode: 'move' | 'source' | 'delete' | 'clear', visibleSeq: number | undefined, nextSeq: number, operations: readonly Operation[], appearance?: ReadonlySet<string>) {
  const touches = (id: string) => ids.has(id)
  if (visibleSeq === undefined || !Number.isSafeInteger(visibleSeq) || visibleSeq < 0 || visibleSeq >= nextSeq) return false
  let expected = nextSeq - 1
  for (let i = operations.length - 1; expected > visibleSeq; i--, expected--) {
    const op = operations[i]
    if (op?.seq !== expected) return false
    if (mode === 'move') {
      // Only changes of membership matter. A just-created destination folder
      // and independent insertions are legal. History may reparent a group.
      if (op.type === 'operation_undo' || op.type === 'operation_redo' || op.type === 'operation_revoke') return false
      if ((op.type === 'layer_move' || op.type === 'layer_delete') && operationLayerIds(op).some(touches)) return false
      if (op.type === 'layer_merge' && op.sources.some(s => touches(s.id))) return false
      continue
    }
    // A folder's opacity or position can change the composite of its descendants.
    if (mode === 'source' && (op.type === 'layer_move' || op.type === 'layer_style' || op.type === 'layer_opacity' || op.type === 'layer_visibility') &&
        operationLayerIds(op).some(id => (appearance ?? ids).has(id))) return false
    if ((mode === 'delete' || (mode === 'source' && appearance !== undefined)) &&
        op.type === 'layer_rename' && ids.has(op.layerId)) return false
    if (mode === 'delete' && (op.type === 'layer_style' || op.type === 'layer_opacity' || op.type === 'layer_visibility') &&
        operationLayerIds(op).some(touches)) return false
    if (mode === 'delete' && 'parentId' in op && op.parentId && ids.has(op.parentId)) return false
    if (mode === 'delete' && op.type === 'layer_move' && operationLayerIds(op).some(touches)) return false
    switch (op.type) {
      // History can change several gesture members or downstream pixel reads.
      // Without a complete dependency proof, require a fresh review.
      case 'operation_undo':
      case 'operation_redo':
      case 'operation_revoke': return false
      case 'layer_delete': if (op.layerIds.some(touches)) return false
        break
      case 'layer_merge':
        if (ids.has(op.layerId) || op.sources.some(source => ids.has(source.id))) return false
        break
      case 'folder_add':
      case 'layer_add':
      case 'layer_duplicate': if (ids.has(op.layerId)) return false
        break
      default: if (paintedLayerIds(op).some(touches)) return false
    }
  }
  return true
}

// Compare with the last actually displayed board, never the head at retry.
// Ordinary strokes stay O(1). Only stale edits and long reconnects scan a tail.
export function needsReview(op: Operation, nextSeq: number, history: readonly Operation[], byId?: ReadonlyMap<string, Operation>): boolean {
  const dry = op.type === 'paper_dry'
  const edit = op.type === 'area_clear' || op.type === 'area_transform' ||
    op.type === 'layer_filter' || op.type === 'layer_transform'
  if (!dry && !edit && !op.longReconnect) return false
  const targets = paintedLayerIds(op)
  if (!dry && !targets.length) return false
  const seen = op.reviewedSeq ?? 0
  if (!Number.isSafeInteger(seen) || seen < 0 || seen >= nextSeq) return true
  const ids = new Set(targets)
  for (let seq = nextSeq - 1, i = history.length - 1; seq > seen; seq--, i--) {
    const event = history[i]
    if (event?.seq !== seq) return true
    if (event.userId === op.userId) continue
    if (event.type === 'operation_undo' || event.type === 'operation_redo' || event.type === 'operation_revoke') {
      byId ??= new Map(history.map(item => [item.id, item]))
      const target = byId.get(event.targetOpId)
      if (!target || paintedLayerIds(target).some(id => ids.has(id)) ||
        (dry && target.type === 'stroke' && isWashStroke(target))) return true
    }
    if (dry && event.type === 'stroke' && isWashStroke(event)) return true
    if (event.type === 'paper_dry' && op.type === 'stroke' && isWashStroke(op)) return true
    if (paintedLayerIds(event).some(id => ids.has(id))) return true
  }
  return false
}
