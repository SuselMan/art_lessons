import {hasPixelAllanon236Scope} from './brushPixelAllanon236.js'

export const PIXEL_MODULO_MODES = [
  'modulo', 'modulo_continuous', 'divisive_modulo', 'divisive_modulo_continuous',
  'modulo_shift', 'modulo_shift_continuous',
] as const

export type PixelModuloMode = typeof PIXEL_MODULO_MODES[number]

export function isPixelModuloMode(value: unknown): value is PixelModuloMode {
  return PIXEL_MODULO_MODES.some(mode => mode === value)
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

export function hasPixelModuloScope(d: unknown): boolean {
  if (!record(d) || d.version !== 268 || !record(d.behavior)) return false
  const rendering = d.behavior.rendering
  return record(rendering) && isPixelModuloMode(rendering.blendMode)
    && hasPixelAllanon236Scope({...d, version:236, behavior:{
      ...d.behavior, rendering:{...rendering, blendMode:'allanon'},
    }})
}
