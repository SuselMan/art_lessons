import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import type { BrushDescriptor } from '../packages/shared/src/brushes'
// The shared fixture holds the verbatim native194 Sketch/Spray roots together
// with the independent190 masking component they carry
// (packages/shared/src/brushSketchSpray194.testFixture.ts). Nothing here is
// invented: the descriptors below ARE the importer's output.
import { realSketch194, realSpray194 } from '../packages/shared/src/brushSketchSpray194.testFixture'

/**
 * #872 — GPU verification of the Sketch/Spray Wash 194 independent mask.
 *
 * What this proves, all on real WebGL pixels (SwiftShader, real shaders):
 *
 *  1. The real 194 Sketch and Spray roots paint at all (ink > 0 on a blank
 *     sheet).
 *  2. The independent dual mask reaches the GPU. The same root WITHOUT its
 *     masking child (the control) paints a different picture: the pixel
 *     difference between the two runs is the mask, measured on real pixels.
 *     The real fixture is the CONTROL of that comparison (its mask core
 *     covers the whole primary footprint, so the multiply is nearly
 *     idempotent and the difference is tiny); the SYNTHETIC family — the
 *     same root with a half-size mask core — is the evidence, and it has
 *     to differ in hundreds of pixels, not in a handful of edge pixels.
 *  3. Replay is deterministic: the same operation replayed into a fresh
 *     engine produces byte-identical pixels.
 *  4. Undo removes the stroke (the engine-level undo; the room-level undo
 *     travels the same operation log).
 *  5. A mask-only update on an already drawn stroke changes the pixels
 *     that were already coloured (the #872 regression, on the GPU).
 *
 * What this does NOT claim: nothing here compares against Krita or against a
 * physical device. It compares Grafetto's own masked run against Grafetto's
 * own control run, on this machine's software GL. Parity with Krita or with
 * the tablet is a separate, human-eyes-on-the-tablet step.
 *
 * Run it against a dev server:
 *
 *   npm run dev --workspace=apps/web          # or: pnpm --filter @grafetto/web dev
 *   QA_URL=http://127.0.0.1:5386 QA_OUTPUT=/tmp/sketch-spray-194-qa \
 *     npx tsx e2e/sketchSpray194MaskGPUQA.ts
 *
 * Preconditions: a dev server on QA_URL, and baked paper textures
 * (`npm run bake:paper --workspace=apps/web`) — without them the sheet stays
 * blank and every measurement here reads zero.
 */

const CANVAS_W = 1024
const CANVAS_H = 768

/** The seeded gesture identity the engine's random-context gate requires:
 * `br1.<nonce>.<sequentialSeed>.<strokeSeed>` (packages/shared/src/brushRandom.ts).
 * The two seed words are fixed, so two runs of the same stroke are the same
 * gesture and replay must reproduce them exactly. No brush source context is
 * captured here (neither fixture uses a gradient or a captured background),
 * so the source-nonce marker of `createBrushSourceNonce` is not needed. */
const SEEDS = { version: 1 as const, sequentialSeed: 0x13572468, strokeSeed: 0x2468ace0 }
const seedWord = (word: number): string => word.toString(16).padStart(8, '0')
const seededStrokeId = (nonce: string): string =>
  `br1.${nonce}.${seedWord(SEEDS.sequentialSeed)}.${seedWord(SEEDS.strokeSeed)}`

const NONCE_SKETCH = 'qa_sketch194_mask_gpu'
const NONCE_SKETCH_CONTROL = 'qa_sketch194_control_gpu'
const NONCE_SPRAY = 'qa_spray194_mask_gpu'
const NONCE_SPRAY_CONTROL = 'qa_spray194_control_gpu'

/** The control: the very same root with its masking child removed. It keeps
 * everything else (tip, sketch/spray parameters, Wash accumulation) — the one
 * difference is `behavior.dual`, i.e. the independent mask itself. The id is
 * a different one on purpose: the brush registry is keyed by id@version and
 * refuses to replace an entry. */
