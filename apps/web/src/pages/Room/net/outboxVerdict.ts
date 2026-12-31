import type { RefObject } from 'react'

import type { Operation, RejectReason, SendResult } from '@grafetto/shared'

import { isRecoverableContentOp } from './lostWork'

export interface OutboxVerdictDeps {
  onProtectedRedo?: (id: string, reason: RejectReason) => boolean
  onDeleteRejected?: (stale: boolean) => void
  onClearRejected?: (stale: boolean) => void
  onProtectedUndo?: (id: string, reason: RejectReason) => boolean
  onSourceRejected?: (type: 'layer_merge' | 'layer_duplicate' | 'layer_move', reason: RejectReason) => void
  onReviewRejected?: (type: 'annotation_delete' | 'paper_dry') => void
  onHistoryExpired?: (op: Operation) => void
  /** Ids this client created and the server has not confirmed yet. */
  pendingIdsRef: RefObject<Set<string>>
  /** The highest seq this client knows of anywhere, sent on every rejoin. */
  latestKnownSeqRef: RefObject<number>
  /** (#537) The server ordered this operation at `seq` — see
   *  PencilEngineAPI.confirmOperation. The broadcast normally gets there first;
   *  this is the one that still arrives when the broadcast was lost. */
  confirmOperation: (op: Operation, seq: number) => void
  /** (#537) The server refused this operation for good — take it back off
   *  this client's canvas, where it is the only place it exists. */
  discardOperation: (op: Operation) => void
  checkSnapshotBoundary: () => void
  /** Lets go of a gizmo preview held for an operation that will not land. */
  resolveTransformCommit: (opId: string) => void
  /** Shows the lost-work banner for work that cannot be recovered. */
  setLostWork: (state: { layerNames: string[]; restoredLayerIds: string[] }) => void
}

/** (#289 §9, #493) What this client does with the outbox's verdicts — the
 *  one place a definitive answer about an outgoing operation lands, for both
 *  dispatch paths (optimistic and confirmation-gated).
 *
 *  Out of the Outbox's construction in Room, where it was a pair of inline
 *  callbacks with every rule below and no test able to reach them. */
export function createOutboxVerdicts({
  pendingIdsRef, latestKnownSeqRef, confirmOperation, discardOperation, checkSnapshotBoundary,
  resolveTransformCommit, setLostWork, onReviewRejected, onHistoryExpired, onSourceRejected, onProtectedUndo, onProtectedRedo, onDeleteRejected, onClearRejected,
}: OutboxVerdictDeps): {
  onStalled: (op: Operation) => void
  onSettled: (op: Operation, result: SendResult) => void
} {
  return {
    onStalled: op => {
      console.error('operation stopped retrying after repeated failures', op.type, op.id)
      // (#395) Stop holding a transform preview for an operation that has
      // stopped trying to arrive. Showing the layer where it actually is
      // beats showing where it was meant to go with nothing indicating that
      // it never got there — the entry stays queued either way, so a later
      // resendAll can still land it.
      resolveTransformCommit(op.id)
    },
    onSettled: (op, result) => {
      if (!result.ok) {
        if (op.type === 'layer_move' || op.type === 'layer_merge' || op.type === 'layer_duplicate') {
          onSourceRejected?.(op.type, result.reason)
          return
        }
        if (op.type === 'layer_delete') {
          onDeleteRejected?.(result.reason === 'stale_delete')
          return
        }
        if (op.type === 'operation_redo' && onProtectedRedo?.(op.targetOpId, result.reason)) {
          discardOperation(op)
          return
        }
        if (op.type === 'layer_clear') {
          onClearRejected?.(result.reason === 'stale_clear')
          return // Server-gated, never applied or recoverable on another layer.
        }
        if (op.type === 'operation_undo') {
          // Restore a speculative stroke before resolving the protected target.
          // Server-gated operations have no pending engine entry to discard.
          discardOperation(op)
          if (onProtectedUndo?.(op.targetOpId, result.reason)) return
        }
        const needsNotice = (op.type === 'paper_dry' && result.reason === 'stale_source') ||
          (op.type === 'annotation_delete' && (result.reason === 'stale_source' || result.reason === 'target_gone'))
        if (needsNotice) onReviewRejected?.(op.type)
        else if (result.reason === 'history_expired') onHistoryExpired?.(op)
        else console.error('operation rejected by server', op.type, op.id, result.reason)
        if (result.reason === 'generator_closed') {
          // The outbox retains the input durably for recovery. Tell the user
          // that this part could not be included in the shared stroke.
          setLostWork({ layerNames: [], restoredLayerIds: [] })
        }
        // (#395) It will never be applied, so nothing is coming to replace
        // the held gizmo preview — drop it and put the bounds back on what
        // the layer really contains.
        resolveTransformCommit(op.id)
        // Never became real — drop it back out of the local island so a
        // later delete/merge targeting it isn't wrongly treated as safe.
        if (op.type === 'layer_add' || op.type === 'folder_add') pendingIdsRef.current.delete(op.layerId)
        // (#537) Every participant has to see the same picture, and nobody
        // else will ever see this. It used to stay on this client's canvas for
        // the rest of the lesson — a stroke refused on a locked layer, say.
        // The board queue re-creates the content as a *new* operation, so
        // taking the original back first loses nothing.
        if (op.type !== 'operation_undo') discardOperation(op)
        // Recoverable inputs are already owned by the durable board queue.
        if (result.reason === 'target_gone' && !needsNotice && !isRecoverableContentOp(op)) {
          setLostWork({ layerNames: [], restoredLayerIds: [] })
        }
        return
      }
      latestKnownSeqRef.current = Math.max(latestKnownSeqRef.current, result.seq)
      confirmOperation(op, result.seq)
      // Confirmed — a peer could plausibly reference this id from now on, so
      // it no longer qualifies as this client's own private local island
      // (see isLocalIslandSafe/dispatchOp).
      if (op.type === 'layer_add' || op.type === 'folder_add') pendingIdsRef.current.delete(op.layerId)
      checkSnapshotBoundary()
    },
  }
}
