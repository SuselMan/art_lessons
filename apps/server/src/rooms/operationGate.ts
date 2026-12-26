import { annotationRejection } from './annotationPolicy.js'
import { validImageHeader, validPlacement, validLayerText, GLAZE_ID, glazeMix, needsReview } from '@grafetto/shared'
import type { StructuralBoard } from './structuralLog.js'
import { moveRejection, validMove } from './movePolicy.js'
import{hasValidRecordedPenOperation}from '@grafetto/shared'
// (#612) Whether an operation may be applied, out of rooms.ts: every gate a
// submitted operation passes — owner-only types, a target that is gone, a
// closed lesson, a board that is not the sender's, a shared lock, a frozen
// room or participant, an owner lock. Pure and synchronous: it reads two
// narrow views of the room record (the board the operation lands on, the
// lesson it belongs to) and never writes. rooms.ts looks the records up.

import type { ActiveOperation, Operation, Participant, RejectReason, Room } from '@grafetto/shared'
import { sourceAppearanceIds, deleteRejection } from './deletePolicy.js'
import { BACKGROUND_LAYER_ID, canReadSources, canClearLayer, assignmentLayerId, hasValidBrushRandomContext,hasValidBrushSourceContext, hasValidStrokeEndSample, operationLayerIds, operationReadLayerIds, paintedLayerIds } from '@grafetto/shared'

import { canDrawOnBoard } from './lessons.js'

/** What the gate reads off the board an operation targets. */
export interface GateBoard extends StructuralBoard {
  room: Pick<Room, 'boardOwnerId'>
  operationsById?: ReadonlyMap<string, Operation>
  assignmentFolder?: {
    id: string
    findOperation: (id: string) => Pick<Operation, 'userId'> | undefined
  }
  /** (#518) Layers anyone in the room locked. */
  sharedLockedLayerIds: ReadonlySet<string>
  deletedIds: ReadonlySet<string>
}

/** What the gate reads off the lesson the board belongs to. */
export interface GateLesson {
  room: Pick<Room, 'ownerId' | 'closedAt'>
  participants: ReadonlyMap<string, Pick<Participant, 'role'>>
  /** Effective freeze of this operation’s target board, projected by operationLog. */
  targetFrozen: boolean
  frozenUserIds: ReadonlySet<string>
}

/** The single choke point for "should this operation be applied" (#254
 *  epic) — pure and synchronous so it's unit-testable without a live
 *  socket.io harness (see rooms.test.ts). Folds together every owner-only
 *  runtime privilege check added by the epic:
 *   - Revoke is replay-only. Only owners can submit layer_owner_lock.
 *   - the room owner's own operations are never rejected by anything below
 *     (an owner can't freeze or lock-out themselves — see
 *     setParticipantFrozen — but this stays an explicit early return rather
 *     than relying on that alone).
 *   - a room closed for editing (#222) rejects every operation from
 *     everyone, the owner included — the one check here that is not a
 *     privilege of the owner but a state of the document.
 *   - room-wide freeze (#256) and this participant's own freeze (#257)
 *     reject *every* operation type, not just drawing ones.
 *   - an owner-locked layer (#258) rejects only operations that target it
 *     (anything carrying a top-level `layerId`, e.g. `stroke`/`image_import`
 *     — see packages/shared's Operation union for the full set).
 *
 *  (#289 epic, reliable history spec v0.2) Returns the specific
 *  `RejectReason` rather than a bare boolean — a rejected operation now gets
 *  an explicit `SendResult` back instead of the silence isOperationAllowed's
 *  boolean used to produce (socketHandlers.ts just `return`ed with no ack at
 *  all, indistinguishable to the sender from a dropped packet). The
 *  `not_owner` fallback for an unknown room is arbitrary/unreachable in
 *  practice — socketHandlers.ts only ever calls this for a roomId a socket
 *  has already successfully joined; recordOperation is the one that throws
 *  for a genuinely missing room. */