const controlFor = (root: BrushDescriptor, id: string): BrushDescriptor => {
  const behavior = { ...root.behavior! }
  delete behavior.dual
  return { ...root, id, behavior }
}

/* ------------------------------------------------------------------ *
 * #872 — the SYNTHETIC mask family.
 *
 * The real 194 Sketch root paints a soft primary footprint (tip aspect
 * 1.667, hardness 0.55, horizontal fade 0.4) and its independent mask
 * child paints a SOLID 24 px core (the child's own sizeByPressure is
 * [[0,1],[1,1]]). The mask therefore covers the whole ink of the
 * primary, the multiply (`behavior.dual.blendMode === 'multiply'`)
 * is nearly idempotent, and the masked/control difference collapses
 * to a few edge pixels (4 px, channel delta 2 in the observed run).
 * That is a weak signal, not evidence that the mask reached the GPU.
 *
 * The synthetic mask below changes ONE thing inside the otherwise
 * verbatim fixture: the masking child's `sizeByPressure` curve. The
 * child's core becomes half the diameter (12 px instead of 24 px),
 * so the mask no longer coincides with the primary's own footprint and
 * the multiply removes a measurable part of the stroke. Everything the
 * scope validators care about is untouched:
 *   - the root stays a native194 Wash root (`sketch.mode: 'mask'`,
 *     `maskSignal: 'native-dab-v1'`, `alphaDarken` accumulation,
 *     `dual.sampling: 'independent'`),
 *   - the child stays the very same native190 component (same id,
 *     same version 190, same tip, same behaviour keys) — only its
 *     pressure→size curve differs, and that curve is not pinned by
 *     `nativeMaskComponentStructure` (packages/shared/src/
 *     independentMask190.ts).
 * The control is the same root with `behavior.dual` removed and
 * nothing else changed, so both runs see IDENTICAL dabs, seeds and
 * geometry — only the independent mask differs.
 * ------------------------------------------------------------------ */

/** The masking child's pressure→size curve: 1.0 = the real fixture's
 * full-diameter core, 0.5 = the synthetic half-diameter core. */
const maskCoreScale = (scale: number): BrushDescriptor['sizeByPressure'] =>
  [[0, scale], [1, scale]] as BrushDescriptor['sizeByPressure']

/** The real Sketch194 root with a different masking core. The id is a new
 * one on purpose (the registry is keyed by id@version), and it stays
 * inside the `imported-[a-f0-9]+` alphabet the preset token parser
 * accepts. */
const sketch194WithMaskCore = (id: string, scale: number): BrushDescriptor => {
  const child = realSketch194.behavior!.dual!.brush
  return {
    ...realSketch194,
    id,
    behavior: {
      ...realSketch194.behavior!,
      dual: {
        ...realSketch194.behavior!.dual!,
        brush: { ...child, sizeByPressure: maskCoreScale(scale) },
      },
    },
  }
}

/** The synthetic masked root (12 px mask core) and its control (the same
 * root WITHOUT `behavior.dual`). */
const SYNTHETIC_SKETCH_ID = 'imported-1940000000000004'
const SYNTHETIC_SKETCH_CONTROL_ID = 'imported-1940000000000005'
/** The full-diameter mask root, used as the second half of the mask-only
 * update: the same primary, a mask that grew from 12 px to 24 px. */
const SYNTHETIC_SKETCH_WIDE_ID = 'imported-1940000000000006'

const syntheticSketch194 = sketch194WithMaskCore(SYNTHETIC_SKETCH_ID, 0.5)
const syntheticSketchWide194 = sketch194WithMaskCore(SYNTHETIC_SKETCH_WIDE_ID, 1)

/** The stroke: a slow horizontal line of 24 px dabs. Every dab carries the
 * canonical source channels the 194 recorded-pen contract demands
 * (sourceSize/sourceScale/sourceAngle/sourceTwist/sourceTangentialPressure,
 * plus sourceTime and normalizedSpeed). */
