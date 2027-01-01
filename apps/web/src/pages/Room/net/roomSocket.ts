import { receivePalette } from './localPalette'
import { cacheRoom, cacheOperations } from './localBoard'
import { ME_QUERY_KEY } from '../../../lib/api/authState'
import type { Me } from '@grafetto/shared'
import { observerLessonId } from '../observerMode'
import type {BrushSourceContext} from '@grafetto/shared'
import type { RefObject } from 'react'
import { io, type Socket } from 'socket.io-client'

import type { ClientToServerEvents, Operation, ServerToClientEvents } from '@grafetto/shared'

import type { PencilEngineAPI } from '../../../engine'
import { BANNED_ERROR_CODE, noteBanned } from '../../../lib/api/banned'
import { prepareBrushPresets, setBrushRoomScope, loadBrushLibrary, refreshBrushLibrary } from '../../../lib/api/brushLibrary'
import { dismissNotice, notifyError } from '../../../stores/noticeStore'
import { useRoomStore } from '../../../stores/roomStore'
import { createBoardEventHandlers } from './boardEvents'
import { createConfirmedStreamHandler, type ConfirmedStreamDeps } from './confirmedStream'
import { createJoinFlow, type JoinFlowDeps } from './joinFlow'
import { createPeerEventHandlers, type PeerEventDeps } from './peerEvents'
import { createRoomControlEventHandlers, type RoomControlEventDeps } from './roomControlEvents'
import { createRoomStateHandler, type RoomStateDeps } from './roomStateHandler'
import { createSocketRevival } from './socketRevival'
import { createOrderedBrushGate } from './orderedBrushGate'

export type RoomSocket = Socket<ServerToClientEvents, ClientToServerEvents>

// Replayed polling GETs can overlap the next poll and kill the session
// before upgrade. Keep polling available where WebSocket is blocked.
export const openRoomSocket: RoomSocketDeps['openSocket'] = auth => io({
  auth, withCredentials: true, path: `${import.meta.env.BASE_URL}socket.io`,
  transports: ['websocket', 'polling'],
  tryAllTransports: true,
})

/** Everything the handlers need, gathered once. Named after the handler deps
 *  they feed, so a field's meaning is documented where it is used; what is
 *  listed here on its own is what this function adds around them. */
export type RoomSocketDeps =
  & Pick<JoinFlowDeps,
    | 'routeAssignmentCanvas' | 'shownAssignmentCanvas' | 'isCreator' | 'creatorDraft' | 'applyIdentity' | 'setRoomContentReady' | 'hasJoinedRef' | 'lastJoinAttemptRef' | 'pendingJoinRef'
    | 'myDisplayNameRef' | 'outboxRef' | 'wantedBoardRef' | 'boardIdRef' | 'socketBoardRef' | 'isOwnerRef' | 'tRef'>
  & Pick<RoomStateDeps<PencilEngineAPI>,
    | 'holdReviewArrivals' | 'replaceUrl' | 'enterBoard' | 'awaitPaper' | 'markJoinRestoreDone' | 'clearRestoreFailure' | 'restoreCatchup'
    | 'firstRoomStateReceivedRef' | 'awaitingSeededBoardStateRef' | 'pendingSnapshotRef' | 'snapshotGateRef'>
  & Omit<ConfirmedStreamDeps, 'engineRef' | 'confirmOwnOperation' | 'requestFullResync'>
  & Pick<PeerEventDeps, 'roomContentReadyRef' | 'markActive' | 'forgetDrawingActivity'>
  & Pick<RoomControlEventDeps, 'queryClient' | 'retryJoinRef' | 'setJoinState'>
  & {
    /** The lesson this socket is for — the URL id at the moment it was built.
     *  `id` itself may change underneath (a board id replaced by its lesson's)
     *  without the socket being rebuilt, so the first join uses this one. */
    sessionId: string
    /** Makes the socket. A parameter so a test can hand in a fake. */
    openSocket: (auth: { roomStateChunks: true; observeLessonId?: string }) => RoomSocket
    engineRef: RefObject<PencilEngineAPI | null>
    /** Published: the live socket, for every hook that emits over it. */
    socketRef: RefObject<RoomSocket | null>
    /** Published: a page turn, for the strip, the chip and the follow logic. */
    switchBoardRef: RefObject<((next: string) => void) | null>
    /** (#346) Published: a full resync, for the paper and restore retries. */
    requestFullResyncRef: RefObject<(() => void) | null>
    /** (#537) The broadcast's reading of an own operation's seq. */
    confirmOwnOperation: (op: Operation, seq: number) => void
    /** The socket is connected (true) or has dropped (false). */
    onConnectionChange: (connected: boolean) => void
    beforeTransportRestore?: () => Promise<void>
    deferTransportConfirmation?: (apply: () => void) => void
    onConnectFailure?: () => void
  }

