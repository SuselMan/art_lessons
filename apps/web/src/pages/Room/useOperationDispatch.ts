import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from 'react'
import { nanoid } from 'nanoid'

import { placeTransform } from '../../lib/layers/placedImage'
import { validPlacement, SNAPSHOT_SEQ_INTERVAL, type Operation, type OperationDraft, type RejectReason } from '@grafetto/shared'

import { useConfirmDialog } from '../../components/ConfirmDialog/useConfirmDialog'
import type { PencilEngineAPI } from '../../engine'
import { isReviewAnnotationDraft, reviewEntries } from '../../lib/annotations/reviewHistory'
import { isLockedAgainst } from '../../lib/layers/layers'
import { translate, useT } from '../../i18n'
import { notifyWarning } from '../../stores/noticeStore'
import { useSettingsStore } from '../../stores/settingsStore'
import { useRoomStore } from '../../stores/roomStore'
import { isLocalIslandSafe } from './net/optimism'
import type { Outbox } from './net/outbox'
import { isIdentityMatrix } from '../../lib/transform/transformMath'
import type { TransformSession } from './useTransformSession'

/** What dispatchOp did with an operation (#395). `applied: true` means the
 *  engine already carries it (the optimistic local-island path); `false`
 *  means it is queued in the Outbox and only becomes real when the server
 *  confirms it. A null return means it was refused outright and nothing will
 *  ever land. Only the transform gizmo reads this — it has to keep its
 *  preview on screen until the operation is genuinely applied; every other
 *  call site ignores the result. */
export interface DispatchedOp { op: Operation; applied: boolean }

export interface OperationDispatchDeps {
  /** False until the room's content has been restored into the engine. */
  roomContentReady: boolean
  /** Frozen, closed for editing, or a board this user may only look at. */
  editingBlocked: boolean
  /** The assignment overview covers the drawing and its history. */
  historyBlocked: boolean
  expiredUndoId?: string
  expiredRedoId?: string
  latestKnownSeqRef: RefObject<number>
  connected: boolean
  outbox: Pick<Outbox, 'enqueue' | 'hasPendingHistory'>
  engineRef: RefObject<PencilEngineAPI | null>
  /** Ids this client created and the server has not confirmed yet — the
   *  "local island" an operation may act on optimistically. */
  pendingIdsRef: RefObject<Set<string>>
  isOwnerRef: RefObject<boolean>
  /** Re-derives the store's layer state from the engine's log. */
  syncFromLog: () => void
  /** Declared in Room: the gizmo's handlers write them, undo reads them. */
  transformSessionRef: RefObject<TransformSession | null>
  resetTransformSessionRef: RefObject<() => void>
}

/** (#493) How an operation leaves this client, and how one is taken back.
 *
 *  `dispatchOp` is the one door every locally made operation goes through —
 *  except for engine-emitted strokes. Offline edits apply to the local log
 *  and are reviewed against the original board version when reconnecting.
 *
 *  The refs that come in are named in the dependency lists: as parameters the
 *  lint rule no longer recognises them as refs, and a ref object never changes
 *  identity, so naming it costs nothing. Their `.current` is read at call
 *  time, on purpose, and never listed. */
