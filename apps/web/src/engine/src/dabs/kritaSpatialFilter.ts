import type {BrushFilter, KritaSpatialFilter} from '@grafetto/shared'
import type {WorldRect} from '../buffers/tileMath'
import {reduceWaveletNoise} from './kritaWaveletNoiseReducer'
import {transferColors} from './kritaColorTransfer'
import {propagateColors} from './kritaPropagateColors'
import {applyRaindrops} from './kritaRaindrops'
import {indexColors} from './kritaIndexColors'
import {autoContrast} from './kritaAutoContrast'
import {noiseReducer} from './kritaGaussianNoiseReducer'
import {coordinateGenerators} from './kritaFilterNoise'

export function isKritaSpatialFilter(filter: BrushFilter | undefined): filter is Extract<BrushFilter, KritaSpatialFilter> {
  return filter?.kind === 'pixelize' || filter?.kind === 'oilPaint' || filter?.kind === 'randomPick' || filter?.kind === 'smallTiles' || filter?.kind === 'wave' || filter?.kind === 'variableEmboss' || filter?.kind === 'roundCorners' || filter?.kind === 'gaussianNoiseReducer' || filter?.kind === 'autoContrast' || filter?.kind === 'raindrops' || filter?.kind === 'propagateColors' || filter?.kind === 'colorTransfer' || filter?.kind === 'waveletNoiseReducer' || filter?.kind === 'indexColors'
}

export function planKritaSpatialFilter(f: KritaSpatialFilter, area: WorldRect, sheet?: {width:number;height:number}|null) {
  const bounds = {minX: Math.floor(area.minX), minY: Math.floor(area.minY), maxX: Math.ceil(area.maxX), maxY: Math.ceil(area.maxY)}
  const halo = f.kind === 'propagateColors' && f.bounded ? Math.ceil(f.amount)
    : f.kind === 'gaussianNoiseReducer' ? f.windowsize + 1
    : f.kind === 'oilPaint' ? 2 * f.brushSize : f.kind === 'randomPick' ? Math.ceil(f.windowsize) : 0
  const dx = f.kind === 'pixelize' ? 2 * f.pixelWidth : f.kind === 'wave' ? f.horizontal.amplitude + 1 : halo
  const dy = f.kind === 'pixelize' ? 2 * f.pixelHeight : f.kind === 'wave' ? f.vertical.amplitude + 1 : halo
  const needed = {minX: bounds.minX - dx, minY: bounds.minY - dy, maxX: bounds.maxX + dx, maxY: bounds.maxY + dy}
  const patchSize = Math.max(needed.maxX - needed.minX, needed.maxY - needed.minY)
  const side = f.kind === 'waveletNoiseReducer' ? 2**Math.ceil(Math.log2(Math.max(2,patchSize))) : patchSize
  if (!Object.values(needed).every(Number.isSafeInteger) || !Number.isSafeInteger(side) || side < 1) throw Error('Invalid spatial filter patch')
  return {bounds, needed, side, sheet, cpuPlanes: f.kind === 'waveletNoiseReducer' ? 4 as const : f.kind === 'smallTiles' || f.kind === 'variableEmboss' || f.kind === 'raindrops' || f.kind === 'propagateColors' ? 3 as const : 2 as const}
}

function waveShift(coordinate: number, axis: Extract<KritaSpatialFilter, {kind: 'wave'}>['horizontal']) {
  const phase = coordinate + axis.shift
  const wavelength = axis.wavelength || 1
  if (axis.shape === 0) return axis.amplitude * Math.cos(phase / wavelength)
  const sign = Math.trunc(phase / wavelength) % 2 === 0 ? 1 : -1
  return axis.amplitude * sign * (0.5 - (phase % wavelength) / wavelength)
}

function embossSample(coordinate: number, origin: number, length: number) {
  // Krita adds the top-left to the iterator's absolute coordinate.
  return origin + Math.min(coordinate + 1, length - 1)
}

export function embossSampleOrigin(bounds: WorldRect) {
  return {
    x: embossSample(bounds.minX, bounds.minX, bounds.maxX - bounds.minX),
    y: embossSample(bounds.minY, bounds.minY, bounds.maxY - bounds.minY),
  }
}

