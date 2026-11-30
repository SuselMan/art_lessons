import type {BrushFilter, KritaSpatialFilter} from '@grafetto/shared'
import type {WorldRect} from '../buffers/tileMath'
import {coordinateGenerators} from './kritaFilterNoise'

export function isKritaSpatialFilter(filter: BrushFilter | undefined): filter is Extract<BrushFilter, KritaSpatialFilter> {
  return filter?.kind === 'pixelize' || filter?.kind === 'oilPaint' || filter?.kind === 'randomPick' || filter?.kind === 'smallTiles'
}

export function planKritaSpatialFilter(f: KritaSpatialFilter, area: WorldRect) {
  const bounds = {minX: Math.floor(area.minX), minY: Math.floor(area.minY), maxX: Math.ceil(area.maxX), maxY: Math.ceil(area.maxY)}
  const halo = f.kind === 'oilPaint' ? 2 * f.brushSize : f.kind === 'randomPick' ? Math.ceil(f.windowsize) : 0
  const dx = f.kind === 'pixelize' ? 2 * f.pixelWidth : halo
  const dy = f.kind === 'pixelize' ? 2 * f.pixelHeight : halo
  const needed = {minX: bounds.minX - dx, minY: bounds.minY - dy, maxX: bounds.maxX + dx, maxY: bounds.maxY + dy}
  const side = Math.max(needed.maxX - needed.minX, needed.maxY - needed.minY)
  if (!Object.values(needed).every(Number.isSafeInteger) || !Number.isSafeInteger(side) || side < 1) throw Error('Invalid spatial filter patch')
  return {bounds, needed, side, cpuPlanes: 2 as const}
}

/** A complete dab in premultiplied RGBA8, with the bottom row first as in WebGL readPixels. */
export function filterKritaPatch(f: KritaSpatialFilter, source: Uint8Array, plan: {bounds: WorldRect; needed: WorldRect; side: number}, seeds?: readonly number[]) {
  const {bounds, needed, side} = plan
  const width = bounds.maxX - bounds.minX, height = bounds.maxY - bounds.minY
  const offset = (x: number, y: number) => 4 * ((side - 1 - (y - needed.minY)) * side + x - needed.minX)
  const out = source.slice()
  if (f.kind === 'randomPick' && seeds?.length !== 3) throw Error('Missing Random Pick request seeds')
  const random = f.kind === 'randomPick' ? coordinateGenerators(seeds!, bounds.minX, bounds.minY, width, height) : []
  const bins = new Uint8Array(256), sums = new Float64Array(256 * 3)
  const blocks = new Map<number, number[]>()
  if (f.kind === 'pixelize' && f.pixelWidth === 1 && f.pixelHeight === 1) return out
  const columns = f.kind === 'pixelize' ? Math.ceil(width / f.pixelWidth) + 1 : 0
  for (let y = bounds.minY; y < bounds.maxY; y++) {
    // No later pixel will sample a completed row of blocks.
    if (f.kind === 'pixelize' && y % f.pixelHeight === 0) blocks.clear()
    for (let x = bounds.minX; x < bounds.maxX; x++) {
      const dst = offset(x, y)
      if (f.kind === 'randomPick') {
        const col = x - bounds.minX, row = y - bounds.minY
        if (random[0](col, row) <= (100 - f.level) / 100) continue
        const src = offset(Math.trunc(x + f.windowsize * (random[1](col, row) - .5)), Math.trunc(y + f.windowsize * (random[2](col, row) - .5)))
        const weight = Math.trunc(255 * f.opacity / 100)
        for (let c = 0; c < 4; c++) out[dst+c] = Math.round((source[src+c] * weight + source[dst+c] * (255-weight)) / 255)
      } else if (f.kind === 'pixelize') {
        const bx = Math.floor(x / f.pixelWidth), by = Math.floor(y / f.pixelHeight), key = by * columns + bx
        let color = blocks.get(key)
        if (!color) {
          color = [0, 0, 0, 0]
          for (let j = 0; j < f.pixelHeight; j++) for (let i = 0; i < f.pixelWidth; i++) {
            const src = offset(bx * f.pixelWidth + i, by * f.pixelHeight + j)
            for (let c = 0; c < 4; c++) color[c] += source[src+c]
          }
          color = color.map(v => Math.round(v / (f.pixelWidth * f.pixelHeight)))
          blocks.set(key, color)
        }
        out.set(color, dst)
      } else if (f.kind === 'oilPaint') {
        const alpha = source[dst+3]
        if (!alpha) continue
        bins.fill(0); sums.fill(0)
        for (let j = -f.brushSize; j <= f.brushSize; j++) for (let i = -f.brushSize; i <= f.brushSize; i++) {
          const src = offset(x+i, y+j), a = source[src+3]
          if (!a) continue
          const straight = 255 / a
          const red = Math.round(source[src]*straight), green = Math.round(source[src+1]*straight), blue = Math.round(source[src+2]*straight)
          const intensity = Math.floor((30*red + 59*green + 11*blue + 50)/100)
          const bin = Math.min(f.smooth, Math.floor(intensity*f.smooth/255))
          bins[bin]++
          for (let c = 0; c < 3; c++) sums[bin*3+c] += source[src+c]*straight
        }
        let best = 0
        for (let i = 1; i <= f.smooth; i++) if (bins[i] > bins[best]) best = i
        for (let c = 0; c < 3; c++) out[dst+c] = Math.round(sums[best*3+c] * alpha / (255*bins[best]))
      } else {
        const w = Math.floor(width / f.numberOfTiles), h = Math.floor(height / f.numberOfTiles)
        if (!w || !h || x < 0 || y < 0 || x >= w*f.numberOfTiles || y >= h*f.numberOfTiles) out.fill(0,dst,dst+4)
        else {
          const src = offset(bounds.minX+Math.floor((x%w)*width/w), bounds.minY+Math.floor((y%h)*height/h))
          out.set(source.subarray(src,src+4),dst)
        }
      }
    }
  }
  return out
}