const DABS = Array.from({ length: 24 }, (_, index) => ({
  x: 160 + index * 6,
  y: 380 + Math.round(Math.sin(index / 5) * 26),
  size: 24,
  pressure: 0.8,
  tiltX: 0,
  tiltY: 0,
  aspectRatio: 1,
  angle: 0,
  opacity: 1,
  t: index * 8,
  sourceTime: index * 8,
  sourceSize: 24,
  sourceScale: 1,
  sourceAngle: 0,
  sourceTwist: 0,
  sourceTangentialPressure: 0.5,
  normalizedSpeed: 0.25,
}))

/** The mask-only stroke: a straight line of 24 px dabs, 2 px apart, from
 * x = 200 to x = 300, then a second chunk with a single dab 1 px further
 * (x = 301). The primary spacing is 0.1 of the diameter (2.4 px), so the
 * 1 px move adds NO new primary dab — only the independent mask changes
 * (the second chunk carries the wider mask core). */
const maskOnlyDab = (x: number, index: number) => ({
  x,
  y: 380,
  size: 24,
  pressure: 0.8,
  tiltX: 0,
  tiltY: 0,
  aspectRatio: 1,
  angle: 0,
  opacity: 1,
  t: index * 8,
  sourceTime: index * 8,
  sourceSize: 24,
  sourceScale: 1,
  sourceAngle: 0,
  sourceTwist: 0,
  sourceTangentialPressure: 0.5,
  normalizedSpeed: 0.25,
})
const MASK_ONLY_CHUNK_1 = Array.from({ length: 51 }, (_, index) => maskOnlyDab(200 + index * 2, index))
const MASK_ONLY_CHUNK_2 = [maskOnlyDab(301, 51)]

