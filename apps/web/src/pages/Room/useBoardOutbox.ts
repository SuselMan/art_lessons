import type { RejectReason } from '@grafetto/shared'
import type { BoardStream } from './useBoardStream'
import { visibleBoardSeq } from './useLayerPanelBridge'
import { isBoardObserver } from './observerMode'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'

import { useRoomStore } from '../../stores/roomStore'
import { forkRoom } from '../../lib/api/api'
import { translate } from '../../i18n'
import { notifyError, notifyWarning } from '../../stores/noticeStore'
import { useSettingsStore } from '../../stores/settingsStore'
import type { Recovery } from './net/recoveryQueue'
import { Outbox } from './net/outbox'
import { evictOldest } from './net/localBoard'
import { createIndexedDbOutboxStorage } from './net/outboxStorage'
import { createOutboxVerdicts, type OutboxVerdictDeps } from './net/outboxVerdict'
import { sendOperationWithTimeout, type OperationEmitter } from './net/sendOperation'

export function notifySourceRejected(type: 'layer_merge' | 'layer_duplicate' | 'layer_move', reason: RejectReason) {
  const key = reason === 'layer_owner_locked' ? 'layers.lockedByOwner' : type === 'layer_move' ? 'room.moveDenied' : type === 'layer_merge' ? 'room.mergeDenied' : 'room.duplicateDenied'
  notifyWarning(translate(useSettingsStore.getState().locale, key), { key })
}

export function notifyDeleteRejected(stale: boolean) {
  notifyWarning(translate(useSettingsStore.getState().locale, stale ? 'room.staleDelete' : 'room.deleteDenied'), { key: 'room.deleteDenied' })
}

export function notifyClearRejected(stale: boolean) {
  notifyWarning(translate(useSettingsStore.getState().locale, stale ? 'room.staleClear' : 'room.clearDenied'), { key: 'room.clearDenied' })
}

export interface BoardOutboxDeps {
  onStorageBlocked?: (blocked: boolean) => void
  stream: BoardStream
  recovery: Recovery
  /** The board the queue belongs to — or, before the first `room_state`, the
   *  URL id standing in for it. */
  boardId: string
  socketRef: RefObject<OperationEmitter | null>
  /** Whether create_room/join_room has succeeded on this socket's lineage. */
  hasJoinedRef: RefObject<boolean>
  /** The board the server has this socket on, as far as this client knows. */
  socketBoardRef: RefObject<string | null>
  /** What a stalled or settled operation means for this client — see
   *  outboxVerdict.ts. Each is a dependency of the queue: they are all stable
   *  callbacks, so in practice only the board rebuilds it. */
  verdicts: OutboxVerdictDeps
}

/** (#289 epic, reliable history spec v0.2 §9) Every outgoing operation goes
 *  through here rather than a bare `socket.emit` — persisted to IndexedDB
 *  first, retried with exponential backoff until a real `SendResult` arrives,
 *  and replayed wholesale on reconnect (see joinFlow's resendAll). Without
 *  this, an operation whose packet was dropped was simply lost forever: it
 *  painted locally, never reached the server, and nothing ever noticed or
 *  retried it.
 *
 *  (#493) Out of Room: the queue for the board, its retirement when the board
 *  changes, and the live count the banners report. */
