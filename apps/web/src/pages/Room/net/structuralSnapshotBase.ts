import { IMPLICIT_LAYER_IDS, type LayerState, type Operation } from '@grafetto/shared'

import { doneOperationsFromHistory } from '../../../engine'
import { replayLayerState } from '../../../lib/layers/layers'
import { makeInitialLayerState } from '../../../stores/slices/layerSlice'

/** A missing legacy prefix cannot be reconstructed by treating today's
 * uploaded roots as yesterday's implicit base. Validate before pixel handover.
 * Selection, collapsed folders and untranslated implicit names are local. */
export function assertStructuralSnapshotBase(uploaded: LayerState, prefix: readonly Operation[]): void {
  const done = doneOperationsFromHistory(prefix)
  const folded = replayLayerState(makeInitialLayerState(), done)
  const renamed = new Set(done.filter(op => op.type === 'layer_rename').map(op => op.layerId))
  const implicit = new Set(IMPLICIT_LAYER_IDS)
  const shared = (state: LayerState) => ({
    sheet: state.sheet,
    rootOrder: state.rootOrder,
    items: Object.keys(state.items).sort().map(id => {
      const item = state.items[id]
      return {
        id, kind: item.kind,
        name: !implicit.has(id) || renamed.has(id) ? item.name : undefined,
        blendMode: item.kind === 'layer' ? item.blendMode ?? 'normal' : undefined,
        alphaLocked: item.kind === 'layer' && !!item.alphaLocked,
        placed: item.kind === 'layer' && item.placed ? [item.placed.sourceId, item.placed.width, item.placed.height, item.placed.matrix] : undefined,
        textOnly: item.kind === 'layer' && !!item.textOnly,
        text: item.kind === 'layer' && item.text ? [item.text.value, item.text.color, item.text.size, item.text.width, item.text.font, item.text.x, item.text.y] : undefined,
        maskFor: item.kind === 'layer' ? item.maskFor : undefined,
        clipped: item.kind === 'layer' && !!item.clipped,
        opacity: item.opacity, visible: item.visible,
        locked: !!item.locked, ownerLocked: !!item.ownerLocked,
        children: item.kind === 'folder' ? item.children : undefined,
      }
    }),
  })
  if (JSON.stringify(shared(uploaded)) !== JSON.stringify(shared(folded))) {
    throw new Error('Stored structural base does not match its original prefix')
  }
}
