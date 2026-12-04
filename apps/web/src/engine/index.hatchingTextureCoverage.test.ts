import type { MockGL } from './testing/mockGL'
import { expect, it, vi } from 'vitest'
import { isHatchingDescriptor, type BrushDescriptor } from '@grafetto/shared'
import { installBrushLibrary, installBrushPixels } from './brushLibrary'
import { createTestEngine, dab, makeLayerAdd, makeStroke, paperReady } from './testing/engineTestUtils'

/**
 * #872 — the Hatching texture candidate on the GPU path.
 *
 * The Krita importer keeps the generic texture for a Hatching brush and the
 * engine clips the hatch coverage with it (packages/shared/src/brushHatching.ts,
 * apps/web/src/engine/src/raster/brushHatchingShader.ts). These checks pin the
 * uniforms the dab painter actually pushes to the GPU, so a regression that
 * drops the texture, its strength or its canvas phase fails here instead of
 * being discovered by eye in the browser.
 */

/** The importer-shaped descriptor: a hatching stamp brush that carries the
 *  native Multiply texture operation (krita_hatching.py keeps both). */
function hatchingDescriptor(id: string, asset: string, strength: number, withTexture = true): BrushDescriptor {
  return {
    id,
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
    ...(withTexture
      ? {
          texture: {
            id: asset,
            periodPx: 8,
            strength,
            application: { mode: 'multiply', soft: false },
            patternSize: { width: 8, height: 8 },
          },
        }
      : {}),
    hatching: {
      version: 1,
      angle: 45,
      separation: 8,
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
  } as unknown as BrushDescriptor
}

const ASSET = `asset:${'7'.repeat(64)}`

async function paint(descriptor: BrushDescriptor, strength: number) {
  installBrushPixels(ASSET, new Uint8Array(64).map((_, i) => (((i % 8) + Math.floor(i / 8)) % 8 < 4 ? 235 : 45)))
  installBrushLibrary({
    schemaVersion: 1,
    brushes: [{ name: 'Hatching texture probe', source: 'qa', warnings: [], descriptor }],
    assets: [{ id: ASSET, size: 8, file: `${'7'.repeat(64)}.bin` }],
    skipped: [],
  })
  const preset = `brush:${descriptor.id}@${descriptor.version}`
  const { engine } = createTestEngine({}, { width: 128, height: 128 })
  const gl = engine['gl']
  const uniform4f = vi.spyOn(gl, 'uniform4f')
  const uniform1f = vi.spyOn(gl, 'uniform1f')
  await paperReady(engine)
  engine.appendOperation(makeLayerAdd('peer', 'ink'))
  await engine.prepareBrush(preset)
  engine.appendOperation(
    makeStroke('peer', 'ink', [dab(24, 64), dab(48, 64), dab(72, 64)], { tool: 'digitalBrush', preset, strokeEnd: true }),
    'remote',
  )
  const named = (spy: typeof uniform4f, name: string) =>
    spy.mock.calls.filter(([loc]) => (loc as unknown as { name: string }).name === name).map((call) => call.slice(1))
  const result = {
    application: named(uniform4f, 'u_textureApplication'),
    mapping: named(uniform4f, 'u_textureMapping'),
    hatch: named(uniform4f, 'u_hatch0').concat(named(uniform4f, 'u_hatch1'), named(uniform4f, 'u_hatch2')),
    strength: named(uniform1f, 'u_texStrength') as unknown as number[][],
    errors: (gl as unknown as MockGL).getError(),
  }
  engine.destroy()
  return result
}

it('keeps a textured Hatching brush inside the hatching descriptor contract', async () => {
  const descriptor = hatchingDescriptor('imported-aaaaaaaaaaaaaa00000001', ASSET, 0.5)
  expect(isHatchingDescriptor(descriptor as unknown as Record<string, unknown>)).toBe(true)
  const control = hatchingDescriptor('imported-bbbbbbbbbbbbbbb00000002', ASSET, 0.5, false)
  expect(isHatchingDescriptor(control as unknown as Record<string, unknown>)).toBe(true)
})

it('pushes the texture into the GPU coverage as the native Multiply operation', async () => {
  const result = await paint(hatchingDescriptor('imported-cccccccccccccccc00000003', ASSET, 0.5), 0.5)
  // Multiply is application code 1, the tile is 8x8, soft is off.
  expect(result.application).toContainEqual([1, 0, 8, 8])
  // The phase is the canvas origin reduced modulo the tile period, never the dab.
  const mapping = result.mapping[result.mapping.length - 1] as number[]
  expect(mapping[0]).toBe(8)
  expect(mapping[1]).toBe(8)
  expect(Math.abs(mapping[2])).toBeLessThanOrEqual(8)
  expect(Math.abs(mapping[3])).toBeLessThanOrEqual(8)
  // The hatch planes are drawn by the same program, so the texture clips the hatch.
  expect(result.hatch.length).toBeGreaterThan(0)
  expect(result.errors).toBe(0)
})

it('carries the native strength to the GPU and leaves the control untextured', async () => {
  const textured = await paint(hatchingDescriptor('imported-ddddddddddddddd00000004', ASSET, 0.75), 0.75)
  expect(textured.strength.map((call) => call[0])).toContain(0.75)
  const control = await paint(hatchingDescriptor('imported-eeeeeeeeeeeeeeee00000005', ASSET, 0.75, false), 0)
  expect(control.application).toContainEqual([0, 0, 1, 1])
  expect(control.strength.map((call) => call[0])).toContain(0)
})