export function useBoardOutbox({ onStorageBlocked, stream, recovery, boardId, socketRef, hasJoinedRef, socketBoardRef, verdicts }: BoardOutboxDeps) {
  // (#201) Live size of the outbox — how much drawing exists only on this
  // device so far. Mirrored into state (rather than read off the Outbox on
  // render) because the Outbox is not a React store and its changes come
  // from socket acks, not renders.
  const [expiredUndoId, setExpiredUndoId] = useState<string>()
  const [expiredRedoId, setExpiredRedoId] = useState<string>()
  const [outboxState, setOutboxState] = useState({ pending: 0, stalled: 0 })
  const {
    pendingIdsRef, latestKnownSeqRef, checkSnapshotBoundary, confirmOperation, discardOperation,
    resolveTransformCommit, setLostWork, onProtectedUndo, onProtectedRedo,
  } = verdicts
  // (#176) The queue's key is the board, not the URL: operations are content,
  // and a page turn hands the next board a queue of its own (see the effect
  // below that retires the previous one). Before the first `room_state` a
  // joiner has no board yet; the URL id stands in so the offline screen (#313)
  // can still count a previous visit's unsent work for the common case of a
  // lesson with one board.
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const outbox = useMemo(() => new Outbox({
    recovery,
    onStorageBlocked,
    visibleSeq: () => visibleBoardSeq(stream),
    onReviewHeld: ops => {
      for (const op of ops.reverse()) {
        if (op.type === 'layer_add' || op.type === 'folder_add') pendingIdsRef.current.delete(op.layerId)
        discardOperation(op)
        resolveTransformCommit(op.id)
      }
    },
    storage: createIndexedDbOutboxStorage(evictOldest),
    // (#358) Binds this queue to this board, in storage as well as in memory.
    // `boardId` is in the dep list below for the same reason: a queue holding
    // one board's unconfirmed strokes must not survive into another — that is
    // exactly how they used to get sent there.
    roomId: boardId,
    send: op => sendOperationWithTimeout(socketRef.current, op),
    // (#298) Nothing may go out before create_room/join_room has completed:
    // the server has no room to record against and answers `not_joined`, so
    // every such send is guaranteed to fail. This used to drain on *connect*
    // instead, which on a tablet with a 384-operation backlog meant blasting
    // ~55 MB of stroke JSON at a socket that had joined nothing — every
    // reconnect, forever.
    //
    // (#176) And nothing may go out while the socket is on — or on its way to
    // — a board other than this queue's. An operation carries no board of its
    // own; the server records it against wherever the socket is. The join ack
    // for the *lesson* can land after this client has already asked to turn to
    // the teacher's board, and a `resendAll` at that moment would put the
    // first board's leftovers on the second.
    canSend: () => socketRef.current?.connected !== false && mounted.current && !isBoardObserver() && hasJoinedRef.current && socketBoardRef.current === boardId,
    // `onSettled` is the one place a definitive verdict lands, for both
    // dispatch paths (optimistic and confirmation-gated).
    ...createOutboxVerdicts({
      pendingIdsRef, latestKnownSeqRef, checkSnapshotBoundary, confirmOperation, discardOperation,
      resolveTransformCommit, setLostWork, onProtectedUndo, onProtectedRedo,
      onSourceRejected: notifySourceRejected, onClearRejected: notifyClearRejected, onDeleteRejected: notifyDeleteRejected,
      onReviewRejected: type => {
        const key = type === 'paper_dry' ? 'room.dryChanged' : 'room.noteChanged'
        notifyWarning(translate(useSettingsStore.getState().locale, key), { key })
      },
      onHistoryExpired: op => {
        if (op.type === 'operation_undo') setExpiredUndoId(op.targetOpId)
        else {
          if (op.type === 'operation_redo') setExpiredRedoId(op.targetOpId)
          notifyError(translate(useSettingsStore.getState().locale, 'room.historyExpired'), { key: 'history-expired' })
        }
      },
    }),
    // (#201) The counter the ConnectionBanner reports. Passing a plain
    // setState is safe from any callsite: React batches, and the Outbox
    // only ever calls this after a real size change.
    onPendingChange: (pending, stalled) => setOutboxState({ pending, stalled }),
  }), [
    onStorageBlocked, stream, recovery, boardId, socketRef, hasJoinedRef, socketBoardRef, pendingIdsRef, latestKnownSeqRef, checkSnapshotBoundary,
    confirmOperation, discardOperation, resolveTransformCommit, setLostWork, onProtectedUndo, onProtectedRedo,
  ])
  // (#176) For the socket effect, which must not list `outbox` as a
  // dependency — see snapshotUploaderRef.
  const outboxRef = useRef(outbox)
  outboxRef.current = outbox

  // (#313) Surfaces a previous page load's unconfirmed work immediately,
  // without waiting for a join that may never come on this visit — the
  // offline screen's whole job is to report that number at exactly the
  // moment nothing can be sent.
  //
  // (#358) Also where the *previous* room's queue is retired. Room is one
  // component for every `/room/:id` (no `key` on the route), so an in-place id
  // change — taking a copy of a closed room, opening a fork — swaps `outbox`
  // without unmounting anything, and the instance left behind kept its retry
  // timers, its unsent entries, and a `send` closing over the shared socket
  // ref that has since joined the new room. Its next retry then landed in that
  // room, because an operation carries no room of its own and the server
  // records whatever arrives against the socket's current one.
  //
  // Retired by comparing instances rather than from this effect's cleanup:
  // StrictMode runs mount → cleanup → mount while `useMemo` keeps handing back
  // the same Outbox, so a disposing cleanup would leave the live queue dead in
  // development and nowhere else. Comparing means a simulated remount sees two
  // identical refs and does nothing.
  const previousOutbox = useRef(outbox)
  useEffect(() => {
    if (previousOutbox.current !== outbox) {
      previousOutbox.current.dispose()
      previousOutbox.current = outbox
    }
    if (!isBoardObserver()) void outbox.hydrate()
  }, [outbox])

  const held = outboxState.stalled ? outbox.heldChanges() : undefined
  const outboxActions = held?.entries.length ? {
    held: held.entries.length,
    separate: held.canSeparate && outboxState.pending === outboxState.stalled ? () => outbox.separateHeldChanges() : undefined,
    fork: held.forkBase === undefined ? undefined : async () => {
      const locale = useSettingsStore.getState().locale
      try {
        const id = await outbox.forkHeldChanges(async (source, throughSeq) => {
          const name = translate(locale, 'lessons.forkedName', { name: useRoomStore.getState().room?.name ?? '' })
          const copy = await forkRoom(source, { scope: 'board', name, throughSeq })
          if (copy.throughSeq !== throughSeq) throw new Error('Recovery version unavailable')
          return copy.room.id
        })
        // Start a fresh socket and store. A client-side route change can rejoin the old lesson.
        if (id && mounted.current && outboxRef.current === outbox) window.location.assign('/room/' + id)
      } catch {
        notifyError(translate(locale, 'lessons.error.fork'), { key: 'lessons.error.fork' })
      }
    },
    save: () => {
      const changes = outbox.heldChanges().entries.map(({ op, heldReason }) => ({ op, heldReason }))
      if (!changes.length) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([JSON.stringify(changes)], { type: 'application/json' }))
      link.download = 'grafetto-changes.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    },
  } : undefined

  return { outbox, outboxRef, outboxState, expiredUndoId, expiredRedoId, outboxActions }
}