export function useOperationDispatch({
  roomContentReady, editingBlocked, historyBlocked, expiredUndoId, expiredRedoId, latestKnownSeqRef, connected, outbox, engineRef, pendingIdsRef, isOwnerRef,
  syncFromLog, transformSessionRef, resetTransformSessionRef,
}: OperationDispatchDeps) {
  // A layer dialog can outlive the connection on which it opened.
  const connectedRef = useRef(connected)
  connectedRef.current = connected
  const historyBlockedRef = useRef(historyBlocked)
  historyBlockedRef.current = historyBlocked
  const t = useT()
  const { confirm } = useConfirmDialog()

  // (syncFromLog stays in Room, alongside markActive, since the mount-engine
  // effect needs it too — see the pending-snapshot replay there.)
  // #185's audit: LayerPanel's onOp and TransformGizmo's commit both go
  // through dispatchOp, and undo/redo has both header buttons and hotkeys —
  // all four paths are safe no-ops while roomContentReady is false, the same
  // window the canvas itself is already pointer-events:none for (see
  // roomContentReady's own doc comment). A single guard here rather than
  // disabling each control individually — the visible preloader already
  // covers the canvas, and this window is a couple of seconds at most.
  //
  // (#254 epic, #222) editingBlocked added to the same guard: the server
  // rejects these operations outright once the room is frozen (#256/#257) or
  // closed for editing (#222), so without this the sender could still see
  // their own stroke/undo/redo apply locally before silently failing to ever
  // reach anyone else — "drawing into the void" (see its own doc comment).
  const dispatchOp = useCallback((draft: OperationDraft, waitForServer = false, context?: Parameters<Outbox['enqueue']>[1]): DispatchedOp | null => {
    const review = useRoomStore.getState().reviewAnnotationHistory
    const earlyAnnotation = !roomContentReady && review !== null && isReviewAnnotationDraft(draft, review)
    if ((!roomContentReady && !earlyAnnotation) || editingBlocked) return null
    // (#518) The one gate on the lock, for every operation that paints.
    //
    // Before this there was exactly one, and it sat on the *pointer* path
    // (engine.setLocked, see useLayerStateSync): it stopped a
    // stroke and nothing else. The transform gizmo, the bucket, and
    // delete/cut/paste of a selection all reach the canvas without ever
    // touching that path, so all four rewrote locked layers — which is how a
    // locked layer could be dragged across the sheet.
    //
    // Here rather than at those four call sites because a fifth is always
    // coming: `isLockedAgainst` refuses whatever `paintedLayerIds` names, so
    // a new painting operation is covered by being listed in the shared
    // package, not by whoever adds the tool remembering this rule exists.
    //
    // Silent, like the stroke gate it generalizes: the closed padlock in the
    // layer panel is the explanation, and every route that can reach this in
    // normal use is already visibly refused before it is taken (the gizmo
    // does not open on a locked layer, the bucket ignores the tap, the
    // selection buttons are disabled). Anything that still arrives here is a
    // path we missed or a stale one — refusing it is the point.
    //
    // Emission only. Nothing on the *replay* side asks this: operations
    // arriving from a peer, from a rejoin, or from redo must apply whatever
    // the log says, or a layer locked today would lose every stroke drawn on
    // it yesterday, once, permanently, on every client at the same moment.
    if (isLockedAgainst(useRoomStore.getState().layerState, draft, isOwnerRef.current)) return null
    if (draft.type === 'layer_transform') {
      const state = useRoomStore.getState().layerState
      const transforms = draft.transforms.map(entry => placeTransform(state, entry))
      if (transforms.some(({ placed: p }) => p && !validPlacement(p.matrix, p.width, p.height))) {
        notifyWarning(t('layers.transformTooLarge'))
        return null
      }
      draft = { ...draft, transforms }
      // Restore the last local text raster when available. Applying just the
      // inverse to clipped or downscaled pixels would lose parts of the text.
      // Imported boards may only have projected pixels, so retain the inverse
      // transform for that case.
      const entry = transforms.length === 1 ? transforms[0] : undefined
      if (entry?.resetPlacement && !entry.placed) {
        const layer = state.items[entry.layerId]
        const source = engineRef.current?.getOperations().findLast(op =>
          op.type === 'image_import' && op.layerId === entry.layerId)
        if (layer?.kind === 'layer' && layer.text && source?.type === 'image_import' && source.text &&
            (!source.text.matrix || source.localTextPixels)) {
          draft = { type: 'image_import', layerId: entry.layerId, image: source.image,
            width: source.width, height: source.height, x: source.x, y: source.y,
            text: { ...layer.text, matrix: undefined } }
        }
      }
    }
    const op = { ...draft, id: nanoid(10), userId: useRoomStore.getState().userId, timestamp: Date.now() }

    if (earlyAnnotation) {
      if (!connected) return null
      // Confirmed arrivals project the note immediately, even while held by
      // the pixel replay gate. The engine receives it once restoration ends.
      void outbox.enqueue(op)
      return { op, applied: false }
    }

    if (!connectedRef.current || (!waitForServer && isLocalIslandSafe(op, pendingIdsRef.current))) {
      engineRef.current?.appendOperation(op) // source defaults to 'local' → broadcast via onLocalOperation
      syncFromLog()
      return { op, applied: true }
    }

    // (#289 §2/§4) References at least one id this client didn't itself
    // just create — a concurrent delete/merge/transform race is possible
    // (the server checks aliveIds, see rooms.ts), so this must not become
    // visible locally until confirmed. Sent directly, bypassing
    // appendOperation/onLocalOperation (which would paint it immediately) —
    // handleOperationConfirmed's ordinary applyRemoteOp fallback applies it
    // for real if/when operation_confirmed for this id actually arrives,
    // exactly like a peer's own op. Still goes through the Outbox (#289 §9)
    // so a dropped packet is retried rather than silently swallowed — its
    // `onSettled` handles the verdict either way.
    void outbox.enqueue(op, context)
    return { op, applied: false }
  }, [syncFromLog, roomContentReady, editingBlocked, outbox, connected, t,
      engineRef, pendingIdsRef, isOwnerRef])

  // Server-only constraints (e.g. missing pre-gesture pixels) can expire
  // a target earlier. The refusal belongs to that ID, never to the next edit.
  const atLimit = useCallback(({ op, serverSeq, queuedAfter = 0 }: NonNullable<ReturnType<PencilEngineAPI['historyTarget']>>) => op.id === expiredUndoId
    || queuedAfter + (serverSeq === undefined ? 0 : latestKnownSeqRef.current - serverSeq) >= 2 * SNAPSHOT_SEQ_INTERVAL,
  [expiredUndoId, latestKnownSeqRef])
  const subscribe = useCallback((notify: () => void) =>
    (roomContentReady && engineRef.current?.subscribeHistory?.(notify)) || (() => {}),
  [engineRef, roomContentReady])
  const undoAtLimit = useSyncExternalStore(subscribe, () => {
    if (!roomContentReady || useRoomStore.getState().assignmentCanvasId
      || (transformSessionRef.current && !isIdentityMatrix(transformSessionRef.current.matrix))) return false
    const target = engineRef.current?.historyTarget('undo')
    return target === null || (target?.op.type === 'stroke' && atLimit(target))
  })

  const reviewRedo = useRoomStore(store => !roomContentReady && store.annotationMode && store.reviewAnnotationHistory !== null
    && reviewEntries(store.reviewAnnotationHistory).some(entry => entry.state === 'undone' && entry.op.userId === store.userId))
  const redoAtLimit = useSyncExternalStore(subscribe, () => {
    if (!roomContentReady) return !reviewRedo
    const target = engineRef.current?.historyTarget('redo')
    return !target || target.op.id === expiredRedoId
  })

  // A local Undo is visible before the server has reserved its Redo.
  // Wait for either confirmation path, and never redirect the tap to another stroke.
  const deferredRedo = useRef<(() => void) | undefined>(undefined)
  const cancelDeferredRedo = useCallback(() => {
    deferredRedo.current?.()
    deferredRedo.current = undefined
  }, [])
  useEffect(() => cancelDeferredRedo, [cancelDeferredRedo, connected, editingBlocked, historyBlocked, roomContentReady])

  const requestStrokeHistory = useCallback((direction: 'undo' | 'redo'): boolean => {
    const entry = engineRef.current?.historyTarget(direction)
    if (entry?.op.type !== 'stroke') return false
    // Keyboard and stylus shortcuts bypass the disabled toolbar button.
    if (direction === 'undo' && atLimit(entry) && (connected || !useRoomStore.getState().assignmentCanvasId)) return true
    if (!connected) return false
    // A replayable gesture moves immediately in either direction. The
    // outbox serializes history and a refusal rolls back its own event.
    // Keep server-gated requests exclusive when there is no local flip.
    if (!useRoomStore.getState().assignmentCanvasId &&
        engineRef.current?.canUndoStrokeLocally(entry.op) &&
        (entry.awaitingUndo || !outbox.hasPendingHistory(entry.op.id))) return false
    if (direction === 'redo' && entry.awaitingUndo && connected) {
      const engine = engineRef.current
      cancelDeferredRedo()
      deferredRedo.current = engine?.subscribeHistory?.(() => {
        const next = engine?.historyTarget('redo')
        if (engine !== engineRef.current || next?.op.id !== entry.op.id) return cancelDeferredRedo()
        if (next.awaitingUndo) return
        cancelDeferredRedo()
        if (!historyBlockedRef.current && connectedRef.current && !outbox.hasPendingHistory(next.op.id)) {
          dispatchOp({ type: 'operation_redo', targetOpId: next.op.id }, true)
        }
      })
      return true
    }
    if (outbox.hasPendingHistory(entry.op.id)) return true
    dispatchOp({ type: direction === 'undo' ? 'operation_undo' : 'operation_redo', targetOpId: entry.op.id }, true)
    return true
  }, [connected, dispatchOp, engineRef, atLimit, outbox, cancelDeferredRedo])

  // (#263) A structural undo/redo (layer_add/layer_delete/layer_merge) can
  // silently wipe a layer's content on the canvas even though nothing is
  // actually lost from the log (see docs/adr/002-collaborative-undo.md and
  // this issue's own repro) — peekUndo/peekRedo is a read-only look at what
  // the pending call would act on, so a decline here leaves state exactly
  // as if the button/hotkey was never pressed.
  //
  // (#310) These two now await an in-app dialog instead of blocking on
  // window.confirm. One real difference: window.confirm froze all JS, so the
  // peek below could not go stale while it was up — an awaited dialog lets
  // peers' operations keep arriving. That's acceptable here because the peek
  // only decides whether to *ask*: undo()/redo() re-resolve their own target
  // when they actually run, so a confirmed undo still acts on current state.
  const latestUndo = useRef<() => Promise<void>>(async () => {})
  const handleUndo = useCallback(async () => {
    cancelDeferredRedo()
    if (historyBlockedRef.current) return
    const store = useRoomStore.getState()
    if (!roomContentReady && store.reviewAnnotationHistory !== null && store.annotationMode) {
      const target = reviewEntries(store.reviewAnnotationHistory).filter(entry => entry.state === 'done' && entry.op.userId === store.userId).at(-1)
      if (target) dispatchOp({ type: 'operation_undo', targetOpId: target.op.id })
      return
    }
    if (!roomContentReady || editingBlocked) return
    // (#405) An open session with gestures in it is what "undo" means right
    // now, and it is undone by throwing it away — nothing was committed, so
    // there is no entry on the stack to take back and nothing to confirm.
    // Reaching past it into the log would take back some *earlier* operation
    // while the preview carried on showing gestures the layer never received,
    // i.e. appear to do nothing at all. Same answer as Esc, deliberately:
    // both mean "not that", and a session is the innermost thing open.
    if (transformSessionRef.current && !isIdentityMatrix(transformSessionRef.current.matrix)) {
      resetTransformSessionRef.current()
      return
    }
    const engine = engineRef.current
    if (engine?.deferStrokeUndo?.(() => {
      if (engineRef.current === engine) void latestUndo.current()
    })) return
    const target = engine?.historyTarget('undo')?.op
    if (connectedRef.current && target && (target.type === 'layer_move' || target.type === 'layer_merge' || target.type === 'layer_duplicate' ||
      target.type === 'layer_add' || target.type === 'folder_add' || target.type === 'annotation_add')) {
      if (outbox.hasPendingHistory(target.id)) return
      // Only a server verdict may hide a shared layer. Do not offer a
      // confirmation dialog that promises a way around peer protection.
      const creating = target.type === 'layer_add' || target.type === 'layer_duplicate' || target.type === 'folder_add'
      dispatchOp({ type: 'operation_undo', targetOpId: target.id }, true, creating ? { undoLayerId: target.layerId } : undefined)
      return
    }
    const peek = engineRef.current?.peekUndo()
    if (peek?.hasOtherContent && !await confirm({
      title: t('room.undo'),
      message: t('room.confirmUndo'),
      confirmLabel: t('room.undo'),
      danger: true,
    })) return
    if (historyBlockedRef.current) return
    // Reset *after* the undo, not before: re-opening the session re-derives
    // the gizmo bounds from the layer, and doing that first would read the
    // pixels the undo is about to change. Both happen in this one task, so
    // nothing is painted in between.
    if (requestStrokeHistory('undo')) return
    const undone = engineRef.current?.undo()
    resetTransformSessionRef.current()
    if (undone) syncFromLog()
  }, [cancelDeferredRedo, outbox, dispatchOp, requestStrokeHistory, syncFromLog, roomContentReady, editingBlocked, t, confirm,
      engineRef, transformSessionRef, resetTransformSessionRef])

  latestUndo.current = handleUndo

  const handleRedo = useCallback(async () => {
    if (historyBlockedRef.current) return
    const store = useRoomStore.getState()
    if (!roomContentReady && store.reviewAnnotationHistory !== null && store.annotationMode) {
      const target = reviewEntries(store.reviewAnnotationHistory).filter(entry => entry.state === 'undone' && entry.op.userId === store.userId).at(-1)
      if (target) dispatchOp({ type: 'operation_redo', targetOpId: target.op.id })
      return
    }
    if (!roomContentReady || editingBlocked) return
    const target = engineRef.current?.historyTarget('redo')?.op
    if (target && target.id === expiredRedoId) return
    if (connectedRef.current && (target?.type === 'annotation_delete' || target?.type === 'layer_move' || target?.type === 'layer_delete' || target?.type === 'layer_merge')) {
      if (!outbox.hasPendingHistory(target.id)) dispatchOp({ type: 'operation_redo', targetOpId: target.id }, true)
      return
    }
    const peek = engineRef.current?.peekRedo()
    if (peek?.hasOtherContent && !await confirm({
      title: t('room.redo'),
      message: t('room.confirmRedo'),
      confirmLabel: t('room.redo'),
      danger: true,
    })) return
    if (historyBlockedRef.current) return
    if (engineRef.current?.historyTarget('redo')?.op.id !== target?.id) return
    // Same ordering as handleUndo above.
    if (requestStrokeHistory('redo')) return
    const redone = engineRef.current?.redo()
    resetTransformSessionRef.current()
    if (redone) syncFromLog()
  }, [expiredRedoId, outbox, dispatchOp, requestStrokeHistory, syncFromLog, roomContentReady, editingBlocked, t, confirm,
      engineRef, resetTransformSessionRef])

  return { dispatchOp, handleUndo, handleRedo, undoAtLimit, redoAtLimit }
}

