import { BACKGROUND_LAYER_ID } from '@grafetto/shared'
import { hexToRgb } from '../../lib/browser/color'
import type { Outbox } from './net/outbox'
import { useLayoutEffect, type RefObject } from 'react'

import { computeCompositeOrder, isLayerLocked, isVisibleUnderSolo, soloKeepSet } from '../../lib/layers/layers'
import type { PencilEngineAPI } from '../../engine'
import { useRoomStore } from '../../stores/roomStore'
import { isDrawingTool } from '../../stores/slices/toolSlice'

/** (#493) What the engine is told about layers, and who is allowed to paint.
 *
 *  Reads the layer state and the selected tool from the store, because that is
 *  where they live; `isOwner` comes in as an argument, because Room derives it
 *  from the participant list rather than holding it. That is the line this
 *  decomposition draws generally — the store's facts are asked for directly,
 *  Room's own derivations are handed over.
 *
 *  The interesting half is `setLocked`, which is one gate standing for four
 *  unrelated reasons a stroke must not start, deliberately kept as one:
 *
 *  - the layer is locked, or its owner has reserved it (#488), or it inherits
 *    a lock from a folder above it (#518) — until that was checked here, a
 *    non-owner could draw on a reserved layer, watch the ink appear, and have
 *    the server reject every stroke of it;
 *  - the layer is hidden, or a solo has put it out of view (#359, #557) — it is not in the composite, so the stroke
 *    would be invisible to everyone including its author while still reaching
 *    every participant and the log;
 *  - a non-painting tool is selected (#155, #405) — the gizmo and the ruler are
 *    overlays rather than something that swallows the canvas's own pointer
 *    events, so without this a gizmo drag also drew a stroke underneath it.
 *
 *  `setLocked` only gates `PencilEngine._onStart`; it never touches layerState,
 *  so none of this shows the layer as locked in the panel. It is purely "do not
 *  start a stroke right now". */
export function useLayerStateSync(engineRef: RefObject<PencilEngineAPI | null>, outbox: Outbox, isOwner: boolean, brushResourcesReady = true, editingTextId?: string): void {
  const layerState = useRoomStore(s => s.layerState)
  const tool = useRoomStore(s => s.tool)
  const soloIds = useRoomStore(s => s.soloIds)
  const setSoloIds = useRoomStore(s => s.setSoloIds)

  const retiring = outbox.isUndoingLayer(layerState.activeId)
  useLayoutEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    // Keep the shared layer visible until admission, but never queue ink
    // behind an Undo that will remove its destination.
    if (retiring) {
      const activeId = layerState.rootOrder.find(id => id !== BACKGROUND_LAYER_ID &&
        layerState.items[id]?.kind === 'layer' && !outbox.isUndoingLayer(id)) ?? BACKGROUND_LAYER_ID
      engine.setActiveLayer(activeId)
      useRoomStore.getState().setLayerStateLocal({ ...layerState, activeId, selectedIds: [] })
      return
    }
    engine.setActiveLayer(layerState.activeId)
    const active = layerState.items[layerState.activeId]
    engine.setLocked(
      (active?.kind === 'layer' && (!!active.textOnly || !!active.placed)) ||
      isLayerLocked(layerState, layerState.activeId, isOwner)
      // (#557) Under solo rather than merely visible: a layer the solo has
      // put out of view is invisible to its author in exactly the sense #359
      // is about, and refuses paint for the same reason.
      || !isVisibleUnderSolo(layerState, layerState.activeId, soloIds)
      || !isDrawingTool(tool) || !brushResourcesReady,
    )
    // The picture, then this viewer's look at it. The order is the shared
    // visibility and nothing else, so exportPNG (and the room thumbnail
    // through it) never sees the solo; only the on-screen composite does.
    engine.setCompositeOrder(computeCompositeOrder(layerState),
      layerState.backgroundColor ? hexToRgb(layerState.backgroundColor) : undefined,
      layerState.items[BACKGROUND_LAYER_ID]?.visible ?? true,
      new Set(Object.values(layerState.items).filter(item => item.kind === 'layer' && item.alphaLocked).map(item => item.id)), layerState.sheet)
    const soloKeep = soloKeepSet(layerState, soloIds)
    const visible = editingTextId ? new Set(soloKeep ?? Object.keys(layerState.items)) : soloKeep
    if (editingTextId) visible?.delete(editingTextId)
    engine.setDisplayFilter(visible)
    // A solo whose every target has been deleted (by a peer, say) is over —
    // `soloKeepSet` already shows everything again; this just stops the
    // panel's switch from staying lit for a solo of nothing.
    if (soloKeep === null && soloIds.length > 0) setSoloIds([])
    // `engineRef` is listed and `engineRef.current` deliberately is not. The
    // ref object never changes identity, so naming it costs nothing and keeps
    // the lint rule — which stopped recognising it as a ref once it became a
    // parameter — from reporting a real-looking miss. The *instance* is a
    // different matter: the engine is created by a later effect than this one
    // first runs, so depending on it would re-run this on the engine's
    // arrival, and it is read at call time precisely so that never matters.
  }, [outbox, retiring, editingTextId, brushResourcesReady, engineRef, layerState, tool, isOwner, soloIds, setSoloIds])
}