export function operationRejectReason(
  record: GateBoard, lesson: GateLesson, userId: string, op: Operation,
): RejectReason | null {
  // An old tab or an offline queue must not add strokes no client can replay.
  if (op.type === 'stroke') {
    if ((op.tool as string) === 'watercolor') return 'invalid_operation'
    if (op.tool === 'digitalBrush' && typeof op.preset === 'string') {
      if (op.preset.startsWith('brush:imported-7b6dfbc3f7cd44270cf59757@')
        || (op.preset.startsWith(`brush:${GLAZE_ID}@`) && !glazeMix(op.preset))) return 'invalid_operation'
    }
  }
  if (!hasValidRecordedPenOperation(op) || !hasValidBrushRandomContext(op) || !hasValidBrushSourceContext(op) || !hasValidStrokeEndSample(op)) return 'invalid_operation'
  // (#176) Who is asking, whether the lesson is closed or frozen — the
  // lesson's; what the operation targets and whether that is locked or gone
  // — the board's. Both are read below, from the right record each.
  const participant = lesson.participants.get(userId)
  const isOwner = participant?.role === 'owner'

  if (op.type === 'image_import' && op.placement !== undefined &&
      (op.text || !validImageHeader(op.image, op.width, op.height) || !validPlacement(op.placement, op.width, op.height))) return 'invalid_operation'
  if (op.type === 'layer_transform' && (!Array.isArray(op.transforms) || op.transforms.some(t =>
    !t || (t.placed !== undefined && (!t.placed || typeof t.placed.sourceId !== 'string' ||
      !validPlacement(t.placed.matrix, t.placed.width, t.placed.height)))))) return 'invalid_operation'
  if (op.type === 'image_import' && op.text !== undefined &&
      (!validLayerText(op.text) || !record.structuralLog.some(({ op: add, state }) =>
        state === 'done' && add.type === 'layer_add' && add.layerId === op.layerId && add.textOnly === true))) return 'invalid_operation'
  if (op.type === 'layer_background_color' && (typeof op.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(op.color))) return 'invalid_operation'
  if (op.type === 'layer_merge' && (!Array.isArray(op.sources) || op.sources.length < 2 ||
      op.sources.some(s => !s || typeof s.id !== 'string' || !Number.isFinite(s.opacity) || s.opacity < 0 || s.opacity > 1) ||
      new Set(op.sources.map(s => s.id)).size !== op.sources.length)) return 'invalid_operation'
  if (op.type === 'layer_move' && !validMove(op)) return 'invalid_operation'
  if (op.type === 'layer_delete' && !Array.isArray(op.layerIds)) return 'invalid_operation'
  if (op.type === 'operation_revoke') return 'invalid_operation'
  if (op.type === 'layer_owner_lock' && !isOwner) return 'not_owner'
  if (record.assignmentFolder && !targetsAssignmentFolder(record.assignmentFolder, op, userId)) return 'invalid_operation'

  // (#289 epic, reliable history spec v0.2 §8) Existence isn't a privilege —
  // checked before the owner short-circuit below, so not even the room's
  // owner can delete/merge/transform a layer that's already gone (a
  // concurrent delete/merge racing this one, the exact class of bug the
  // spec's §5 "merge vs delete" discussion covers). Rejecting outright here,
  // once, on the server, replaces the old behavior of silently accepting
  // both and letting every client's own replay resolve the conflict
  // independently — which could (and did, in the reasoning that led here)
  // resolve differently on different clients.
  const targets = requiredTargets(op, record.assignmentFolder?.id)
  if (targets.some(id => record.deletedIds.has(id)) || (op.type === 'layer_delete' &&
      op.layerIds.some(id => !record.aliveIds.has(id)))) return 'target_gone'

  // (#222) Checked *before* the owner short-circuit below — unlike every
  // other privilege here, closing binds the owner too. The point of a closed
  // lesson is that it has stopped changing: students fork it, and a fork is
  // only a faithful copy of the assignment if the assignment cannot drift
  // afterwards. An owner who wants to correct something reopens the room,
  // which is one toggle away and, being persisted and broadcast, is visible
  // to everyone rather than being a silent exemption. Contrast `room_frozen`
  // below, which is a live control over *other people* and never applies to
  // the person holding it.
  if (lesson.room.closedAt !== undefined) return 'room_closed'

  // (#595, ADR 015 §3) Before the owner short-circuit so the gates read top to
  // bottom — though the teacher passes it anyway: a personal board is its
  // student's and the teacher's, and nobody else's, whatever else is true.
  if (!canDrawOnBoard(userId, record.room, lesson.room.ownerId)) return 'board_not_yours'

  // (#518) Before the owner short-circuit, like `room_closed` above and for a
  // related reason: the shared lock is not a privilege one person holds over
  // others, it is a claim about the layer that everybody in the room can make
  // and everybody can take back — the owner included. An owner exemption here
  // would make it a second owner lock, which the room already has.
  //
  // Narrow on purpose: only the operations that paint (`paintedLayerIds`), so
  // a locked layer can still be renamed, moved, cleared, duplicated and
  // deleted. That is the same line the client draws — see lib/layers/layers.ts's
  // `isLockedAgainst`, which is what stops these ever being sent by a current
  // build. This check is for the ones that are not: an old tab, a replayed
  // packet, anything that has been out of the room while the lock went on.
  if (sharedLockedTargets(record, op)) return 'layer_locked'

  if (!isOwner) {
    if (lesson.targetFrozen) return 'room_frozen'
    if (lesson.frozenUserIds.has(userId)) return 'participant_frozen'
    if (ownerLockedTargets(record, op)) return 'layer_owner_locked'
  }
  if (targets.some(id => !record.aliveIds.has(id))) return 'server_error'
  if ((op.type === 'layer_add' || op.type === 'folder_add') && op.parentId && targets.length &&
      !record.structuralLog.some(e => e.op.type === 'folder_add' && e.op.layerId === op.parentId)) return 'invalid_operation'
  if (op.reviewedSeq !== undefined) {
    if (!Number.isSafeInteger(op.reviewedSeq) || op.reviewedSeq < 0) return 'invalid_operation'
    // The dependency at the reviewed cursor may arrive on another connection.
    if (op.reviewedSeq >= record.nextSeq) return 'server_error'
  }
  if (needsReview(op, record.nextSeq, record.operations, record.operationsById)) return 'stale_source'
  const target = op.type === 'operation_undo' || op.type === 'operation_redo'
    ? (record.operationsById ? record.operationsById.get(op.targetOpId)
      : record.operations.find(event => event.id === op.targetOpId)) : undefined
  const noteReason = annotationRejection(record.operations, op, target)
  if (noteReason) return noteReason
  if (op.type === 'operation_undo' || op.type === 'operation_redo') {
    if (target && !isOwner && ownerLockedTargets(record, target)) return 'layer_owner_locked'
  }
  if (op.type === 'layer_move') return moveRejection(record, op, userId, isOwner)
  if (op.type === 'layer_merge' || op.type === 'layer_duplicate') {
    const ids = operationReadLayerIds(op)
    const folders = new Set(record.structuralLog.flatMap(e => e.op.type === 'folder_add' ? [e.op.layerId] : []))
    const root = record.assignmentFolder && assignmentLayerId(record.assignmentFolder.id, '')
    const background = record.assignmentFolder ? assignmentLayerId(record.assignmentFolder.id, BACKGROUND_LAYER_ID) : BACKGROUND_LAYER_ID
    if (ids.some(id => id === background || id === root || folders.has(id))) return 'invalid_operation'
    if (typeof op.layerId !== 'string' || !op.layerId || record.aliveIds.has(op.layerId) || record.deletedIds.has(op.layerId)) return 'invalid_operation'
    if (op.parentId && op.parentId !== root &&
        (!record.aliveIds.has(op.parentId) || !folders.has(op.parentId))) return 'target_gone'
    if (op.type === 'layer_merge' && !isOwner && ids.some(id => record.lockedLayerIds.has(id))) return 'layer_owner_locked'
    const appearance = op.type === 'layer_merge' ? sourceAppearanceIds(record, ids) : undefined
    return canReadSources(ids, op.visibleSeq, record.nextSeq, record.operations, appearance) ? null : 'stale_source'
  }
  if (op.type === 'layer_delete' || op.type === 'operation_redo' || op.type === 'operation_undo') {
    if (op.type !== 'layer_delete') {
      const reason = moveRejection(record, op, userId, isOwner)
      if (reason) return reason
    }
    return deleteRejection(record, op, userId, isOwner, !!record.assignmentFolder)
  }
  if (op.type === 'layer_clear' && !canClearLayer(op.layerId, op.visibleSeq, record.nextSeq, record.operations)) return 'stale_clear'
  // Older clients discard unknown reasons. Reuse an existing transient
  // response so the original ID remains durable while creation is in flight.
  return null
}

