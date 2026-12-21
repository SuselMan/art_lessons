// (#612) A room's structural log, out of rooms.ts: the operations that create
// move or destroy a layer/folder id, the three-state fold the client runs over them
// (done / undone / gone — OperationLog.ts), and the alive/deleted ids that
// fold produces. Pure: no room record, no database. rooms.ts keeps the parts
// that touch either — the cold load's one Postgres question
// (resolveUndoneEntries) and writing the ids back onto the record.

import { advanceHistory, HISTORY_CONTROL_TYPES, IMPLICIT_LAYER_IDS, preservesRedo, type HistoryState, type Operation } from '@grafetto/shared'

export interface StructuralBoard {
  structuralLog: readonly StructuralEntry[]
  operations: readonly Operation[]
  nextSeq: number
  lockedLayerIds: ReadonlySet<string>
  aliveIds: ReadonlySet<string>
}

/** Creation, removal and folder membership — the only ones
 *  `aliveIds`/`deletedIds` are derived from (#368). */
export type StructuralOperation = Extract<Operation, { type: 'layer_add' | 'folder_add' | 'layer_delete' | 'layer_merge' | 'layer_duplicate' | 'layer_move' }>

export function isStructuralOperation(op: Operation): op is StructuralOperation {
  return op.type === 'layer_add' || op.type === 'folder_add'
    || op.type === 'layer_move' || op.type === 'layer_delete' || op.type === 'layer_merge'
    || op.type === 'layer_duplicate'
}

/** Mirrors the client's own three-state log (see OperationLog.ts's header):
 *  `done` applied, `undone` reverted by its author and eligible for redo,
 *  `gone` unreachable — the author acted after undoing, or a teacher revoked
 *  it, and it can never come back. */
export interface StructuralEntry {
  op: StructuralOperation
  state: HistoryState
  /** Last accepted Undo, not the original creation, starts the redo window. */
  undoneAt?: number
}

/** Advances the structural log by one recorded operation, returning whether
 *  anything's *done*-ness changed (i.e. whether the derived mirrors need
 *  recomputing).
 *
 *  Shared transitions also govern the client. Only the engine expands
 *  multi-part gestures and coalesces opacity changes. */
export function advanceStructuralLog(entries: StructuralEntry[], op: Operation): boolean {
  if (op.type === 'operation_undo' || op.type === 'operation_redo' || op.type === 'operation_revoke') {
    const target = entries.find(e => e.op.id === op.targetOpId)
    if (!target) return false
    const before = target.state
    target.state = advanceHistory(target, op)
    if (before === target.state) return false
    if (target.state === 'undone') target.undoneAt = op.seq
    else delete target.undoneAt
    return before === 'done' || target.state === 'done'
  }
  if (preservesRedo(op.type)) return false
  for (const entry of entries) {
    if (entry.state === 'undone') entry.state = advanceHistory(entry, op)
  }
  if (!isStructuralOperation(op)) return false
  entries.push({ op, state: 'done' })
  return true
}

export function deriveLayerIds(entries: readonly StructuralEntry[], implicitLayerIds = IMPLICIT_LAYER_IDS): { aliveIds: Set<string>; deletedIds: Set<string> } {
  const aliveIds = new Set<string>(implicitLayerIds)
  const deletedIds = new Set<string>()
  for (const entry of entries) {
    if (entry.op.type === 'layer_move') continue // membership only, no lifetime change
    if (entry.state !== 'done') {
      // A2: Undo (including a subsequently abandoned branch) is positive
      // evidence that the output once existed. Never tombstone its inputs.
      if (entry.op.type !== 'layer_delete') deletedIds.add(entry.op.layerId)
      continue
    }
    switch (entry.op.type) {
      case 'layer_add':
      case 'folder_add':
        aliveIds.add(entry.op.layerId)
        break
      case 'layer_delete':
        for (const id of entry.op.layerIds) { aliveIds.delete(id); deletedIds.add(id) }
        break
      case 'layer_merge':
        aliveIds.add(entry.op.layerId)
        for (const s of entry.op.sources) { aliveIds.delete(s.id); deletedIds.add(s.id) }
        break
      // (#449) Creates one id and destroys none — the source survives being
      // copied. That is the whole difference from the merge above.
      case 'layer_duplicate':
        aliveIds.add(entry.op.layerId)
        break
    }
  }
  // An implicit or independently live id wins over a historical tombstone.
  for (const id of aliveIds) deletedIds.delete(id)
  return { aliveIds, deletedIds }
}

/** Prisma expects a mutable array for the cold-load exclusion filter. */
export const META_OP_TYPES = [...HISTORY_CONTROL_TYPES]

/** Builds a room's structural log from its resident operation log — the cold
 *  load's counterpart to `updateAliveIds` below, and the reason
 *  `operation_undo`/`_redo`/`_revoke` have to stay resident at any age (see
 *  RESIDENT_OP_TYPES). */
export function buildStructuralLog(operations: readonly Operation[]): StructuralEntry[] {
  const entries: StructuralEntry[] = []
  for (const op of operations) advanceStructuralLog(entries, op)
  return entries
}
