import { isBoardObserver } from './observerMode'
import { useEffect, useRef, type RefObject } from 'react'

import type { PencilEngineAPI } from '../../engine'
import { useRoomStore } from '../../stores/roomStore'
import { createPreviewSchedule } from './net/previewSchedule'
import type { RoomSocket } from './net/roomSocket'
import { BOARD_PREVIEW_MAX_SIDE, uploadThumbnail } from './net/snapshotSync'

const LIVE_PREVIEW_MAX_BYTES = 64 * 1024
const DRAWING_PREVIEW_MAX_SIDE = 320

export interface LivePreviewBakeDeps {
  engineRef: RefObject<PencilEngineAPI | null>
  boardId: string | null
  /** Whether this client is the board's baker — see bakesLivePreview. */
  active: boolean
  canBake: () => boolean
  assignmentCanvas?: boolean
  socketRef: RefObject<RoomSocket | null>
}

/** Keeps every open board's stored preview current, only after drawing changes.
 *  One elected client publishes during short pauses or long strokes;
 *  failed uploads are retried at the normal interval. The caller guards
 *  completed restore and pending peer strokes through canBake.
 *  The ref also receives confirmed operations from the socket stream. */
export function useLivePreviewBake({ engineRef, boardId, active, canBake, socketRef, assignmentCanvas }: LivePreviewBakeDeps) {
  const canBakeRef = useRef(canBake)
  canBakeRef.current = canBake
  const previewScheduleRef = useRef<ReturnType<typeof createPreviewSchedule> | null>(null)
  useEffect(() => {
    if (isBoardObserver() || !active || !boardId) return
    const schedule = createPreviewSchedule()
    previewScheduleRef.current = schedule
    if (useRoomStore.getState().strokeActive) schedule.notePenDown(Date.now())
    let inFlight = false
    const unsubscribe = useRoomStore.subscribe((next, prev) => {
      if (next.strokeActive === prev.strokeActive) return
      if (next.strokeActive) schedule.notePenDown(Date.now())
      else schedule.notePenUp(Date.now())
    })
    const timer = window.setInterval(() => {
      const now = Date.now()
      const engine = engineRef.current
      if (assignmentCanvas || document.hidden || !engine || engine.isStampWatercolorBusy() || inFlight || !canBakeRef.current() || !schedule.shouldBake(now)) return
      inFlight = true
      schedule.noteBaked(now)
      void uploadThumbnail(boardId, engine).then(ok => {
        if (ok) useRoomStore.getState().applyBoardsAction({ type: 'thumbnail_baked', boardId, at: new Date().toISOString() })
        else schedule.noteOperation(Date.now()) // Retry a failed first upload.
      }).finally(() => { inFlight = false })
    }, 250)
    let publishedWhileDrawing = false
    let lastCommit = -1
    const liveTimer = window.setInterval(() => {
      const drawing = useRoomStore.getState().strokeActive
      const engine = engineRef.current
      const socket = socketRef.current
      if ((!drawing && !publishedWhileDrawing && lastCommit === engine?.getOperations().length) || document.hidden || !engine || !socket?.connected || engine.isStampWatercolorBusy() || inFlight ||
        !canBakeRef.current()) return
      inFlight = true
      const commit = engine.getOperations().length
      const maxSide = drawing ? DRAWING_PREVIEW_MAX_SIDE : BOARD_PREVIEW_MAX_SIDE
      void engine.bakePreview(maxSide).then(async result => {
        let preview = result
        if (preview?.type === 'image/webp' && preview.size > LIVE_PREVIEW_MAX_BYTES) {
          if (engine.isStampWatercolorBusy()) return
          preview = await engine.bakePreview(160)
        }
        if (preview?.type !== 'image/webp') return
        const bytes = await preview.arrayBuffer()
        if (previewScheduleRef.current !== schedule || socketRef.current !== socket || !canBakeRef.current()
          || (assignmentCanvas && useRoomStore.getState().assignmentCanvasId !== boardId)) return
        if (bytes.byteLength > LIVE_PREVIEW_MAX_BYTES) return
        socket.volatile.emit('publish_class_preview', boardId, bytes)
        publishedWhileDrawing = drawing
        lastCommit = commit
      }).catch(() => {}).finally(() => { inFlight = false })
    }, 500)
    return () => {
      window.clearInterval(liveTimer)
      window.clearInterval(timer)
      unsubscribe()
      if (previewScheduleRef.current === schedule) previewScheduleRef.current = null
    }
  // `engineRef` is a ref object, stable for the component's life.
  }, [active, boardId, engineRef, socketRef, assignmentCanvas])
  return previewScheduleRef
}
