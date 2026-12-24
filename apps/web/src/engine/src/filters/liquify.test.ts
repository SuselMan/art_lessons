import { it, expect } from 'vitest'
import { applyLayerFilter } from './layerFilters'
import { rectangleSelection } from '../raster/selectionMask'

it('pushes premultiplied paint locally without crossing the selection, with either row order', () => {
  for (const rowsUp of [true, false]) {
    const src = new Uint8Array(32 * 32 * 4)
    const at = (x: number, y: number) => 4 * (x + (rowsUp ? 31 - y : y) * 32)
    src.set([90, 0, 0, 120], at(10, 9))
    src.set([4, 5, 6, 8], at(14, 10))
    const result = applyLayerFilter(src, 32, 32, {
      kind: 'liquify', radius: 12, x: 113, y: 29, dx: 3, dy: 0,
      selection: rectangleSelection(108, 24, 114, 35),
    }, { originX: 100, originY: 20, rowsUp })
    expect(result.slice(at(13, 9), at(13, 9) + 4)).toEqual(new Uint8Array([90, 0, 0, 120]))
    expect(result.slice(at(14, 10), at(14, 10) + 4)).toEqual(new Uint8Array([4, 5, 6, 8]))
    for (let i = 0; i < result.length; i += 4) expect(result[i]).toBeLessThanOrEqual(result[i + 3])
  }
})
