import { expect, it } from 'vitest'
import { rasterizeSelectionMask } from '../../../engine/src/raster/selectionMask'
import { combine, outlines, wand } from './selectionBoolean'

const rect = { minX: 0, minY: 0, maxX: 10, maxY: 10, x: 0, y: 0, width: 10, height: 10 }
const box = (a: number, b: number) => ({ points: [a, a, b, a, b, b, a, b] })
it('keeps islands and holes through the operation mask format', () => {
  const both = combine(box(0, 6), box(8, 10), 'add')!
  const hole = combine(both, box(2, 4), 'subtract')!
  expect(outlines(hole.points)).toHaveLength(3)
  const mask = rasterizeSelectionMask(hole, rect, 10, 10)
  expect([mask[0], mask[22], mask[77], mask[99]]).toEqual([255, 0, 0, 255])
  expect(combine(hole, box(0, 10), 'subtract')).toBeNull()
  expect(combine(null, box(1, 2), 'subtract')).toBeNull()
  expect(combine(both, null, 'add')).toBe(both)
})
it('selects only contiguous matching colors, respecting alpha and tolerance', () => {
  const data = new Uint8ClampedArray(400)
  for (let y = 0; y < 10; y++) data[4 * (y * 10 + 5) + 3] = 255
  data[4] = 255
  data[11] = 20
  const image = { ...rect, data } as unknown as ImageData
  const mask = (t: number) => rasterizeSelectionMask(wand(image, rect, 0, 0, t)!, rect, 10, 10)
  expect([...mask(0).slice(0, 7)]).toEqual([255, 255, 0, 255, 255, 0, 0])
  expect(mask(.1)[2]).toBe(255)
  expect(wand(image, rect, -1, 0, 0)).toBeNull()
})
