import { expect, it } from 'vitest'
import { rasterizeSelectionMask, selectionBounds } from '../../../engine/src/raster/selectionMask'
import { combine, outlines, wand, offsetSelection, closeWandGaps } from './selectionBoolean'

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

it('clips expanded GL fills to both islands and excludes the hole and outside seeds', async () => {
  const { computeFill } = await import('../../../engine/src/raster/floodFill')
  const shape = combine(combine(box(0, 6), box(8, 10), 'add'), box(2, 4), 'subtract')!
  const selection = rasterizeSelectionMask(shape, rect, 10, 10)
  const fill = (seedY: number) => computeFill({
    pixels: new Uint8Array(400), width: 10, height: 10, background: [255, 255, 255],
  }, { selection, seedX: 0, seedY, gapClose: 0, expand: 2, tolerance: 0 })
  expect(fill(0).bounds).toBeNull()
  const { coverage } = fill(9)
  expect([coverage[90], coverage[72], coverage[27], coverage[9]]).toEqual([255, 0, 0, 255])
})

it('separates islands, seals gaps, and antialiases only the boundary', () => {
  const data = new Uint8ClampedArray(400)
  for (let y = 0; y < 10; y++) data[4 * (y * 10 + 5) + 3] = 255
  const image = { ...rect, data } as unknown as ImageData
  const mask = (options = {}) => rasterizeSelectionMask(wand(image, rect, 1, 1, 0, options)!, rect, 10, 10)
  expect(mask({ contiguous: false })[9]).toBe(255)
  expect(mask({ antiAlias: true })[0]).toBeLessThan(255)
  expect(mask({ antiAlias: true })[11]).toBe(255)
  data[4 * 55 + 3] = 0
  expect(mask()[9]).toBe(255)
  expect(mask({ gapClose: 1 })[9]).toBe(0)
})

it('intersects, inverts, grows and contracts outlines including holes', () => {
  const intersection = combine(box(1, 6), box(4, 8), 'intersect')!
  const count = (shape: typeof intersection) => rasterizeSelectionMask(shape, rect, 10, 10).filter(Boolean).length
  expect(count(intersection)).toBe(4)
  expect(combine(intersection, null, 'intersect')).toBeNull()
  expect(count(combine(box(0, 10), intersection, 'subtract')!)).toBe(96)
  expect(count(offsetSelection(box(1, 9), -2)!)).toBe(16)
  expect(count(offsetSelection(box(4, 6), 2)!)).toBeGreaterThan(20)
  expect(offsetSelection(box(4, 6), -2)).toBeNull()
})

it('replays a feathered selection with padded, symmetric falloff', () => {
  const shape = { ...box(2, 8), feather: 2 }
  expect(selectionBounds(shape)).toEqual({ minX: 0, minY: 0, maxX: 10, maxY: 10 })
  const mask = rasterizeSelectionMask(shape, rect, 10, 10)
  expect([...mask.slice(40, 45)]).toEqual([51, 102, 153, 204, 255])
  expect(rasterizeSelectionMask(JSON.parse(JSON.stringify(shape)), rect, 10, 10)).toEqual(mask)
})

it('matches bucket opening at larger radii and falls back for thin seeds', async () => {
  const { blockedRowSpans, openingOfSoft } = await import('../../../engine/src/raster/floodFill')
  const w = 67, h = 45
  const soft = Uint8Array.from({ length: w * h }, (_, i) =>
    (i % w === 32 && Math.abs(Math.floor(i / w) - 22) > 5) || (i % w === 7) ? 0 : 255)
  const blocked = blockedRowSpans(soft, w, h)
  for (const seed of [0, 15, 22 * w + 32, w * h - 1]) {
    for (const radius of [1, 3, 6, 10]) {
      let expected = soft
      for (let r = radius; r > 0; r--) {
        const candidate = openingOfSoft(soft, w, h, r, blocked)
        if (candidate[seed]) { expected = candidate; break }
      }
      const actual = closeWandGaps(soft.map(v => v / 255), w, h, radius, seed)
      expect(actual.map(v => v * 255)).toEqual(expected)
    }
  }
})
