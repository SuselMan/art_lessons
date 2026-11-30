import { describe, it, expect } from 'vitest'
import {
  createBrushRandomStrokeId,
  createBrushSourceNonce,
  makeBrushGradient,
  hasSketchSpray194Scope,
  type BrushDescriptor,
  type BrushLibrary,
} from '@grafetto/shared'
import { installBrushLibrary } from '../../brushLibrary'
import { createTestEngine, makeLayerAdd, makeStroke, paperReady, dab } from '../../testing/engineTestUtils'
import { MockGL } from '../../testing/mockGL'
// The shared fixture holds the verbatim native194 Sketch/Spray roots with the
// independent190 masking component (packages/shared/src/brushSketchSpray194.testFixture.ts).
import {
  realSketch194,
  realSpray194,
} from '../../../../../../packages/shared/src/brushSketchSpray194.testFixture'

/** #872 regression: a changing independent secondary mask must recomposite the
 * region that the primary stroke already coloured, even when the update
 * carries no new primary dab.
 *
 * The old code only did `target.markContentPainted(secondaryDirty)`: the tile
 * kept the pixels of the previous composite, so a mask-only change never
 * reached the already painted region. The fix composites the dirty region
 * again from the frozen original, the accumulated coverage and the CURRENT
 * secondary mask (presentSecondaryDirty -> presentStrokeTile).
 *
 * MockGL records every digital brush draw in `brushDraws`
 * (see testing/mockGL.ts), so both halves of the contract are observable:
 *  - `kind:'stamp'`    — a primary coverage stamp (one per primary dab),
 *  - `kind:'composite'`— a composite of the accumulated coverage.
 *
 * The composite uniforms carry the composed region and the mask state:
 *  - `u_dabCenter`/`u_dabRadius`/`u_aspectRatio` — the region the composite
 *    covers, in tile-local pixels (the test sheet starts at the world origin,
 *    so tile-local == world here),
 *  - `u_secondaryEnabled` — 1 when the composite was performed WITH the
 *    secondary mask, 0 when it was performed without it.
 *
 * That last uniform is the discriminator of this file. Only the recomposite
 * of the already painted primary region is performed with the secondary mask
 * AND over the full coverage region of the primary dab; the thin band that
 * the mask itself draws is far smaller, and the child mask's own composite
 * into its private tile carries no secondary mask at all. */

const seeds = { version: 1 as const, sequentialSeed: 13, strokeSeed: 0xffffffff }
const source = {
  version: 1 as const,
  gradient: makeBrushGradient([.8, .2, .3, 1], [.2, .7, .9, .5]),
  background: [20, 60, 100, 255] as const,
}

type CompositeDraw = { cx: number; cy: number; radius: number; aspect: number; secondary: boolean }
const compositeDraws = (gl: MockGL): CompositeDraw[] =>
  gl.brushDraws
    .filter(draw => draw.kind === 'composite')
    .map(draw => {
      const center = draw.uniforms.get('u_dabCenter') as number[]
      return {
        cx: center[0],
        cy: center[1],
        radius: (draw.uniforms.get('u_dabRadius') as number) ?? 0,
        aspect: (draw.uniforms.get('u_aspectRatio') as number) ?? 1,
        secondary: ((draw.uniforms.get('u_secondaryEnabled') as number) ?? 0) > .5,
      }
    })

/** The world rect a composite draw covers, in tile-local pixels. */
const rectOf = (draw: CompositeDraw) => ({
  minX: draw.cx - draw.radius * draw.aspect,
  maxX: draw.cx + draw.radius * draw.aspect,
  minY: draw.cy - draw.radius,
  maxY: draw.cy + draw.radius,
})

/** True when the union of the draws covers the region. */
const unionCovers = (draws: readonly CompositeDraw[], region: { minX: number; minY: number; maxX: number; maxY: number }) => {
  if (!draws.length) return false
  const union = draws.map(rectOf).reduce((a, b) => ({
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  }))
  return union.minX <= region.minX && union.maxX >= region.maxX && union.minY <= region.minY && union.maxY >= region.maxY
}

/** True when at least one draw covers the point. */
const coversPoint = (draws: readonly CompositeDraw[], x: number, y: number) =>
  draws.some(draw => {
    const rect = rectOf(draw)
    return x >= rect.minX && x <= rect.maxX && y >= rect.minY && y <= rect.maxY
  })

/** The primary dab of this fixture is 24 px wide, so the composite of its
 * accumulated coverage covers a region ~26 px tall (radius 13). The thin band
 * the mask line itself draws is 3 px tall (radius 1.5). The threshold sits
 * between the two, so it accepts a coverage-sized recomposite and rejects the
 * mask band. */