/** A complete dab in premultiplied RGBA8, with the bottom row first as in WebGL readPixels. */
export function filterKritaPatch(f: Exclude<KritaSpatialFilter,{kind:"smallTiles"}>, source: Uint8Array, plan: {bounds: WorldRect; needed: WorldRect; side: number; sheet?: {width:number;height:number}|null}, seeds?: readonly number[], embossOld?: Uint8Array) {
  const {bounds, needed, side} = plan
  const width = bounds.maxX - bounds.minX, height = bounds.maxY - bounds.minY
  const offset = (x: number, y: number) => 4 * ((side - 1 - (y - needed.minY)) * side + x - needed.minX)
  const out = source.slice()
  if (f.kind === 'indexColors') {
    indexColors(f, source, out, width, height, side)
    return out
  }
  if (f.kind === 'waveletNoiseReducer') {
    reduceWaveletNoise(f.threshold, source, out, width, height, side, bounds.minY)
    return out
  }
  if (f.kind === 'colorTransfer') {
    transferColors(f, source, out, width, height, side)
    return out
  }
  if (f.kind === 'propagateColors') {
    propagateColors(f, out, width, height, side, offset(bounds.minX, bounds.minY))
    return out
  }
  if (f.kind === 'raindrops') {
    applyRaindrops(f, source, out, width, height, side)
    return out
  }
  if (f.kind === 'autoContrast') {
    autoContrast(source, out, width, height, side)
    return out
  }
  const reduceNoise = f.kind === 'gaussianNoiseReducer'
    ? noiseReducer(f.windowsize, f.threshold, side, source, out) : undefined
  if (f.kind === 'randomPick' && seeds?.length !== 3) throw Error('Missing Random Pick request seeds')
  const random = f.kind === 'randomPick' ? coordinateGenerators(seeds!, bounds.minX, bounds.minY, width, height) : []
  const bins = new Uint8Array(256), sums = new Float64Array(256 * 3)
  const blocks = new Map<number, number[]>()
  if (f.kind === 'pixelize' && f.pixelWidth === 1 && f.pixelHeight === 1) return out
  const embossOrigin = f.kind === 'variableEmboss' ? embossSampleOrigin(bounds) : undefined
  const sheet = plan.sheet
  const cornerRadius = f.kind === 'roundCorners' && sheet
    ? Math.min(f.radius, Math.floor(Math.min(sheet.width, sheet.height)/2)) : 0
  if (f.kind === 'roundCorners' && !cornerRadius) return out
  const columns = f.kind === 'pixelize' ? Math.ceil(width / f.pixelWidth) + 1 : 0
  for (let y = bounds.minY; y < bounds.maxY; y++) {
    // No later pixel will sample a completed row of blocks.
    if (f.kind === 'pixelize' && y % f.pixelHeight === 0) blocks.clear()
    for (let x = bounds.minX; x < bounds.maxX; x++) {
      const dst = offset(x, y)
      if (reduceNoise) {
        reduceNoise(dst)
      } else if (f.kind === 'randomPick') {
        const col = x - bounds.minX, row = y - bounds.minY
        if (random[0](col, row) <= (100 - f.level) / 100) continue
        const src = offset(Math.trunc(x + f.windowsize * (random[1](col, row) - .5)), Math.trunc(y + f.windowsize * (random[2](col, row) - .5)))
        const weight = Math.trunc(255 * f.opacity / 100)
        for (let c = 0; c < 4; c++) out[dst+c] = Math.round((source[src+c] * weight + source[dst+c] * (255-weight)) / 255)
      } else if (f.kind === 'roundCorners' && sheet) {
        if (x < 0 || y < 0 || x >= sheet.width || y >= sheet.height) continue
        const dx = Math.min(x, sheet.width - 1 - x), dy = Math.min(y, sheet.height - 1 - y)
        if (dx >= cornerRadius || dy >= cornerRadius) continue
        const cx = cornerRadius - 1 - dx, cy = cornerRadius - 1 - dy
        if (cx*cx + cy*cy >= cornerRadius*cornerRadius) out.fill(0, dst, dst+4)
      } else if (f.kind === 'variableEmboss' && embossOrigin && embossOld) {
        const sx = embossSample(x, bounds.minX, width), sy = embossSample(y, bounds.minY, height)
        const inside = sx >= bounds.minX && sx < bounds.maxX && sy >= bounds.minY && sy < bounds.maxY
        const src = inside ? offset(sx, sy) : 4*((side-1-sy+embossOrigin.y)*side+sx-embossOrigin.x)
        const comparison = inside ? source : embossOld
        const alpha = source[dst+3], sampleAlpha = comparison[src+3]
        const depth = Math.floor(f.depth/10)
        let gray = 0
        for (let c = 0; c < 3; c++) {
          const color = alpha ? Math.round(source[dst+c]*255/alpha) : 0
          const sample = sampleAlpha ? Math.round(comparison[src+c]*255/sampleAlpha) : 0
          gray += Math.abs((color-sample)*depth + 127)
        }
        const value = Math.round(Math.min(255,Math.floor(gray/3))*alpha/255)
        out[dst] = out[dst+1] = out[dst+2] = value
      } else if (f.kind === 'wave') {
        const sampleX = x + waveShift(y, f.horizontal), sampleY = y + waveShift(x, f.vertical)
        const left = Math.floor(sampleX), top = Math.floor(sampleY)
        const u = sampleX - left, v = sampleY - top
        const w00 = Math.round((1-u)*(1-v)*255), w10 = Math.round(u*(1-v)*255)
        const w01 = Math.round((1-u)*v*255), w11 = Math.round(u*v*255)
        const upper = offset(left, top), lower = offset(left, top+1)
        const total = w00 + w10 + w01 + w11
        for (let c = 0; c < 4; c++) {
          const sum = w00*source[upper+c] + w10*source[upper+4+c] +
            w01*source[lower+c] + w11*source[lower+4+c]
          out[dst+c] = Math.round(sum / total)
        }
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

      }
    }
  }
  return out
}