// A refusal consumes this keypress, including repeats until the next keydown.
export function useProtectedUndo(engineRef: RefObject<PencilEngineAPI | null>) {
  const stopUndoRepeat = useRef(false)
  const onProtectedUndo = useCallback((targetId: string, reason: RejectReason) => {
    const target = engineRef.current?.historyTarget('undo')?.op
    const move = target?.type === 'layer_move' && target.id === targetId
    const merge = target?.type === 'layer_merge' && target.id === targetId
    if (reason !== 'layer_owner_locked' && reason !== 'peer_work' && reason !== 'dependent_work' && !move && !merge &&
        !(reason === 'target_gone' && target?.type === 'annotation_add' && target.id === targetId) &&
        !(target?.type === 'layer_duplicate' && target.id === targetId)) return false
    engineRef.current?.skipUndo(targetId)
    stopUndoRepeat.current = true
    notifyWarning(translate(useSettingsStore.getState().locale,
      target?.type === 'annotation_add' || target?.type === 'annotation_delete' ? 'room.noteChanged' :
      reason === 'layer_owner_locked' ? 'layers.lockedByOwner' : reason === 'history_expired' ? 'room.structuralHistoryExpired' :
      move ? 'room.moveDenied' : merge ? (reason === 'peer_work' ? 'room.undoMergePeer' : 'room.undoMergeDenied') :
      reason === 'peer_work' ? 'room.undoPeerWork' : 'room.undoDependentWork'), { key: 'room.undoProtected' })
    return true
  }, [engineRef])
  const onProtectedRedo = useCallback((targetId: string, reason: RejectReason) => {
    const target = engineRef.current?.historyTarget('redo')?.op
    if (reason !== 'layer_owner_locked' && reason !== 'peer_work' && reason !== 'dependent_work' &&
        !(reason === 'target_gone' && target?.type === 'annotation_delete' && target.id === targetId) &&
        ((target?.type !== 'layer_move' && target?.type !== 'layer_delete' && target?.type !== 'layer_merge') || target.id !== targetId)) return false
    engineRef.current?.skipRedo(targetId)
    stopUndoRepeat.current = true
    notifyWarning(translate(useSettingsStore.getState().locale,
      target?.type === 'annotation_add' || target?.type === 'annotation_delete' ? 'room.noteChanged' :
      reason === 'layer_owner_locked' ? 'layers.lockedByOwner' : reason === 'history_expired' ? 'room.structuralHistoryExpired' :
      target?.type === 'layer_move' ? 'room.moveDenied' : target?.type === 'layer_merge' ? 'room.redoMergeDenied' :
      reason === 'peer_work' ? 'room.redoPeerWork' : reason === 'dependent_work'
        ? 'room.redoDeleteDenied' : 'room.deleteDenied'), { key: 'room.redoProtected' })
    return true
  }, [engineRef])
  const allowUndoKey = useCallback((repeat: boolean) => {
    if (!repeat) stopUndoRepeat.current = false
    return !stopUndoRepeat.current
  }, [])
  return { onProtectedUndo, onProtectedRedo, allowUndoKey }
}