const COVERAGE_REGION_RADIUS = 8

const install = (brushes: BrushDescriptor[]) => {
  const library: BrushLibrary = {
    schemaVersion: 1,
    brushes: brushes.map((descriptor, index) => ({ name: `fixture-${index}`, descriptor })),
    assets: [],
    skipped: [],
  }
  installBrushLibrary(library)
}

/** MockGL models the brush stamp/composite passes but not the fixed-function
 * `blendColor` state the mask child pass touches. The mock is shared test
 * infrastructure, so the missing entry point is filled in here instead of
 * changing it. */
const withBlendColor = (gl: MockGL) => {
  const missing = gl as unknown as { blendColor?: (...values: number[]) => void }
  if (!missing.blendColor) missing.blendColor = () => {}
  return gl
}

/** A 194 Sketch root whose independent mask child samples the centreline
 * denser than the primary. A movement smaller than the primary spacing then
 * produces a NEW mask dab but NO new primary dab — the mask-only update. */
const denseMaskSketch194 = (): BrushDescriptor => {
  const child = realSketch194.behavior!.dual!.brush
  return {
    ...realSketch194,
    // The preset token is parsed as `brush:(imported-[a-f0-9]+)@<version>`
    // (engine/src/presets/importedBrushes.ts). A fixture id outside that
    // alphabet silently resolves to the default brush, so the 194 root never
    // reaches the engine at all and the test would measure nothing.
    id: 'imported-1940000000000001',
    behavior: {
      ...realSketch194.behavior!,
      dual: {
        ...realSketch194.behavior!.dual!,
        brush: {
          ...child,
          behavior: {
            ...child.behavior!,
            spacing: { ...child.behavior!.spacing, coefficient: 0.01 },
          },
        },
      },
    },
  }
}

const strokePoints = (from: number, to: number, step: number, size: number) =>
  Array.from({ length: Math.max(1, Math.floor((to - from) / step) + 1) }, (_, index) => {
    const x = from + index * step
    return dab(x, 40, {
      size,
      sourceSize: size,
      sourceScale: 1,
      sourceAngle: 0,
      sourceTwist: 0,
      sourceTangentialPressure: .5,
      normalizedSpeed: .2,
      pressure: .8,
      sourceTime: index,
      t: index,
    })
  })

const strokeOperation = (
  brushId: string,
  strokeId: string,
  points: ReturnType<typeof strokePoints>,
  end: boolean,
) =>
  makeStroke('peer', 'ink', points, {
    tool: 'digitalBrush',
    preset: `brush:${brushId}@194`,
    strokeId: createBrushRandomStrokeId(createBrushSourceNonce(strokeId, source), seeds),
    brushRandom: seeds,
    brushSource: source,
    strokeEnd: end,
  })

/** The last dab of the primary stroke, in world pixels. */
const PRIMARY_LAST_DAB = { x: 90, y: 40, radius: 12 }