async function main() {
  const out = process.env.QA_OUTPUT ?? '/tmp/grafetto-sketch-spray-194-mask-qa'
  await mkdir(out, { recursive: true })
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  const context = await browser.newContext({ baseURL: process.env.QA_URL ?? 'http://127.0.0.1:5173' })
  // The dev server's esbuild transform injects a `__name` helper; the page
  // has to provide it, exactly as the other GPU QA scripts do.
  await context.addInitScript('globalThis.__name = (fn) => fn')
  const errors: string[] = []
  try {
    const page = await context.newPage()
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/create')
    await page.locator('form input[type=text]').first().waitFor()

    const result = await page.evaluate(
      async ({ roots, controls, presets, seeds, strokeIds, dabs, maskOnlyChunk1, maskOnlyChunk2, width, height }) => {
        // The dev server serves the engine as source; the paths are variables
        // so that the typechecker does not try to resolve them (same trick as
        // e2e/brushBehaviorGPUQA.ts).
        const enginePath = '/src/engine/index.ts'
        const registryPath = '/src/engine/brushLibrary.ts'
        const { PencilEngine } = await import(enginePath)
        const registry = await import(registryPath)

        // The real fixtures and their controls, exactly as the importer wrote
        // them. No asset is needed: both tips are procedural.
        registry.installBrushLibrary({
          schemaVersion: 1,
          brushes: [
            { name: 'Sketch194 masked (real fixture)', source: 'qa', warnings: [], descriptor: roots.sketch },
            { name: 'Sketch194 control (no mask)', source: 'qa', warnings: [], descriptor: controls.sketch },
            { name: 'Spray194 masked (real fixture)', source: 'qa', warnings: [], descriptor: roots.spray },
            { name: 'Spray194 control (no mask)', source: 'qa', warnings: [], descriptor: controls.spray },
            { name: 'Sketch194 masked (synthetic 12px mask core)', source: 'qa', warnings: [], descriptor: roots.syntheticSketch },
            { name: 'Sketch194 control (synthetic root, no mask)', source: 'qa', warnings: [], descriptor: controls.syntheticSketch },
            { name: 'Sketch194 masked (synthetic 24px mask core)', source: 'qa', warnings: [], descriptor: roots.syntheticSketchWide },
          ],
          assets: [],
          skipped: [],
        })

        const openEngine = () => {
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          canvas.style.cssText = `position:fixed;left:10000px;width:${width}px;height:${height}px`
          document.body.append(canvas)
          const engine = new PencilEngine(canvas, { pageWidth: width, pageHeight: height, userId: 'qa-mask-194' })
          return { canvas, engine }
        }
        const prepare = async (engine: InstanceType<typeof PencilEngine>) => {
          await engine.paperReady()
          engine.setBaseLayers(['ink'])
          engine.setActiveLayer('ink')
          engine.setCompositeOrder([{ id: 'ink', opacity: 1 }])
        }
        const readPixels = async (engine: InstanceType<typeof PencilEngine>) => {
          const blob = await engine.exportPNG()
          if (!blob) throw Error('Missing export')
          const bitmap = await createImageBitmap(blob)
          const buffer = document.createElement('canvas')
          buffer.width = bitmap.width
          buffer.height = bitmap.height
          const context2d = buffer.getContext('2d')!
          context2d.drawImage(bitmap, 0, 0)
          bitmap.close()
          return context2d.getImageData(0, 0, buffer.width, buffer.height).data
        }
        const strokeOperation = (
          preset: string,
          strokeId: string,
          points: typeof dabs = dabs,
          seq = 1,
          strokeEnd = true,
        ) => ({
          id: `op-${strokeId}-${seq}`,
          type: 'stroke',
          userId: 'qa-mask-194',
          timestamp: 0,
          seq,
          strokeId,
          strokeEnd,
          tool: 'digitalBrush',
          preset,
          layerId: 'ink',
          color: [0.1, 0.1, 0.1],
          brushRandom: seeds,
          dabs: points,
        })
        const paint = async (preset: string, strokeId: string) => {
          const { canvas, engine } = openEngine()
          await prepare(engine)
          engine.appendOperation(strokeOperation(preset, strokeId), 'remote')
          const pixels = await readPixels(engine)
          return { pixels, engine, canvas }
        }
        /** A run that may fail: the report keeps every other measurement. */
        const attempt = async (preset: string, strokeId: string) => {
          try {
            const run = await paint(preset, strokeId)
            return { pixels: run.pixels, engine: run.engine, canvas: run.canvas, error: undefined as string | undefined }
          } catch (error) {
            return { pixels: undefined, engine: undefined, canvas: undefined, error: String(error) }
          }
        }

        // The blank sheet: same engine setup, no stroke.
        const blankRun = openEngine()
        await prepare(blankRun.engine)
        const blank = await readPixels(blankRun.engine)
        blankRun.engine.destroy()
        blankRun.canvas.remove()

        const measure = (pixels: Uint8ClampedArray) => {
          let ink = 0
          let changed = 0
          for (let i = 0; i < pixels.length; i += 4) {
            let delta = 0
            for (let c = 0; c < 3; c++) delta = Math.max(delta, Math.abs(pixels[i + c] - blank[i + c]))
            if (delta > 0) changed++
            ink += delta
          }
          return { ink, changed }
        }
        const compare = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
          let different = 0
          let max = 0
          let sum = 0
          for (let i = 0; i < a.length; i += 4) {
            let delta = 0
            for (let c = 0; c < 3; c++) delta = Math.max(delta, Math.abs(a[i + c] - b[i + c]))
            if (delta > 0) {
              different++
              sum += delta
            }
            max = Math.max(max, delta)
          }
          return { different, max, sum }
        }
        const hash = async (bytes: Uint8ClampedArray) =>
          [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)))].map((v) => v.toString(16).padStart(2, '0')).join('')

        const sketchMasked = await attempt(presets.sketch, strokeIds.sketch)
        const sketchControl = await attempt(presets.sketchControl, strokeIds.sketchControl)
        const sprayMasked = await attempt(presets.spray, strokeIds.spray)
        const sprayControl = await attempt(presets.sprayControl, strokeIds.sprayControl)
        // Replay: the same operation into a fresh engine.
        const sketchReplay = await attempt(presets.sketch, strokeIds.sketch)
        const sprayReplay = await attempt(presets.spray, strokeIds.spray)

        // --- the synthetic mask family (see the header comment) ---------
        // Same dabs, same seeds, same geometry as the real family; the only
        // difference between the two runs is the independent mask itself.
        const sketchSynthetic = await attempt(presets.syntheticSketch, strokeIds.syntheticSketch)
        const sketchSyntheticControl = await attempt(presets.syntheticControl, strokeIds.syntheticControl)
        const syntheticDiff =
          sketchSynthetic.pixels && sketchSyntheticControl.pixels
            ? compare(sketchSynthetic.pixels, sketchSyntheticControl.pixels)
            : undefined

        // --- the mask-only update on an ALREADY drawn stroke ------------
        // The stroke continues with a second chunk that moves 1 px (below
        // the primary spacing of 2.4 px, so NO new primary dab is emitted)
        // and that carries a WIDER independent mask (the mask core grows
        // from 12 px to 24 px). The already coloured pixels must change:
        // the accumulated coverage has to be recomposited with the CURRENT
        // mask. With the pre-#872 behaviour (the tile kept the previous
        // composite) the pixels would not change at all — the mask lives in
        // a private tile and is invisible on its own.
        const maskOnly = await (async () => {
          try {
            const { canvas, engine } = openEngine()
            await prepare(engine)
            engine.appendOperation(
              strokeOperation(presets.syntheticSketch, strokeIds.maskOnly, maskOnlyChunk1, 1, false),
              'remote',
            )
            const before = await readPixels(engine)
            engine.appendOperation(
              strokeOperation(presets.syntheticSketchWide, strokeIds.maskOnly, maskOnlyChunk2, 2, true),
              'remote',
            )
            const after = await readPixels(engine)
            engine.destroy()
            canvas.remove()
            let changed = 0
            let changedOutsideInk = 0
            let minX = Infinity
            let minY = Infinity
            let maxX = -Infinity
            let maxY = -Infinity
            for (let i = 0; i < before.length; i += 4) {
              let delta = 0
              for (let c = 0; c < 3; c++) delta = Math.max(delta, Math.abs(before[i + c] - after[i + c]))
              if (delta === 0) continue
              changed++
              const pixel = i / 4
              const x = pixel % width
              const y = Math.floor(pixel / width)
              minX = Math.min(minX, x)
              maxX = Math.max(maxX, x)
              minY = Math.min(minY, y)
              maxY = Math.max(maxY, y)
              // Did this pixel carry ink BEFORE the mask-only update? A
              // change on blank paper would mean a new primary dab, not a
              // recomposite of the already coloured region.
              let ink = 0
              for (let c = 0; c < 3; c++) ink = Math.max(ink, Math.abs(before[i + c] - blank[i + c]))
              if (ink === 0) changedOutsideInk++
            }
            return {
              changed,
              changedOutsideInk,
              box: { minX, minY, maxX, maxY },
              inkBefore: measure(before).ink,
              inkAfter: measure(after).ink,
            }
          } catch (error) {
            return { error: String(error) }
          }
        })()

        const sketchDiff = sketchMasked.pixels && sketchControl.pixels ? compare(sketchMasked.pixels, sketchControl.pixels) : undefined
        const sprayDiff = sprayMasked.pixels && sprayControl.pixels ? compare(sprayMasked.pixels, sprayControl.pixels) : undefined
        const sketchReplayDiff = sketchMasked.pixels && sketchReplay.pixels ? compare(sketchMasked.pixels, sketchReplay.pixels) : undefined
        const sprayReplayDiff = sprayMasked.pixels && sprayReplay.pixels ? compare(sprayMasked.pixels, sprayReplay.pixels) : undefined

        // Undo: the engine-level undo removes the stroke from the log, and the
        // layer must lose the ink with it.
        const undoOf = async (run: { engine?: InstanceType<typeof PencilEngine>; pixels?: Uint8ClampedArray }) => {
          if (!run.engine || !run.pixels) return undefined
          const engine = run.engine
          const operation = engine.undo()
          const inkAfter = measure(await readPixels(engine)).ink
          return { operation: operation ? operation.type : null, inkAfter, inkBefore: measure(run.pixels).ink }
        }
        const sketchUndo = await undoOf(sketchMasked)
        const sprayUndo = await undoOf(sprayMasked)

        const runs = [sketchMasked, sketchControl, sprayMasked, sprayControl, sketchReplay, sprayReplay, sketchSynthetic, sketchSyntheticControl]
        for (const run of runs) {
          if (run.engine) run.engine.destroy()
          if (run.canvas) run.canvas.remove()
        }

        const summarize = async (run: { pixels?: Uint8ClampedArray; error?: string }) =>
          run.error || !run.pixels ? { error: run.error ?? 'no pixels' } : { ...measure(run.pixels), hash: await hash(run.pixels) }

        return {
          sketchMasked: await summarize(sketchMasked),
          sketchControl: await summarize(sketchControl),
          sprayMasked: await summarize(sprayMasked),
          sprayControl: await summarize(sprayControl),
          sketchSynthetic: await summarize(sketchSynthetic),
          sketchSyntheticControl: await summarize(sketchSyntheticControl),
          sketchDiff,
          sprayDiff,
          syntheticDiff,
          sketchReplayDiff,
          sprayReplayDiff,
          sketchUndo,
          sprayUndo,
          maskOnly,
        }
      },
      {
        roots: {
          sketch: structuredClone(realSketch194),
          spray: structuredClone(realSpray194),
          syntheticSketch: structuredClone(syntheticSketch194),
          syntheticSketchWide: structuredClone(syntheticSketchWide194),
        },
        controls: {
          sketch: controlFor(realSketch194, 'imported-1940000000000002'),
          spray: controlFor(realSpray194, 'imported-1940000000000003'),
          syntheticSketch: controlFor(syntheticSketch194, SYNTHETIC_SKETCH_CONTROL_ID),
        },
        presets: {
          sketch: `brush:${realSketch194.id}@${realSketch194.version}`,
          sketchControl: `brush:imported-1940000000000002@${realSketch194.version}`,
          spray: `brush:${realSpray194.id}@${realSpray194.version}`,
          sprayControl: `brush:imported-1940000000000003@${realSpray194.version}`,
          syntheticSketch: `brush:${SYNTHETIC_SKETCH_ID}@${syntheticSketch194.version}`,
          syntheticControl: `brush:${SYNTHETIC_SKETCH_CONTROL_ID}@${syntheticSketch194.version}`,
          syntheticSketchWide: `brush:${SYNTHETIC_SKETCH_WIDE_ID}@${syntheticSketchWide194.version}`,
        },
        seeds: SEEDS,
        strokeIds: {
          sketch: seededStrokeId(NONCE_SKETCH),
          sketchControl: seededStrokeId(NONCE_SKETCH_CONTROL),
          spray: seededStrokeId(NONCE_SPRAY),
          sprayControl: seededStrokeId(NONCE_SPRAY_CONTROL),
          syntheticSketch: seededStrokeId('qa_sketch194_synthetic_gpu'),
          syntheticControl: seededStrokeId('qa_sketch194_synthetic_control_gpu'),
          maskOnly: seededStrokeId('qa_sketch194_mask_only_gpu'),
        },
        dabs: DABS,
        maskOnlyChunk1: MASK_ONLY_CHUNK_1,
        maskOnlyChunk2: MASK_ONLY_CHUNK_2,
        width: CANVAS_W,
        height: CANVAS_H,
      },
    )

    console.log('Sketch/Spray194 independent mask GPU result', result)

    type RunSummary = { error: string } | { ink: number; changed: number; hash: string }
    const failures: string[] = []
    const check = (label: string, condition: boolean) => {
      if (!condition) failures.push(label)
    }
    const failed = (run: RunSummary | undefined): boolean => !!run && 'error' in run
    const inkOf = (run: RunSummary | undefined): number => (run && !('error' in run) ? run.ink : 0)

    // 1. Both real roots paint on the GPU.
    check('sketch masked run failed', !failed(result.sketchMasked))
    check('spray masked run failed', !failed(result.sprayMasked))
    check('sketch control run failed', !failed(result.sketchControl))
    check('spray control run failed', !failed(result.sprayControl))
    check('sketch masked paints no ink', inkOf(result.sketchMasked) > 0)
    check('sketch control paints no ink', inkOf(result.sketchControl) > 0)
    check('spray masked paints no ink', inkOf(result.sprayMasked) > 0)
    check('spray control paints no ink', inkOf(result.sprayControl) > 0)

    // 2. The independent mask reaches the pixels: masked and control differ.
    if (result.sketchDiff) {
      check('sketch masked and control are pixel-identical', result.sketchDiff.different > 0)
      check('sketch masked and control differ only in noise', result.sketchDiff.max > 0)
    }
    if (result.sprayDiff) {
      check('spray masked and control are pixel-identical', result.sprayDiff.different > 0)
      check('spray masked and control differ only in noise', result.sprayDiff.max > 0)
    }

    // 2b. The SYNTHETIC mask family — the strong evidence. The real Sketch
    //     fixture differs in a handful of edge pixels (the real mask core
    //     covers the whole primary footprint, so the multiply is nearly
    //     idempotent); the synthetic core does not, and the difference has
    //     to be visible, not a noise floor. These thresholds are a floor,
    //     not a target: a run below them is a FAIL, not a warning.
    check('synthetic sketch masked run failed', !failed(result.sketchSynthetic))
    check('synthetic sketch control run failed', !failed(result.sketchSyntheticControl))
    if (result.syntheticDiff) {
      check('synthetic sketch masked and control are pixel-identical', result.syntheticDiff.different > 0)
      check('synthetic sketch mask effect is below the evidence floor', result.syntheticDiff.different >= 500)
      check('synthetic sketch mask effect is below the evidence floor', result.syntheticDiff.max >= 8)
    } else {
      check('synthetic sketch difference is missing', false)
    }

    // 2c. The mask-only update on an already drawn stroke. The second chunk
    //     adds no primary dab (its movement is below the primary spacing),
    //     so every changed pixel must be a pixel that was ALREADY coloured:
    //     the accumulated coverage was recomposited with the current mask.
    //     With the pre-#872 behaviour the picture would not change at all,
    //     because the independent mask lives in a private tile and is
    //     invisible on its own.
    const maskOnly = result.maskOnly
    if (!maskOnly) {
      check('mask-only update result is missing', false)
    } else if ('error' in maskOnly) {
      check('mask-only update failed', false)
    } else {
      check('mask-only update changed nothing on the drawn stroke', maskOnly.changed > 0)
      check('mask-only update changed pixels outside the already painted region', maskOnly.changedOutsideInk === 0)
    }
    // 3. Replay is deterministic.
    if (result.sketchReplayDiff) {
      check('sketch replay differs', result.sketchReplayDiff.different === 0)
      check('sketch replay differs in value', result.sketchReplayDiff.max === 0)
    }
    if (result.sprayReplayDiff) {
      check('spray replay differs', result.sprayReplayDiff.different === 0)
      check('spray replay differs in value', result.sprayReplayDiff.max === 0)
    }

    // 4. Undo removes the stroke.
    if (result.sketchUndo) {
      check('sketch undo removed nothing', result.sketchUndo.operation !== null)
      check('sketch undo left the ink', result.sketchUndo.inkAfter < result.sketchUndo.inkBefore * 0.05)
    }
    if (result.sprayUndo) {
      check('spray undo removed nothing', result.sprayUndo.operation !== null)
      check('spray undo left the ink', result.sprayUndo.inkAfter < result.sprayUndo.inkBefore * 0.05)
    }
    check('page errors', errors.length === 0)

    await writeFile(`${out}/report.json`, JSON.stringify({ result, errors, failures }, null, 2))
    if (failures.length) {
      console.error('FAIL sketch/spray194 independent mask GPU:', failures.join('; '))
      process.exitCode = 1
      return
    }
    console.log('PASS sketch/spray194 independent mask GPU: paint, mask-vs-control pixels (real + synthetic), replay, undo, mask-only update')
  } finally {
    await context.close()
    await browser.close()
  }
}

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
