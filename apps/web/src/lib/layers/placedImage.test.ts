import { describe, expect, it } from 'vitest'
import { MAX_IMAGE_BYTES, validImagePayload, validImageDimensions, validImageHeader, validPlacement, type LayerState } from '@grafetto/shared'
import { applyContentOp, isLockedAgainst } from './layers'
import { fitImage, imageBounds, placeTransform } from './placedImage'

const base = { id: 'source', timestamp: 0, userId: 'owner', layerId: 'test' }
const page: LayerState = { activeId: 'test', selectedIds: [], rootOrder: ['test'],
  items: { test: { kind: 'layer', id: 'test', name: 'Image', opacity: 1, visible: true } } }
const placement = fitImage(640, 320, 320, 320)
const state = applyContentOp(page, { ...base, type: 'image_import', image: 'data:', width: 640, height: 320, placement })

describe('placed images', () => {
  it('retains the original source through shrinking, perspective and reset', () => {
    const small = placeTransform(state, { layerId: 'test', matrix: [.1,0,0,.1,50,45] })
    expect(imageBounds(small.placed!)).toEqual({ x: 50, y: 53, width: 32, height: 16 })
    const shrunk = applyContentOp(state, { ...base, id: 'move', type: 'layer_transform', transforms: [small] })
    const restored = placeTransform(shrunk, { layerId: 'test', matrix: [10,0,0,10,-500,-450] })
    expect(restored.placed).toEqual({ sourceId: 'source', width: 640, height: 320, matrix: placement })
    const warped = placeTransform(shrunk, { layerId: 'test', matrix: [1,0,.001,0,1,0,0,0,1] })
    expect(warped.placed!.matrix[2]).toBeGreaterThan(0)
    expect(placeTransform(shrunk, { layerId: 'test', matrix: placement, resetPlacement: true }).placed).toEqual(restored.placed)
  })
  it('protects pixels until explicitly rasterized', () => {
    const draft = { type: 'layer_transform' as const, transforms: [{ layerId: 'test', matrix: placement }] }
    expect(isLockedAgainst(state, { type: 'layer_clear', layerId: 'test' })).toBe(true)
    expect(isLockedAgainst(state, draft)).toBe(false)
    const raster = applyContentOp(state, { ...base, type: 'layer_style', rasterize: true })
    expect(raster.items.test).not.toHaveProperty('placed')
    expect(state.items.test).toHaveProperty('placed')
  })
  it('counts padding at the 40 MiB boundary', () => {
    const raw = 'data:image/png;base64,' + 'A'.repeat(4 * Math.ceil(MAX_IMAGE_BYTES / 3) - 2)
    expect(validImagePayload(raw + '==')).toBe(true)
    expect(validImagePayload(raw + 'A=')).toBe(false)
  })
  it('bounds decoded pixels, projective poles and encoded dimensions', () => {
    expect(validImageDimensions(4096,4096)).toBe(true)
    expect(validImageDimensions(4097,4096)).toBe(false)
    expect(validImageDimensions(8193,1)).toBe(false)
    expect(validPlacement([1,0,-.01,0,1,0,0,0,1],640,320)).toBe(false)
    const header = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'
    expect(validImageHeader(header,1,1)).toBe(true)
    expect(validImageHeader(header,640,320)).toBe(false)
  })
})
