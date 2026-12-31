import { useEffect, useRef, type RefObject } from 'react'
import type { PencilEngineAPI } from '../../engine'
import { saveBoardThumbnail } from '../../lib/browser/boardThumbnail'
import { useRoomStore } from '../../stores/roomStore'
import { BOARD_PREVIEW_MAX_SIDE } from './net/snapshotSync'
import { PREVIEW_IDLE_MS, PREVIEW_MIN_INTERVAL_MS } from './net/previewSchedule'
import { isBoardObserver } from './observerMode'

export async function bakeLocalThumbnail(engine: PencilEngineAPI, author: string, boardId: string) {
  try {
    const blob = await engine.bakePreview(BOARD_PREVIEW_MAX_SIDE)
    if (!blob) return false
    await saveBoardThumbnail(author, boardId, blob, true)
    return true
  } catch { return false }
}

// The server publisher must never see unconfirmed pixels. Use the same small
// GPU export during pen-up pauses, even for a draft with no socket at all.
export function useOfflineThumbnail(engineRef: RefObject<PencilEngineAPI | null>, boardId: string | null,
  author: string | null, enabled: boolean, pending: number, incomplete: RefObject<boolean>) {
  const last = useRef(0)
  useEffect(() => {
    if (!enabled || !author || !boardId || isBoardObserver()) return
    const engine = engineRef.current
    if (!engine) return
    let stopped = false
    let timer: number
    let attempts = 0
    const bake = async () => {
      if (stopped || incomplete.current || engineRef.current !== engine) return
      if (!useRoomStore.getState().strokeActive && !engine.isStampWatercolorBusy()) {
        last.current = Date.now()
        if (await bakeLocalThumbnail(engine, author, boardId) || ++attempts >= 3) return
      }
      if (!stopped) timer = window.setTimeout(bake, PREVIEW_IDLE_MS)
    }
    const hide = () => { if (document.hidden) { window.clearTimeout(timer); void bake() } }
    document.addEventListener('visibilitychange', hide)
    timer = window.setTimeout(bake, Math.max(PREVIEW_IDLE_MS, last.current + PREVIEW_MIN_INTERVAL_MS - Date.now()))
    return () => {
      stopped = true
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [engineRef, boardId, author, enabled, pending, incomplete])
}
