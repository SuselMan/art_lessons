import { AccumulationBuffer } from './AccumulationBuffer'
import type { PaintTarget } from './ILayerBuffer'
import type { TiledLayerBuffer } from './TiledLayerBuffer'
import type { WorldRect } from './tileMath'

const BLOCK = 128
const SIDE = 2048 / BLOCK
const PAGE = SIDE * SIDE
const MAX_PAGES = 2 // 16 MiB per page, allocated on demand
type Block = { x: number; y: number; slot: number }
type Patch = { target: PaintTarget; blocks: Map<number, Block> }
type Entry = { id: string; tiles: Map<AccumulationBuffer, Patch> }

/** Disposable, single-layer suffix of the local stamp history. One spare slot
 * rotates through the atlas: save the current block there before restoring its
 * predecessor, then the old slot is free. Undo and Redo cost the same space. */
export class StrokeBlocks {
  private pages: AccumulationBuffer[] = []
  private layer?: TiledLayerBuffer
  private pending?: Entry
  private done: Entry[] = []
  private undone: Entry[] = []
  private free: number[] = []
  private revision = 0
  private disabled = false

  reset(): void {
    this.pending = this.layer = undefined
    this.done = []
    this.undone = []
    this.free = []
  }

  destroy(): void {
    this.reset()
    for (const page of this.pages) page.destroy()
    this.pages = []
    this.disabled = false
  }

  begin(layer: TiledLayerBuffer): void {
    if (this.disabled) return
    if (this.pending || layer !== this.layer || layer.historyRevision !== this.revision) this.reset()
    if (!this.layer) {
      const capacity = PAGE * this.pages.length
      this.free = Array.from({ length: capacity }, (_, i) => capacity - i - 1)
      this.layer = layer
    }
    for (const entry of this.undone) this.release(entry)
    this.undone = []
    this.pending = { id: '', tiles: new Map() }
    this.revision = layer.historyRevision
  }

  private release(entry: Entry): void {
    for (const patch of entry.tiles.values()) for (const block of patch.blocks.values()) this.free.push(block.slot)
  }

  recording(target: unknown): boolean {
    if (!this.pending || target !== this.layer) return false
    if (this.layer!.historyRevision !== this.revision) { this.reset(); return false }
    return true
  }

  capture(target: PaintTarget, bounds: WorldRect): void {
    const entry = this.pending
    if (!entry) return
    const { buffer, originX, originY } = target
    if (buffer.colorSmudge) { this.reset(); return }
    let patch = entry.tiles.get(buffer)
    if (!patch) {
      patch = { target, blocks: new Map() }
      entry.tiles.set(buffer, patch)
    }
    const left = Math.max(0, Math.floor((bounds.minX - originX - 1) / BLOCK) * BLOCK)
    const top = Math.max(0, Math.floor((bounds.minY - originY - 1) / BLOCK) * BLOCK)
    const right = Math.min(buffer.width, bounds.maxX - originX + 1)
    const bottom = Math.min(buffer.height, bounds.maxY - originY + 1)
    // Adjacent atlas slots in one row can be captured with one GPU copy.
    // Keep individual slots so swaps still need only one spare block.
    let run: Block | undefined
    let count = 0
    for (let y = top; y < bottom; y += BLOCK) for (let x = left; x < right; x += BLOCK) {
      const key = y * buffer.width + x
      if (patch.blocks.has(key)) continue
      if (this.free.length < 2 && this.pages.length < MAX_PAGES) {
        const gl = buffer.gl
        try {
          const page = new AccumulationBuffer(gl, BLOCK * SIDE, BLOCK * SIDE, 'nearest')
          this.pages.push(page)
          gl.bindFramebuffer(gl.FRAMEBUFFER, page.fbo)
          const complete = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
          gl.bindFramebuffer(gl.FRAMEBUFFER, null)
          if (!complete) throw Error('Incomplete stroke atlas')
          const end = PAGE * this.pages.length
          for (let i = end - 1; i >= end - PAGE; i--) this.free.push(i)
        } catch {
          this.destroy()
          this.disabled = true
          return
        }
      }
      if (this.free.length < 2 && this.done.length) this.release(this.done.shift()!)
      if (this.free.length < 2) { this.reset(); return }
      const block = { x, y, slot: this.free.pop()! }
      patch.blocks.set(key, block)
      if (run && run.y === y && run.x + count * BLOCK === x &&
          block.slot === run.slot + count && block.slot % SIDE !== 0) {
        count++
      } else {
        if (run) this.copy(buffer, run, false, count)
        run = block
        count = 1
      }
    }
    if (run) this.copy(buffer, run, false, count)
  }

  private copy(buffer: AccumulationBuffer, { x, y, slot }: Block, restore: boolean, count = 1): void {
    const page = this.pages[Math.floor(slot / PAGE)]
    const sx = slot % SIDE * BLOCK, sy = Math.floor((slot % PAGE) / SIDE) * BLOCK
    const w = Math.min(BLOCK * count, buffer.width - x), h = Math.min(BLOCK, buffer.height - y)
    const bottom = buffer.height - y - h
    if (restore) page.copyRegionInto(buffer, sx, sy, x, bottom, w, h)
    else buffer.copyRegionInto(page, x, bottom, sx, sy, w, h)
  }

  painted(): void {
    if (this.layer && this.pending) this.revision = this.layer.historyRevision
  }

  commit(id: string): void {
    if (!this.pending || !this.pending.tiles.size || !this.recording(this.layer)) { this.reset(); return }
    this.pending.id = id
    this.done.push(this.pending)
    this.pending = undefined
    if (this.done.length > 100) this.release(this.done.shift()!)
  }

  swap(layer: TiledLayerBuffer, id: string, redo: boolean): boolean {
    const from = redo ? this.undone : this.done
    const entry = from.at(-1)
    if (!entry || entry.id !== id || this.pending || layer !== this.layer ||
        layer.historyRevision !== this.revision || layer.evictedTileCount) return false
    // Validate the entire entry before touching even one pixel.
    for (const { target } of entry.tiles.values()) if (!layer.hasHistoryTile(target)) return false
    for (const { target, blocks } of entry.tiles.values()) {
      for (const block of blocks.values()) {
        const slot = this.free.pop()!
        this.copy(target.buffer, { ...block, slot }, false)
        this.copy(target.buffer, block, true)
        this.free.push(block.slot)
        block.slot = slot
      }
      layer.swapHistoryBounds(target)
    }
    this.revision = layer.historyRevision
    from.pop()
    ;(redo ? this.done : this.undone).push(entry)
    return true
  }
}
