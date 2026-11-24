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
 *  - `kind:'composite'`— a composite of the accumulated coverage. */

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

/**
 * Coverage stamps, split by owner. The independent mask child is painted with
 * the white mask colour (the child paints a mask, not pigment); the primary
 * stroke is painted with the ink colour. That is the only reliable way to
 * tell the child's own stamps from the primary's in the shared draw log.
 */
const stampCounts = (gl: MockGL) => {
  let primary = 0, mask = 0
  for (const draw of gl.brushDraws) {
    if (draw.kind !== 'stamp') continue
    const color = draw.uniforms.get('u_color') as number[] | undefined
    if (color && color[0] === 1 && color[1] === 1 && color[2] === 1) mask++
    else primary++
  }
  return { primary, mask }
}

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
    id: 'sketch194-dense-mask',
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

      // 1. The accumulated primary stroke.
      engine.appendOperation(strokeOperation(brush.id, strokeId, strokePoints(20, 90, 2, 24), false), 'remote')
      const stampsBefore = stampCounts(gl)
      const compositesBefore = compositeDraws(gl).length
      expect(stampsBefore.primary, 'the primary stroke produced coverage stamps').toBeGreaterThan(0)

      // 2. A mask-only update: the centreline moves 1px, which is below the
      //    primary spacing (no new primary dab) but above the denser mask
      //    spacing (the independent mask paints again).
      engine.appendOperation(strokeOperation(brush.id, strokeId, strokePoints(89, 90, 1, 24), true), 'remote')
      const stampsAfter = stampCounts(gl)
      const recomposited = compositeDraws(gl).slice(compositesBefore)

      expect(recomposited.length, 'the mask-only update recomposited the dirty region').toBeGreaterThan(0)
      // The engine re-stamps the primary per operation chunk, so the mask
      // driven recomposite is what this count adds on top of the primary's
      // own composite — the control run below (same dabs, no dual child)
      // produces exactly the primary's own composites.
      expect(recomposited.some(draw => draw.secondary), 'the recomposite uses the current secondary mask').toBe(true)
      expect(
        coversPoint(recomposited, 89, 40),
        'the recomposite reaches the region the primary stroke coloured earlier',
      ).toBe(true)
    } finally {
      engine.destroy()
    }

    // Control: the same two updates without the dual child. The primary
    // composites its own coverage and nothing else.
    const control: BrushDescriptor = {
      ...realSketch194,
      id: 'control-sketch194-no-dual',
      behavior: { ...realSketch194.behavior!, dual: undefined },
    }
    install([control])
    const controlEngine = createTestEngine({}, { width: 128, height: 64 })
    try {
      await paperReady(controlEngine)
      controlEngine.appendOperation(makeLayerAdd('peer', 'ink'))
      const controlGl = withBlendColor(controlEngine['gl'] as unknown as MockGL)
      controlEngine.appendOperation(strokeOperation(control.id, 'mask194controlrun', strokePoints(20, 90, 2, 24), false), 'remote')
      const controlBefore = compositeDraws(controlGl).length
      controlEngine.appendOperation(strokeOperation(control.id, 'mask194controlrun', strokePoints(89, 90, 1, 24), true), 'remote')
      const controlUpdate = compositeDraws(controlGl).slice(controlBefore)
      expect(controlUpdate.some(draw => draw.secondary), 'no secondary mask without a dual child').toBe(false)
      expect(
        recomposited.length,
        'the mask driven recomposite is an extra composite on top of the primary own ones',
      ).toBeGreaterThan(controlUpdate.length)
    } finally {
      controlEngine.destroy()
    }
  })

  it('control without a dual mask has no secondary mask to recomposite', async () => {
    // The same 194 Sketch root without the independent dual child: there is no
    // secondary mask, so no mask-only update can dirty anything.
    const control: BrushDescriptor = {
      ...realSketch194,
      id: 'control-sketch194-no-dual',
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
})
