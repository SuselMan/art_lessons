/**
 * Synthetic Hatching texture brush for the GPU verification (#872).
 *
 * The descriptor is shaped exactly like the one the Krita importer emits for a
 * Hatching brush that carries a texture (scripts/brush-import/krita_hatching.py
 * keeps the generic texture and rewrites the paintop to paintbrush):
 *
 *   - `model: 'stamp'` with a `hatching` block (the hatch planes live in the
 *     stamp shader), `paperInteraction: 0`, no scatter/spray/bristle/mixer,
 *   - `behavior.rendering.accumulation: 'directOver'` — the only accumulation
 *     the hatching family admits (packages/shared/src/brushHatching.ts),
 *   - `texture.application.mode: 'multiply'` with `soft: false` — the native
 *     alpha operation Krita hands to the dab cache, which clips the hatch
 *     coverage instead of tinting the pigment,
 *   - `texture.periodPx` / `texture.patternSize` — the tile period, and
 *     `texture.strength` — the native strength value.
 *
 * The pixel tile itself is the checked-in fixture e2e/fixtures/
 * hatchingTexturePattern.json, so the GPU run and the unit run read the same
 * pattern.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export interface HatchingPattern {
  size: number
  periodPx: number
  pixels: Uint8Array
}

export interface HatchingDescriptorOptions {
  /** Brush id; the engine keys the preset by `brush:<id>@<version>`. */
  id: string
  /** Texture asset id (`asset:<hash>`), the id the pixels are installed under. */
  assetId: string
  /** Native texture strength, 0..1. */
  strength: number
  /** Hatching separation in world pixels; a multiple of the tile period keeps
   *  the hatch phase aligned with the texture phase. */
  separation?: number
  /** Drop the texture entirely — the untextured control of the comparison. */
  withoutTexture?: boolean
}

export const HATCHING_PATTERN_PATH = fileURLToPath(new URL('../fixtures/hatchingTexturePattern.json', import.meta.url))

let cached: HatchingPattern | null = null

export function hatchingPattern(): HatchingPattern {
  if (cached) return cached
  const raw = JSON.parse(readFileSync(HATCHING_PATTERN_PATH, 'utf8')) as { size: number; periodPx: number; pixels: number[] }
  if (raw.pixels.length !== raw.size * raw.size) throw Error('Hatching texture fixture is not square')
  cached = { size: raw.size, periodPx: raw.periodPx, pixels: new Uint8Array(raw.pixels) }
  return cached
}

/** The importer-shaped Hatching descriptor (#872). */
export function hatchingDescriptor(options: HatchingDescriptorOptions) {
  const pattern = hatchingPattern()
  const separation = options.separation ?? pattern.periodPx
  return {
    id: options.id,
    version: 47,
    model: 'stamp',
    category: 'paint',
    tip: { kind: 'round', hardness: 0.8, aspect: 1, rotation: 'fixed', angle: 0 },
    paperInteraction: 0,
    spacing: 0.1,
    flow: 0.5,
    flowPer: 'stamp',
    sizeByPressure: [[0, 0.2], [1, 1]],
    flowByPressure: [[0, 0.2], [1, 1]],
    opacityByPressure: [[0, 0.1], [1, 1]],
    pressureSmoothingPx: 0,
    opacity: 0.8,
    ...(options.withoutTexture
      ? {}
      : {
          texture: {
            id: options.assetId,
            periodPx: pattern.periodPx,
            strength: options.strength,
            application: { mode: 'multiply', soft: false },
            patternSize: { width: pattern.size, height: pattern.size },
          },
        }),
    hatching: {
      version: 1,
      angle: 45,
      separation,
      thickness: 1.5,
      origin: [0, 0],
      style: 'perpendicular',
      intervals: 2,
      antialias: true,
      subpixel: false,
    },
    behavior: {
      version: 2,
      rendering: { mode: 'buildUp', blendMode: 'normal', accumulation: 'directOver', wetEdges: 0, burntEdges: 0, burntEdgesMode: 'multiply' },
    },
  }
}

/** Stable 64 hex characters, the shape the engine expects for an asset id. */
export function assetId(seed: string): string {
  let hash = 0x811c9dc5
  for (const byte of new TextEncoder().encode(seed)) {
    hash ^= byte
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  const tail = (seed + '0'.repeat(16)).slice(0, 16)
  return `asset:${hash.toString(16).padStart(8, '0')}${tail}`
}