describe('#872 Sketch/Spray194 independent secondary mask', () => {
  it('fixture roots are valid 194 Wash roots with an independent dual mask', () => {
    for (const root of [realSketch194, realSpray194]) {
      expect(hasSketchSpray194Scope(root), root.id).toBe(true)
      expect(root.behavior?.dual?.sampling, root.id).toBe('independent')
      expect(root.behavior?.dual?.brush.version, root.id).toBe(190)
      expect(root.behavior?.rendering?.accumulation, root.id).toBe('alphaDarken')
    }
  })

  it('composites the primary coverage with its secondary mask', async () => {
    install([realSketch194])
    const { engine } = createTestEngine({}, { width: 128, height: 64 })
    try {
      await paperReady(engine)
      engine.appendOperation(makeLayerAdd('peer', 'ink'))
      const gl = withBlendColor(engine['gl'] as unknown as MockGL)
      engine.appendOperation(strokeOperation(realSketch194.id, 'mask194primary', strokePoints(20, 90, 2, 24), true), 'remote')
      const composites = compositeDraws(gl)
      expect(composites.length, 'the primary stroke composites its coverage').toBeGreaterThan(0)
      expect(composites.some(draw => draw.secondary), 'the 194 root composites with its secondary mask').toBe(true)
      expect(unionCovers(composites, { minX: 20, minY: 40, maxX: 90, maxY: 40 }), 'the painted region is composited').toBe(true)
    } finally {
      engine.destroy()
    }
  })

  it('recomposites the already coloured region when only the secondary mask changed', async () => {
    const brush = denseMaskSketch194()
    install([brush])
    const { engine } = createTestEngine({}, { width: 128, height: 64 })
    try {
      await paperReady(engine)
      engine.appendOperation(makeLayerAdd('peer', 'ink'))
      const gl = withBlendColor(engine['gl'] as unknown as MockGL)
      const strokeId = 'mask194maskonly'

      // 1. The accumulated primary stroke: dabs every 2 px up to x = 90.
      engine.appendOperation(strokeOperation(brush.id, strokeId, strokePoints(20, 90, 2, 24), false), 'remote')
      const compositesBefore = compositeDraws(gl).length
      expect(compositesBefore, 'the primary stroke produced a composite').toBeGreaterThan(0)
      gl.brushDraws.length = 0

      // 2. A mask-only update: the centreline moves 1px, which is below the
      //    primary spacing (no new primary dab) but above the denser mask
      //    spacing (the independent mask paints again).
      engine.appendOperation(strokeOperation(brush.id, strokeId, strokePoints(89, 90, 1, 24), true), 'remote')
      const update = compositeDraws(gl)
      const stampCount = gl.brushDraws.filter(draw => draw.kind === 'stamp').length

      // The mask painted again (the child stamps), so something is dirty.
      expect(stampCount, 'the independent mask painted during the mask-only update').toBeGreaterThan(0)

      // The recomposite of the already painted primary region: composed WITH
      // the current secondary mask and over the full coverage region of the
      // primary dab (radius ~13), not over the thin band of the mask line
      // (radius 1.5).
      const recomposites = update.filter(draw => draw.secondary && draw.radius >= COVERAGE_REGION_RADIUS)
      expect(
        recomposites.length,
        'the mask-only update recomposited the already painted primary region with the current mask',
      ).toBeGreaterThan(0)
      expect(
        coversPoint(recomposites, PRIMARY_LAST_DAB.x - 1, PRIMARY_LAST_DAB.y - PRIMARY_LAST_DAB.radius + 2),
        'the recomposite reaches the painted area above the thin mask band',
      ).toBe(true)
      expect(
        coversPoint(recomposites, PRIMARY_LAST_DAB.x - 1, PRIMARY_LAST_DAB.y + PRIMARY_LAST_DAB.radius - 2),
        'the recomposite reaches the painted area below the thin mask band',
      ).toBe(true)
    } finally {
      engine.destroy()
    }
  })

  it('control without a dual mask has no secondary mask to recomposite', async () => {
    // The same 194 Sketch root without the independent dual child: there is no
    // secondary mask, so no mask-only update can dirty anything.
    const control: BrushDescriptor = {
      ...realSketch194,
      id: 'imported-1940000000000002',
      behavior: { ...realSketch194.behavior!, dual: undefined },
    }
    install([control])
    const { engine } = createTestEngine({}, { width: 128, height: 64 })
    try {
      await paperReady(engine)
      engine.appendOperation(makeLayerAdd('peer', 'ink'))
      const gl = withBlendColor(engine['gl'] as unknown as MockGL)
      engine.appendOperation(strokeOperation(control.id, 'mask194control', strokePoints(20, 90, 2, 24), true), 'remote')
      const composites = compositeDraws(gl)
      expect(composites.length).toBeGreaterThan(0)
      expect(composites.some(draw => draw.secondary), 'no secondary mask without a dual child').toBe(false)
    } finally {
      engine.destroy()
    }
  })

  it('control without a dual mask recomposites nothing on a mask-only update', async () => {
    // The same mask-only update against the root WITHOUT the dual child: the
    // engine has no secondary mask to apply, so it never performs a composite
    // with the secondary coverage over the already painted region. This is
    // the negative control of the regression above: the signal it asserts on
    // can only come from the independent mask.
    const control: BrushDescriptor = {
      ...realSketch194,
      id: 'imported-1940000000000002',
      behavior: { ...realSketch194.behavior!, dual: undefined },
    }
    install([control])
    const { engine } = createTestEngine({}, { width: 128, height: 64 })
    try {
      await paperReady(engine)
      engine.appendOperation(makeLayerAdd('peer', 'ink'))
      const gl = withBlendColor(engine['gl'] as unknown as MockGL)
      engine.appendOperation(strokeOperation(control.id, 'mask194controlrun', strokePoints(20, 90, 2, 24), false), 'remote')
      gl.brushDraws.length = 0
      engine.appendOperation(strokeOperation(control.id, 'mask194controlrun', strokePoints(89, 90, 1, 24), true), 'remote')
      const update = compositeDraws(gl)
      expect(
        update.filter(draw => draw.secondary && draw.radius >= COVERAGE_REGION_RADIUS).length,
        'without a dual child there is no secondary mask to recomposite with',
      ).toBe(0)
    } finally {
      engine.destroy()
    }
  })
})
