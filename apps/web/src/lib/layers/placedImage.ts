import { toHomography, type LayerState, type LayerTransformOperation, type PlacedImage } from '@grafetto/shared'
import { applyMatrix, composeMatrix, type TransformMatrix } from '../transform/transformMath'

export function fitImage(width: number, height: number, pageW: number, pageH: number): TransformMatrix {
  const scale = Math.min(pageW / width, pageH / height)
  return [scale,0,0,0,scale,0,(pageW-width*scale)/2,(pageH-height*scale)/2,1]
}

export function imageBounds({ matrix, width, height }: PlacedImage) {
  const corners = [0,width].flatMap(x => [0,height].map(y => applyMatrix(matrix,x,y)))
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y)
  const x = Math.min(...xs), y = Math.min(...ys)
  return { x, y, width: Math.max(...xs)-x, height: Math.max(...ys)-y }
}

// Each committed transform records the resulting source-to-world map. A replay
// can start at any pixel checkpoint without resampling the checkpoint itself.
export function placeTransform(state: LayerState, entry: LayerTransformOperation['transforms'][number]) {
  const item = state.items[entry.layerId]
  if (item?.kind !== 'layer' || !item.placed) return entry
  const delta = toHomography(entry.matrix)
  const matrix = entry.resetPlacement ? delta : composeMatrix(delta, item.placed.matrix)
  return { ...entry, placed: { ...item.placed, matrix } }
}
