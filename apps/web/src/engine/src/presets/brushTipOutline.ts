import type { BrushTip } from '@grafetto/shared'

import { digitalBrushFromPreset } from './digitalBrushPresets'
import { isBrushAssetReady } from './importedBrushes'
import { tipMaskPixels } from './tipMasks'

export const TIP_OUTLINE_GRID = 48

const outlines = new WeakMap<BrushTip, string>()
const rectangle = `M0 0H${TIP_OUTLINE_GRID}V${TIP_OUTLINE_GRID}H0Z`

/** Contour in the renderer's unrotated stamp quad, expressed in grid units. */
export function brushTipOutline(preset: string): string {
  const { tip } = digitalBrushFromPreset(preset)
  const cached = outlines.get(tip)
  if (cached !== undefined) return cached

  const profile = tip.profile
  if (profile?.kind === 'curveRectangle' || profile?.kind === 'curveRectangleSoftness' ||
      (profile && 'shape' in profile && profile.shape === 'rectangle')) return rectangle

  // Image pipes have no active dab during hover. Show their first frame.
  const mask = tip.animation?.frames[0] ?? tip.mask
  if (tip.kind !== 'bitmap' || !mask || (mask.startsWith('asset:') && !isBrushAssetReady(mask))) return ''

  const pixels = tipMaskPixels(mask)
  const side = Math.sqrt(pixels.length)
  const source = tip.imageSampling?.sourceRect
  const packed = tip.packedImage
  const bounds = tip.animation?.geometry?.frames[0]?.maskBounds ?? tip.maskBounds
  const width = source?.width ?? packed?.width ?? side
  const height = source?.height ?? packed?.height ?? side
  const stride = packed && !source ? width : side
  const longest = Math.max(width, height)
  const crop = source || packed
    ? { x: (width - longest) / 2, y: (height - longest) / 2, width: longest, height: longest }
    : bounds
      ? { x: bounds.x * side, y: bounds.y * side, width: bounds.width * side, height: bounds.height * side }
      : { x: 0, y: 0, width, height }

  // Pool coverage in a bounded grid so fine bristles survive downsampling.
  const grid = new Uint8Array(TIP_OUTLINE_GRID ** 2)
  let peak = 0
  for (let row = 0; row < TIP_OUTLINE_GRID; row++) {
    const top = Math.max(0, Math.floor(crop.y + row * crop.height / TIP_OUTLINE_GRID))
    const bottom = Math.min(height, Math.ceil(crop.y + (row + 1) * crop.height / TIP_OUTLINE_GRID))
    for (let col = 0; col < TIP_OUTLINE_GRID; col++) {
      const left = Math.max(0, Math.floor(crop.x + col * crop.width / TIP_OUTLINE_GRID))
      const right = Math.min(width, Math.ceil(crop.x + (col + 1) * crop.width / TIP_OUTLINE_GRID))
      let coverage = 0
      for (let y = top; y < bottom; y++) {
        const offset = (y + (source?.y ?? 0)) * stride + (source?.x ?? 0)
        for (let x = left; x < right; x++) coverage = Math.max(coverage, pixels[offset + x])
      }
      grid[row * TIP_OUTLINE_GRID + col] = coverage
      peak = Math.max(peak, coverage)
    }
  }

  // A low relative threshold follows soft tips without drawing their invisible tail.
  const threshold = Math.max(1, Math.round(peak * 0.15))
  const filled = (x: number, y: number) => x >= 0 && x < TIP_OUTLINE_GRID && y >= 0 && y < TIP_OUTLINE_GRID &&
    grid[y * TIP_OUTLINE_GRID + x] >= threshold
  const segments: string[] = []
  for (let y = 0; y < TIP_OUTLINE_GRID; y++) {
    for (let x = 0; x < TIP_OUTLINE_GRID; x++) {
      if (!filled(x, y)) continue
      if (!filled(x, y - 1)) segments.push(`M${x} ${y}h1`)
      if (!filled(x, y + 1)) segments.push(`M${x} ${y + 1}h1`)
      if (!filled(x - 1, y)) segments.push(`M${x} ${y}v1`)
      if (!filled(x + 1, y)) segments.push(`M${x + 1} ${y}v1`)
    }
  }
  const outline = segments.join('')
  outlines.set(tip, outline)
  return outline
}
