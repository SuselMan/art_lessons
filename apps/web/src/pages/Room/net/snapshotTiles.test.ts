import { expect, it } from 'vitest'
import { encodeLayerTiles } from '../../../engine/src/oplog/snapshotCodec'
import { encodeTileManifest, manifestHashes } from './snapshotTiles'

it('includes the complete ordered manifest but transmits only changed frames', async () => {
  const tile = (originX: number) => ({originX, originY: -10, width: 1,height: 1,pixels: new Uint8Array([0,2,3,4])})
  const a = tile(-100), b = tile(100)
  const first = await encodeTileManifest(encodeLayerTiles([a,b]))
  b.pixels[0] = 77
  const second = await encodeTileManifest(encodeLayerTiles([a,b]),manifestHashes(first))
  const {tiles} = JSON.parse(second.slice(3))
  expect(tiles).toHaveLength(2)
  expect(tiles[0].payload).toBeUndefined()
  expect(tiles[1].payload).toBeTruthy()
  expect(manifestHashes(await encodeTileManifest(encodeLayerTiles([]))).size).toBe(0)
})