/** A folder's authority also covers sources and destinations. Even the
 * teacher must submit an operation to the scope that owns its targets. */
function targetsAssignmentFolder(folder: NonNullable<GateBoard['assignmentFolder']>, op: ActiveOperation, userId: string): boolean {
  const rootId = assignmentLayerId(folder.id, '')
  const inFolder = (id: unknown) => typeof id === 'string' && id.length > rootId.length && id.startsWith(rootId)
  switch (op.type) {
    case 'operation_undo':
    case 'operation_redo':
      return folder.findOperation(op.targetOpId)?.userId === userId
  }
  if ('parentId' in op && op.parentId != null && op.parentId !== rootId && !inFolder(op.parentId)) return false
  const structuralIds = 'layerId' in op || 'layerIds' in op ? operationLayerIds(op) : []
  return structuralIds.every(inFolder)
    && paintedLayerIds(op).every(inFolder)
    && operationReadLayerIds(op).every(inFolder)
}

/** Whether a non-owner's operation touches a layer the owner reserved.
 *
 *  (#412) `layer_opacity` and `layer_visibility` carry a *list* of targets
 *  now, and the plain `'layerId' in op` test below would simply stop seeing
 *  them — turning the mass form into a way around the owner's lock while the
 *  single form stayed correctly refused. A silent privilege escalation is the
 *  worst shape this could have taken, so the two pluralised types are named
 *  explicitly rather than inferred from whether some field happens to exist.
 *
 *  `layer_move` joined them in #413 for the same reason — it carries a group
 *  now — and it was gated before, so leaving it out would have *removed* a
 *  check rather than failed to add one.
 *
 *  (#518) `layer_transform` is now gated too — the question the note below
 *  left open, answered. It carries its targets in `transforms`, so the
 *  `'layerId' in op` test could never see them, and the result was that the
 *  one operation able to move a whole layer bodily across the sheet was the
 *  one operation an owner lock did not stop. Delete and its Redo check
 *  every target together in deleteRejection. */
