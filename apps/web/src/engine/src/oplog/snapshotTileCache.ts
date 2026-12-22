import type { AccumulationBuffer } from '../buffers/AccumulationBuffer'
import type { SnapshotTile } from './snapshotCodec'

interface Entry {
  tile: SnapshotTile
  revision: number
  material: AccumulationBuffer['colorSmudge']
  colorRevision?: number
  heightRevision?: number
}

// No strong reference from the cache to a framebuffer or its material planes.
// Reuse is optional. GC may reclaim CPU pixels at any time.
export class SnapshotTileCache {
  private entries = new WeakMap<AccumulationBuffer, WeakRef<Entry>>()

  read(buffer: AccumulationBuffer, originX: number, originY: number, width: number, height: number) {
    const old = this.entries.get(buffer)?.deref()
    const material = buffer.colorSmudge
    if (old && old.tile.originX === originX && old.tile.originY === originY
      && old.tile.width === width && old.tile.height === height
      && old.revision === buffer.contentRevision && old.material === material
      && old.colorRevision === material?.color.contentRevision
      && old.heightRevision === material?.height.contentRevision) return old.tile
    const pixels = width === buffer.width && height === buffer.height
      ? buffer.readPixels()
      : buffer.readPixelsRegion(0, buffer.height - height, width, height)
    const planes = buffer.readColorSmudgePixels(width, height)
    const tile: SnapshotTile = { originX, originY, width, height, pixels, ...(planes ? { colorSmudge: planes } : {}) }
    if (typeof WeakRef !== 'undefined') this.entries.set(buffer, new WeakRef({
      tile, material, revision: buffer.contentRevision,
      colorRevision: material?.color.contentRevision, heightRevision: material?.height.contentRevision,
    }))
    return tile
  }
}
