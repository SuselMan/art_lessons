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

it('retains the exact alpha plane while moving colours across a soft edge', () => {
  const src = new Uint8Array([0,0,0,0, 40,0,0,80, 0,120,0,160, 0,0,0,0])
  for (const filter of [
    { kind: 'liquify', radius: 12, x: 2, y: 0, dx: 1, dy: 0 },
    { kind: 'gaussian_blur', radius: 1 },
    { kind: 'motion_blur', distance: 4, angle: 0 },
  ] as const) {
    const out = applyLayerFilter(src, 4, 1, { ...filter, alphaLocked: true }, { originX: 0, originY: 0, rowsUp: false })
    expect(out.filter((_, i) => i % 4 === 3)).toEqual(new Uint8Array([0,80,160,0]))
    expect(out[8],filter.kind).toBeGreaterThan(0)
    expect(out.slice(12)).toEqual(new Uint8Array(4))
  }
})

it('carries a grid intersection around a corner and leaves distant pixels intact', () => {
  for (const rowsUp of [true, false]) {
    const src = new Uint8Array(64 * 64 * 4)
    const at = (x: number, y: number) => 4 * (x + (rowsUp ? 63 - y : y) * 64)
    for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) {
      if (!(x % 8) || !(y % 8)) src.set([0, 100, 0, 255], at(x, y))
    }
    src.set([255, 0, 0, 255], at(16, 16))
    const result = applyLayerFilter(src, 64, 64, {
      kind: 'liquify', radius: 12, x: 16, y: 16, dx: 16, dy: 16,
      path: [32, 16, 32, 32], strength: 100,
    }, { originX: 0, originY: 0, rowsUp })
    expect(result[at(32, 32)]).toBe(255)
    expect(result[at(16, 16)]).toBe(0)
    expect(result.slice(at(48, 16), at(48, 16) + 4)).toEqual(src.slice(at(48, 16), at(48, 16) + 4))
  }
})

it('keeps the tip of a long, densely sampled stroke after the interpolation budget fills', () => {
  const src = new Uint8Array(256 * 4)
  src[3] = 255
  const result = applyLayerFilter(src, 256, 1, {
    kind: 'liquify', radius: 4, x: 0, y: 0, dx: 128, dy: 0,
    path: Array.from({ length: 64 }, (_, i) => [(i + 1) * 3, 0]).flat(), strength: 100,
  }, { originX: 0, originY: 0, rowsUp: false })
  expect(result[192 * 4 + 3]).toBe(255)
})