/** (#84/#37/#38, #493) The room's socket for one lesson: built, kept alive,
 *  and wired to every event this page answers. Returns the teardown.
 *
 *  A plain function run from Room's socket effect rather than a hook, on
 *  purpose: the effect's dependency list is what decides when the socket is
 *  torn down and rebuilt, and keeping that list in Room — where the lint rule
 *  can check it against what is actually passed here — is the whole safety
 *  net for "a page turn must never reconnect". A hook taking these as
 *  arguments would hide that list behind its own.
 *
 *  (#176, ADR 014 §4) One socket per *lesson*: a page turn is a `join_room` on
 *  this same socket, never a new one. Nothing per-board may be captured by
 *  value here — the outbox and the snapshot uploader are reached through refs
 *  for exactly that reason. */
export function connectRoomSocket(deps: RoomSocketDeps): () => void {
  const {
    sessionId: id, openSocket, socketRef, switchBoardRef, requestFullResyncRef, onConnectionChange,
    firstRoomStateReceivedRef, socketBoardRef, wantedBoardRef, confirmOwnOperation,
  } = deps
  // A new socket is a new first `room_state` — the one that tells a joiner
  // the lesson's config. Reset here rather than only at mount so a
  // navigation into another lesson (takeRoomCopy) learns that lesson's name
  // and paper instead of keeping the previous one's.
  firstRoomStateReceivedRef.current = false
  setBrushRoomScope(id)

  const observing = observerLessonId()
  const author = observing === null ? deps.queryClient?.getQueryData?.<Me>(ME_QUERY_KEY)?.userId : undefined
  const socket = openSocket(observing === null
    ? { roomStateChunks: true }
    : { roomStateChunks: true, observeLessonId: observing })
  if (observing !== null) {
    document.documentElement.dataset.boardObserver = ''
  }
  socketRef.current = socket

  // (#504) socket.io переподключается само — кроме двух случаев, в которых
  // оно объявляет, что больше не пытается, и тогда открытая комната висит на
  // «Нет связи» до перезагрузки страницы. См. socketRevival.ts: там и
  // перечень случаев, и почему у страницы комнаты нет законной причины
  // принять такой ответ.
  const revival = createSocketRevival(socket)
  const joinRoom: ClientToServerEvents['join_room'] = (data, ack) => {
    if (observing !== null) {
      socket.timeout(10_000).emit('observe_board', data, (error, result) => {
        ack(error ? { ok: false, error: 'server_busy' } : result)
      })
    } else socket.emit('join_room', data, ack)
  }

  // (#493) Joining and staying joined — create/rejoin, page turns,
  // following, gap resync — see joinFlow.ts. Handed the two joining emits
  // rather than the socket.
  const {
    isInitialBrushSelectionPending, joinCredentials, reportJoinFailure, handleConnect, switchBoard, maybeFollow, requestFullResync,
  } = createJoinFlow({
    ...deps, id, joinRoom,
    createRoom: (data, ack) => { socket.emit('create_room', data, ack) },
    isCurrentSocket: () => socket === socketRef.current,
    noteConnected: () => {
      onConnectionChange(true)
      revival.noteConnect()
    },
  })
  switchBoardRef.current = next => { void switchBoard(next) }
  // The initial room_state precedes the join ack. Once we know who joined,
  // target their assignment even if they already had a folder in the roster.
  const unsubscribeAssignmentEntry = useRoomStore.subscribe((state, previous) => {
    if (state.userId !== previous.userId && state.boards.some(board => board.canvasFolder)) maybeFollow()
  })
  // (#346) Published for the paper retry, which lives outside this function —
  // see requestFullResyncRef's own comment in Room.
  requestFullResyncRef.current = requestFullResync

  // (#493) Where a room_state takes this client, and what it does with the
  // content — see roomStateHandler.ts.
  const handleRoomState = createRoomStateHandler({
    ...deps, id, joinRoom, joinCredentials, reportJoinFailure, requestFullResync, maybeFollow,
  })
  // (#493) Out of line — see confirmedStream.ts.
  const handleOperationConfirmed = createConfirmedStreamHandler({ ...deps, confirmOwnOperation, requestFullResync })

  // (#152) peer_cursor itself is not handled here at all — Room had nothing to
  // do with it beyond forwarding into Room-level state (which is exactly what
  // re-rendered the whole component up to ~30Hz per moving peer). PeerCursors
  // subscribes directly (see its own component) — position updates never reach
  // Room's render tree.

  const handleDisconnect = (reason: string) => {
    deps.outboxRef.current.noteDisconnect?.()
    onConnectionChange(false)
    revival.noteDisconnect(reason)
  }

  // (#504) Раньше не слушался вовсе, а это половина проблемы: отказ в
  // хендшейке (серверный `io.use()` не смог резолвить личность — например,
  // новый контейнер уже принимает сокеты, а Prisma ещё не отвечает) socket.io
  // считает окончательным и больше не пытается.
  // (#587) Кроме одного отказа, который окончателен по-настоящему: бан.
  // Оживлять такой сокет — значит стучаться в сервер раз в пять секунд до
  // закрытия вкладки; вместо этого всё приложение уходит на экран бана.
  const handleConnectError = (err: Error) => {
    if (err.message === BANNED_ERROR_CODE) {
      noteBanned()
      return
    }
    deps.onConnectFailure?.()
    revival.noteConnectError()
  }

  // (#493) Three domains out of line, as handler factories — see
  // peerEvents.ts, boardEvents.ts and roomControlEvents.ts. The `socket.on`
  // table below still lists every event this page answers.
  const peer = createPeerEventHandlers({ ...deps, requestFullResync })
  const board = createBoardEventHandlers({ ...deps, maybeFollow })
  const control = createRoomControlEventHandlers({ ...deps, sessionId: id, requestFullResync })

  let disposed = false
  let brushFailed = false
  let brushNotice: string | undefined
  const retryBrushes = () => {
    if (disposed || !brushFailed) return
    brushFailed = false
    // Failed gates deliberately discard their stream. Reconnect requests a
    // fresh room_state; never resume a partially admitted old event queue.
    brushes = createBrushGate()
    if (brushNotice) dismissNotice(brushNotice)
    brushNotice = undefined
    socket.connect()
  }
  const createBrushGate = () => createOrderedBrushGate(prepareBrushPresets, error => {
    console.error('Imported brush preparation failed', error instanceof Error ? `${error.name}: ${error.message}` : error)
    brushFailed = true
    revival.cancel()
    onConnectionChange(false)
    deps.engineRef.current?.setLocked(true)
    deps.setRoomContentReady(false)
    brushNotice = notifyError(deps.tRef.current('brushLibrary.error'), {
      key: 'brush-library', durationMs: null,
      action: { label: deps.tRef.current('common.retry'), onClick: retryBrushes },
    })
    socket.disconnect()
  })
  let brushes = createBrushGate()
  let brushBoardScope = id
  const ordered = <Args extends unknown[]>(
    apply: (...args: Args) => void | Promise<void>,
    presets: (...args: Args) => (string | undefined)[] = () => [],
    sources:(...args:Args)=>readonly (BrushSourceContext|undefined)[]=()=>[],
  ) => (...args: Args): void => {
    // Resolving room_state may replace the board gate. Read dispatch afterwards.
    const required = presets(...args)
    brushes.dispatch(required, () => apply(...args), sources(...args))
  }
  const presetFor = (operation: Operation): string | undefined => 'preset' in operation ? operation.preset : undefined

  socket.on('lesson_state',               ordered(board.lesson_state))
  socket.on('participant_hand_changed',   ordered(board.participant_hand_changed))
  socket.on('board_thumbnail_updated',    ordered(board.board_thumbnail_updated))
  socket.on('assignment_presence',       ordered(board.assignment_presence))
  socket.on('peer_board_changed',         ordered(board.peer_board_changed))
  socket.on('active_board_changed',       ordered(board.active_board_changed))
  socket.on('board_created',              ordered(board.board_created))
  socket.on('board_renamed',              ordered(board.board_renamed))
  socket.on('boards_reordered',           ordered(board.boards_reordered))
  socket.on('board_deleted',              ordered(board.board_deleted))
  socket.on('connect',                    handleConnect)
  let tailOperations: Operation[] = []
  let partialOperation = ''
  const dispatchRoomState = ordered(async (state: Parameters<ServerToClientEvents['room_state']>[0]) => {
    if (deps.shownAssignmentCanvas?.()) await deps.beforeTransportRestore?.()
    if (author) {
      cacheRoom(state, author)
      const palette = receivePalette(author, state.lesson.id, state.palette, ({ color, add }) => {
        if (socket.connected) socket.emit(add ? 'palette_add_color' : 'palette_remove_color', { color })
      })
      return handleRoomState({ ...state, palette })
    }
    return handleRoomState(state)
  }, state => {
    if (brushBoardScope !== state.room.id) {
      brushes.cancel()
      brushes = createBrushGate()
      brushBoardScope = state.room.id
    }
    setBrushRoomScope(state.room.id)
    // The creator is about to save the draft selection. Avoid displaying the
    // server defaults in the meantime. Replay can still request its own metadata.
    if (state.room.id !== id || !isInitialBrushSelectionPending()) {
      void loadBrushLibrary().catch(error => console.warn('Room brush metadata unavailable', error))
    }
    return state.tailOperations.map(presetFor)
  },state=>state.tailOperations.map(op=>op.type==='stroke'?op.brushSource:undefined))
  socket.on('room_state_tail', fragment => {
    const lines = (partialOperation + fragment).split('\n')
    partialOperation = lines.pop()!
    for (const line of lines) tailOperations.push(JSON.parse(line) as Operation)
  })
  socket.on('room_state', state => {
    const operations = tailOperations
    tailOperations = []
    partialOperation = ''
    dispatchRoomState(operations.length ? { ...state, tailOperations: operations } : state)
  })
  socket.on('operation_confirmed',        ordered(message => {
    if (author) cacheOperations(brushBoardScope, author, [{ ...message.operation, seq: message.seq }])
    const apply = () => handleOperationConfirmed(message)
    if (deps.deferTransportConfirmation) deps.deferTransportConfirmation(apply)
    else apply()
  }, message => [presetFor(message.operation)],message=>[message.operation.type==='stroke'?message.operation.brushSource:undefined]))
  socket.on('peer_joined',                ordered(peer.peer_joined))
  socket.on('peer_left',                  ordered(peer.peer_left))
  socket.on('peer_stroke_live',           ordered(data => { if (!deps.shownAssignmentCanvas?.()) peer.peer_stroke_live(data) }, data => [data.preset],data=>[data.brushSource]))
  socket.on('peer_stroke_live_end',       ordered(data => { if (!deps.shownAssignmentCanvas?.()) peer.peer_stroke_live_end(data) }))
  socket.on('palette_updated', ordered(({ palette }) => {
    const lesson = useRoomStore.getState().lessonId
    control.palette_updated({ palette: author && lesson ? receivePalette(author, lesson, palette) : palette })
  }))
  socket.on('room_frozen_changed',        ordered(control.room_frozen_changed))
  socket.on('room_brush_selection_changed', () => { void refreshBrushLibrary().catch(error => console.warn('Brush selection refresh failed', error)) })
  socket.on('room_voice_enabled',         ordered(control.room_voice_enabled))
  socket.on('room_tools_changed',         ordered(control.room_tools_changed))
  socket.on('room_closed_changed',        ordered(control.room_closed_changed))
  socket.on('participant_frozen_changed', ordered(control.participant_frozen_changed))
  socket.on('join_request_created',       ordered(control.join_request_created))
  socket.on('join_request_resolved',      ordered(control.join_request_resolved))
  socket.on('kicked',                     ordered(control.kicked))
  socket.on('disconnect', reason => {
    tailOperations = []
    partialOperation = ''
    handleDisconnect(reason)
  })
  socket.on('connect_error',              handleConnectError)

  return () => {
    disposed = true
    unsubscribeAssignmentEntry()
    if (brushNotice) dismissNotice(brushNotice)
    brushes.cancel()
    setBrushRoomScope(undefined)
    // Раньше `socket.disconnect()`: иначе запланированная попытка заведёт
    // сокет комнаты, которую уже покинули.
    revival.cancel()
    socket.disconnect()
    socketRef.current = null
    requestFullResyncRef.current = null
    switchBoardRef.current = null
    socketBoardRef.current = null
    wantedBoardRef.current = null
  }
}
