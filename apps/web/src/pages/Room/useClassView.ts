import { isBoardObserver } from './observerMode'
import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react'
import type { Socket } from 'socket.io-client'

import type { ClassVisibility, ClientToServerEvents, Participant, ServerToClientEvents } from '@grafetto/shared'

import { useT } from '../../i18n'
import { followDestination, teacherBoardId } from '../../lib/boards/boards'
import {
  bakesLivePreview, classGrid, followChip, isForeignPersonalBoard, isPersonalBoard, neighbourInGrid, ownBoardIn,
  stripBoards,
} from '../../lib/boards/classMode'
import { dismissNotice, notifyError, pushNotice } from '../../stores/noticeStore'
import { useRoomStore } from '../../stores/roomStore'

export interface ClassViewDeps {
  socketRef: RefObject<Socket<ServerToClientEvents, ClientToServerEvents> | null>
  switchBoardRef: RefObject<((next: string) => void) | null>
  isOwnerRef: RefObject<boolean>
  /** useBoardActions' page turn — a student opening a board by hand is one. */
  selectBoard: (next: string) => void
  /** The board this client is on. */
  boardId: string | null
  participants: Participant[]
  myUserId: string
  isOwner: boolean
}

/** (#493) Class mode as the screen needs it (#595, ADR 015): which board this
 *  is and whose, the grid of works and the teacher's ‹ ›, the strip, the
 *  chip that leads a student back, raised hands — and the requests the
 *  teacher and the students send about all of it. The server already sent only
 *  what this person may see; this decides where each piece goes. Out of Room;
 *  covered by classMode.spec and boards.spec. */
