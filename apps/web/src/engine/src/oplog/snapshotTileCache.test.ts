import { expect, it, vi } from 'vitest'
import type { AccumulationBuffer } from '../buffers/AccumulationBuffer'
import { SnapshotTileCache } from './snapshotTileCache'

it('invalidates readback on pixels, position, clipping or either material plane', () => {
  const cache = new SnapshotTileCache()
  const buffer = {
    width: 2, height: 2, contentRevision: 1,
    colorSmudge: {color:{contentRevision:1},height:{contentRevision:1}},
    readPixels: vi.fn(() => new Uint8Array(16)),
    readPixelsRegion: vi.fn(() => new Uint8Array(8)),
    readColorSmudgePixels: vi.fn(),
  }
  const read = (x=0,h=2) => cache.read(buffer as unknown as AccumulationBuffer, x, 0, 2, h)
  const first = read()
  expect(read()).toBe(first)
  buffer.contentRevision++
  read()
  buffer.colorSmudge.color.contentRevision++
  read()
  buffer.colorSmudge.height.contentRevision++
  read()
  read(-2)
  read(-2,1)
  expect(buffer.readPixels).toHaveBeenCalledTimes(5)
  expect(buffer.readPixelsRegion).toHaveBeenCalledTimes(1)
})
