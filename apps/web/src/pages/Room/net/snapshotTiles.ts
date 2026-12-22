import { decodeLayerTiles } from '../../../engine/snapshots'
import { snapshotBase64 } from './snapshotBase64'
import { compressSnapshot } from './snapshotCompression'

export async function encodeTileManifest(raw: Uint8Array, reusable?: ReadonlySet<string>) {
  const decoded = decodeLayerTiles(raw, 0)
  if (decoded.nextOffset !== raw.length) throw new Error('Trailing snapshot bytes')
  const material = new DataView(raw.buffer, raw.byteOffset).getUint32(0,true) === 0xffffffff
  const tiles = []
  let start = material ? 12 : 4
  for (const tile of decoded.tiles) {
    const end = tile.pixels.byteOffset - raw.byteOffset + tile.pixels.length * (tile.colorSmudge ? 3 : 1)
    const frame = raw.subarray(start, end)
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', frame as Uint8Array<ArrayBuffer>))
    const hash = Array.from(digest, n => n.toString(16).padStart(2,'0')).join('')
    const payload = reusable?.has(hash) ? undefined : await snapshotBase64(await compressSnapshot(frame, false))
    tiles.push({ hash, payload })
    start = end
  }
  return 't1:' + JSON.stringify({ material, tiles })
}

export function manifestHashes(encoded: string) {
  const manifest: {tiles: {hash: string}[]} = JSON.parse(encoded.slice(3))
  return new Set(manifest.tiles.map(tile => tile.hash))
}