export function useClassView({
  socketRef, switchBoardRef, isOwnerRef, selectBoard, boardId, participants, myUserId, isOwner,
}: ClassViewDeps) {
  const t = useT()
  const boards = useRoomStore(s => s.boards)
  const activeBoardId = useRoomStore(s => s.activeBoardId)
  const following = useRoomStore(s => s.following)
  /** The board the teacher is on — the lesson's own when `activeBoardId` is
   *  null. Undefined until the lesson is known: computed from the store's
   *  lesson id, not the URL-backed `lessonId` Room derives, which before the first
   *  room_state may still be a board's id. */
  const knownLessonId = useRoomStore(s => s.lessonId)
  const teacherBoard = knownLessonId ? teacherBoardId({ id: knownLessonId, activeBoardId }) : undefined
  // (#595, ADR 015 §6, §11) Class mode.
  // What the server put in `boards` is already what this person may see; the
  // split below is only about where each board goes on screen.
  const assignments = useRoomStore(s => s.assignments)
  const activeAssignmentId = useRoomStore(s => s.activeAssignmentId)
  const spotlightBoardId = useRoomStore(s => s.spotlightBoardId)
  const classVisibility = useRoomStore(s => s.classVisibility)
  const handsRaised = useRoomStore(s => s.handsRaised)
  /** The assignment whose works the big grid is showing; null — closed. */
  const [gridAssignmentId, setGridAssignmentId] = useState<string | null>(null)
  const [assignmentBusy, setAssignmentBusy] = useState(false)
  const presentUserIds = useMemo(() => new Set(participants.map(p => p.userId)), [participants])
  const currentBoardSummary = boards.find(b => b.id === boardId)
  const onPersonalBoard = currentBoardSummary !== undefined && isPersonalBoard(currentBoardSummary)
  const ownAssignmentBoardId = ownBoardIn(boards, activeAssignmentId, myUserId)?.id ?? null
  /** The grid, and the teacher's ‹ › on a student's board, both walk the works
   *  of one assignment: the grid's own, the board's own. */
  const gridAssignment = assignments.find(a => a.id === gridAssignmentId) ?? null
  const gridTiles = useMemo(
    () => {
      const tiles = classGrid(boards, gridAssignmentId, presentUserIds, handsRaised)
      if (isOwner) return tiles
      return [...tiles.filter(tile => tile.board.ownerId === myUserId), ...tiles.filter(tile => tile.board.ownerId !== myUserId)]
    },
    [boards, gridAssignmentId, presentUserIds, handsRaised, isOwner, myUserId],
  )
  const barTiles = useMemo(
    () => classGrid(boards, currentBoardSummary?.assignmentId ?? null, presentUserIds, handsRaised),
    [boards, currentBoardSummary?.assignmentId, presentUserIds, handsRaised],
  )
  const activeTiles = useMemo(
    () => classGrid(boards, activeAssignmentId, presentUserIds, handsRaised),
    [boards, activeAssignmentId, presentUserIds, handsRaised],
  )
  /** A student's own board in each assignment they have one in — the Class
   *  tab's "my boards". */
  const ownBoards = useMemo(() => {
    const own = new Map<string, string>()
    for (const b of boards) if (b.ownerId === myUserId && b.assignmentId) own.set(b.assignmentId, b.id)
    return own
  }, [boards, myUserId])
  /** The teacher's way to a student's work from the participants list: their
   *  board where the class is, else in the latest assignment they have one in. */
  const workOf = useCallback((userId: string) => {
    const s = useRoomStore.getState()
    const byOrder = [...s.assignments].sort((a, b) => b.order - a.order).map(a => a.id)
    for (const assignmentId of [s.activeAssignmentId, ...byOrder]) {
      const own = ownBoardIn(s.boards, assignmentId, userId)
      if (own) return own.id
    }
    return undefined
  }, [])
  /** A classmate's work this client was let in to look at: drawing on it is
   *  refused server-side (`board_not_yours`), so it is shown closed. */
  const readOnlyBoard = isBoardObserver() || isForeignPersonalBoard(currentBoardSummary, myUserId, isOwner)
  const myHandRaised = handsRaised.includes(myUserId)
  /** Raised hands of people present — the Class tab's badge counts them. */
  const handsUp = handsRaised.filter(id => presentUserIds.has(id)).length
  const followDest = knownLessonId
    ? followDestination({ lessonId: knownLessonId, activeBoardId, spotlightBoardId, ownAssignmentBoardId })
    : undefined
  /** "All works" is the teacher's always; a student's only when the lesson
   *  shows work to the class. Not in the phone shell, which only watches. */
  const canOpenGrid = isOwner || classVisibility === 'class'
  /** "Учитель смотрит вашу работу": the teacher is on this student's own board. */
  const teacherOnMyBoard = !isOwner && onPersonalBoard && currentBoardSummary?.ownerId === myUserId
    && participants.some(p => p.role === 'owner' && p.boardId === boardId)
  // One publisher keeps this board's preview current in the project list,
  // board strip and class grid — see bakesLivePreview and useLivePreviewBake.
  const bakesPreviewHere = bakesLivePreview(currentBoardSummary, boardId, myUserId, isOwner, participants)
  /** The strip is the lesson's pages only — personal boards live in the Class tab. */
  const stripList = useMemo(() => stripBoards(boards), [boards])

  const showTeacherChip = !isOwner && !following && followDest !== undefined && followDest !== boardId
  const chip = followDest === undefined ? null : followChip({
    destination: followDest, spotlightBoardId, ownAssignmentBoardId, boards,
  })
  const chipText = chip === null ? null
    : chip.kind === 'spotlight' ? t('class.chipSpotlight', { name: chip.name })
      : chip.kind === 'ownWork' ? t('class.chipOwnWork')
        : t('boards.teacherOn', { name: chip.name })
  /** (#595) A board opened from the class grid, the Class tab or the
   *  teacher's ‹ ›. For the teacher it is a visit, not a page turn: an ordinary
   *  join, never `set_active_board` — the class must not be sent to a
   *  student's work because the teacher went to look at it (ADR 015 §4). A
   *  student going to a board by hand is stepping away, like any pick. */
  const openClassBoard = useCallback((next: string) => {
    setGridAssignmentId(null)
    if (isOwnerRef.current) switchBoardRef.current?.(next)
    else selectBoard(next)
  }, [selectBoard, isOwnerRef, switchBoardRef])
  const startAssignment = useCallback((name: string) => {
    const socket = socketRef.current
    if (!socket || assignmentBusy) return
    setAssignmentBusy(true)
    socket.emit('assignment_start', { name }, result => {
      setAssignmentBusy(false)
      if (!result.ok) notifyError(t('class.error.start'), { key: 'assignment-start' })
    })
  }, [assignmentBusy, t, socketRef])
  const inviteClass = useCallback(() => {
    if (boardId) socketRef.current?.emit('invite_class_to_board', { boardId })
  }, [boardId, socketRef])

  useEffect(() => {
    const socket = socketRef.current
    if (!socket || !knownLessonId || isOwner || isBoardObserver()) return
    let noticeId: string | undefined
    let active = true
    let newestInvitation: string | undefined
    const handleInvitation: ServerToClientEvents['class_board_invitation'] = invitation => {
      if (invitation.lessonId !== knownLessonId) return
      newestInvitation = invitation.id
      noticeId = pushNotice({
        key: 'class-board-invitation',
        variant: 'neutral',
        icon: 'smart_display',
        message: invitation.personal
          ? t('class.inviteWork', { name: invitation.name })
          : t('class.inviteBoard'),
        action: {
          label: t('class.goToInvitation'),
          onClick: () => {
            socket.timeout(6000).emit('accept_class_board_invitation', { id: invitation.id }, (error, result) => {
              if (!active || newestInvitation !== invitation.id) return
              if (error || !result.ok) {
                notifyError(t('class.invitationUnavailable'), { key: 'class-invitation-unavailable' })
              } else {
                const state = useRoomStore.getState()
                state.setLesson(result.lesson)
                state.setFollowing(false)
                setGridAssignmentId(null)
                switchBoardRef.current?.(result.boardId)
              }
              if (noticeId) dismissNotice(noticeId)
            })
          },
        },
      })
    }
    socket.on('class_board_invitation', handleInvitation)
    return () => {
      active = false
      socket.off('class_board_invitation', handleInvitation)
      if (noticeId) dismissNotice(noticeId)
    }
  }, [socketRef, knownLessonId, isOwner, t, switchBoardRef])
  const setHandRaised = useCallback((raised: boolean, whose?: string) => {
    socketRef.current?.emit('set_hand_raised', whose ? { raised, userId: whose } : { raised })
  }, [socketRef])
  const setClassVisibility = useCallback((value: ClassVisibility) => {
    socketRef.current?.emit('set_class_visibility', { value })
  }, [socketRef])
  const stepInGrid = useCallback((step: -1 | 1) => {
    if (!boardId) return
    const next = neighbourInGrid(barTiles, boardId, step)
    if (next) openClassBoard(next)
  }, [boardId, barTiles, openClassBoard])

  return {
    teacherBoard, gridAssignmentId, setGridAssignmentId, assignmentBusy, currentBoardSummary, onPersonalBoard,
    ownAssignmentBoardId, gridAssignment, gridTiles, barTiles, activeTiles, ownBoards, workOf, readOnlyBoard, myHandRaised,
    handsUp, canOpenGrid, teacherOnMyBoard, bakesPreviewHere, stripList, showTeacherChip,
    chipText,
    openClassBoard, startAssignment, inviteClass, setHandRaised, setClassVisibility,
    stepInGrid,
  }
}
