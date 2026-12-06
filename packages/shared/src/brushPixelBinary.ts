import {hasPixelAllanon236Scope} from './brushPixelAllanon236.js'

export const PIXEL_BINARY_MODES = [
  'xor', 'or', 'and', 'nand', 'nor', 'xnor',
  'implication', 'not_implication', 'converse', 'not_converse',
] as const

export type PixelBinaryMode = typeof PIXEL_BINARY_MODES[number]

export function isPixelBinaryMode(value: unknown): value is PixelBinaryMode {
  return PIXEL_BINARY_MODES.some(mode => mode === value)
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function hasPixelBinaryScope(d: unknown): boolean {
  if (!record(d) || d.version !== 282 || !record(d.behavior)) return false
  const rendering = d.behavior.rendering
  return record(rendering) && isPixelBinaryMode(rendering.blendMode)
    && hasPixelAllanon236Scope({...d, version:236, behavior:{
      ...d.behavior, rendering:{...rendering, blendMode:'allanon'},
    }})
}