function ownerLockedTargets(record: GateBoard, op: Operation): boolean {
  if (op.type === 'layer_opacity' || op.type === 'layer_visibility' || op.type === 'layer_move') {
    return operationLayerIds(op).some(id => record.lockedLayerIds.has(id))
  }
  if (op.type === 'layer_transform') {
    return paintedLayerIds(op).some(id => record.lockedLayerIds.has(id))
  }
  return 'layerId' in op && record.lockedLayerIds.has(op.layerId)
}

/** (#518) Whether the operation paints into a layer someone in the room has
 *  locked. Reads `paintedLayerIds` rather than any field test of its own —
 *  that is the whole lesson of the note above: a rule written against the
 *  *shape* of an operation stops seeing operations whose shape it did not
 *  anticipate, silently, and in the direction that lets things through. */
function sharedLockedTargets(record: GateBoard, op: Operation): boolean {
  if (record.sharedLockedLayerIds.size === 0) return false
  // `layer_clear` empties a layer from the row's own menu, next to Delete, and
  // is exempt on both sides — see lib/layers/layers.ts's LOCK_EXEMPT_OP_TYPES for the
  // reasoning. Named here rather than shared as a list because the two sides
  // are allowed to disagree in only one direction, and a server that reads its
  // policy from the client's is not a check.
  if (op.type === 'layer_clear') return false
  return paintedLayerIds(op).some(id => record.sharedLockedLayerIds.has(id))
}

// A missing dependency may still be in flight. Never retry a known tombstone.
// Do not look up the new id of a copy, merge or insertion as an existing target.
function requiredTargets(op: Operation, folder?: string): string[] {
  const parent = 'parentId' in op && op.parentId && (!folder || op.parentId !== assignmentLayerId(folder, ''))
    ? [op.parentId] : []
  switch (op.type) {
    case 'layer_add': return op.maskFor ? [op.maskFor, ...parent] : parent
    case 'folder_add': return parent
    case 'layer_duplicate': return [op.sourceId, ...parent]
    case 'layer_merge': return [...op.sources.map(s => s.id), ...parent]
    case 'layer_visibility':
    case 'layer_opacity': return operationLayerIds(op)
    case 'layer_lock':
    case 'layer_owner_lock':
    case 'layer_style':
    case 'layer_rename': return [op.layerId]
    default: return paintedLayerIds(op)
  }
}
