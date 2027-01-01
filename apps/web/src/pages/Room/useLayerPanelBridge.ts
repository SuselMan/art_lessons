import { useCallback, type RefObject } from 'react'

import { isToolEnabledInRoom } from '@grafetto/shared'
import type { PencilEngineAPI } from '../../engine'
import type { Outbox } from './net/outbox'
import type { BoardStream } from './useBoardStream'
import type { useAssignmentCanvases } from './useAssignmentCanvases'
import { useRoomStore } from '../../stores/roomStore'

/** What the layer panel needs from the engine and the editor, without knowing
 *  either exists. Each callback is stable (it reads through the ref and the
 *  store at call time), which is what keeps the memo'd panel from re-rendering
 *  with the Room — see LayerPanel's own note on #127. */
export function useLayerPanelBridge(engineRef: RefObject<PencilEngineAPI | null>, stream: BoardStream,
  assignment: ReturnType<typeof useAssignmentCanvases>['runtime'], incomplete: RefObject<boolean>, outbox: Outbox) {
  const capturePending = useCallback(() => useRoomStore.getState().assignmentCanvasId
    ? [] : outbox.captureApplied(stream.appliedOpIdsRef.current), [outbox, stream])
  const captureReview = useCallback(() => {
    const { boardId, assignmentCanvasId, userId } = useRoomStore.getState()
    const engine = engineRef.current
    const visibleSeq = assignmentCanvasId ? assignment.current?.visibleSeq() : visibleBoardSeq(stream)
    return () => {
      const current = useRoomStore.getState()
      if (!engine || engine !== engineRef.current || current.boardId !== boardId || current.userId !== userId ||
          current.assignmentCanvasId !== assignmentCanvasId || (!assignmentCanvasId && incomplete.current)) return undefined
      return visibleSeq
    }
  }, [engineRef, stream, assignment, incomplete])

  // (#263) Does this layer have any painted content? Gates the panel's delete
  // confirm the same way Clear-layer's own confirm (#171) is gated.
  const hasLayerContent = useCallback((layerId: string): boolean =>
    engineRef.current?.hasLayerContent(layerId) ?? false
  , [engineRef])

  const preloadImage = useCallback(async (src: string): Promise<void> => {
    await engineRef.current?.preloadImage(src)
  }, [engineRef])

  // (#608) A fresh import opens the transform gizmo on itself, the way a paste
  // does. The panel has already made the new layer active, so the session
  // effect frames exactly that layer — provided no selection is standing: a
  // selection would scope the session to its own region instead (#446), and
  // the frame would sit around whatever was selected, not around the picture.
  // A room whose toolset leaves transform out keeps the tool it had.
  const onImageImported = useCallback(() => {
    const { room, setSelection, setTool } = useRoomStore.getState()
    if (!isToolEnabledInRoom(room?.enabledTools, 'transform')) return
    setSelection(null)
    setTool('transform')
  }, [])

  const layerPreview = useCallback((id: string) => {
    const engine = engineRef.current
    const version = engine?.layerPreviewVersion?.(id)
    if (!engine || version === undefined) return
    return {
      source: engine, version,
      bake: () => engine.bakePreview(72, [{ id, opacity: 1 }], true),
    }
  }, [engineRef])

  return { capturePending, captureReview, hasLayerContent, preloadImage, onImageImported, layerPreview }
}

// An ACK can run ahead of the ordered stream. A received stroke can still
// be animating, and a history control can be waiting for its target.
export function visibleBoardSeq(stream: Pick<BoardStream, 'restoredSeqRef' | 'lastConfirmedSeqRef' | 'pendingPreviewsRef' | 'deferredOpsQueueRef'>) {
  let seq = Math.max(stream.restoredSeqRef.current, stream.lastConfirmedSeqRef.current)
  for (const pending of stream.pendingPreviewsRef.current.commitSeqs()) seq = Math.min(seq, pending - 1)
  for (const op of stream.deferredOpsQueueRef.current) seq = Math.min(seq, (op.seq ?? 1) - 1)
  return seq
}
