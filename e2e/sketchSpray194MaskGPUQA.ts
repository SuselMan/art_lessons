import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import type { BrushDescriptor } from '../packages/shared/src/brushes'
// The shared fixture holds the verbatim native194 Sketch/Spray roots together
// with the independent190 masking component they carry
// (packages/shared/src/brushSketchSpray194.testFixture.ts). The synthetic
// transparent mask below is a deliberate modification of the Sketch fixture.
import { realSketch194, realSpray194 } from '../packages/shared/src/brushSketchSpray194.testFixture'

/**
 * #872 — GPU verification of the Sketch/Spray Wash 194 independent mask.
 *
 * What this proves, all on real WebGL pixels (SwiftShader, real shaders):
 *
 *  1. The real 194 Sketch and Spray roots paint at all (ink > 0 on a blank
 *     sheet).
 *  2. The Spray fixture differs from its unmasked control. For Sketch, a
 *     synthetic fully transparent mask removes all ink while its unmasked
 *     control paints. This extreme case verifies a mask effect, not the
 *     geometry of an ordinary mask or parity with Krita.
 *  3. Replay is deterministic and undo removes each real fixture stroke.
 *
 * Mask-only updates during a gesture are not checked here: the former
 * experiment changed preset identity mid-gesture, which the engine rejects.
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

/** An extreme synthetic Sketch mask: its child is fully transparent.
 * The unmasked control keeps the same root and removes only behavior.dual.
 * This verifies that the mask can suppress ink; it does not verify ordinary
 * mask geometry. The half-size curve is retained from the diagnostic run. */
const SYNTHETIC_SKETCH_ID = 'imported-1940000000000004'
const SYNTHETIC_SKETCH_CONTROL_ID = 'imported-1940000000000005'
const syntheticSketch194: BrushDescriptor = {
  ...realSketch194,
  id: SYNTHETIC_SKETCH_ID,
  behavior: {
    ...realSketch194.behavior!,
    dual: {
      ...realSketch194.behavior!.dual!,
      brush: {
        ...realSketch194.behavior!.dual!.brush,
        sizeByPressure: [[0, 0.5], [1, 0.5]],
        opacity: 0,
      },
    },
  },
}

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
      async ({ roots, controls, presets, seeds, strokeIds, dabs, width, height }) => {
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
            { name: 'Sketch194 masked (synthetic transparent mask)', source: 'qa', warnings: [], descriptor: roots.syntheticSketch },
            { name: 'Sketch194 control (synthetic root, no mask)', source: 'qa', warnings: [], descriptor: controls.syntheticSketch },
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
        }
      },
      {
        roots: {
          sketch: structuredClone(realSketch194),
          spray: structuredClone(realSpray194),
          syntheticSketch: structuredClone(syntheticSketch194),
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
        },
        seeds: SEEDS,
        strokeIds: {
          sketch: seededStrokeId(NONCE_SKETCH),
          sketchControl: seededStrokeId(NONCE_SKETCH_CONTROL),
          spray: seededStrokeId(NONCE_SPRAY),
          sprayControl: seededStrokeId(NONCE_SPRAY_CONTROL),
          syntheticSketch: seededStrokeId('qa_sketch194_synthetic_gpu'),
          syntheticControl: seededStrokeId('qa_sketch194_synthetic_control_gpu'),
        },
        dabs: DABS,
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

    // 2b. The transparent child must suppress all ink, while the same
    // primary without its mask paints. This outcome is stronger than the
    // unsupported arbitrary 500-pixel threshold; it does not certify an
    // ordinary partially opaque or differently shaped Sketch mask.
    check('synthetic sketch masked run failed', !failed(result.sketchSynthetic))
    check('synthetic sketch control run failed', !failed(result.sketchSyntheticControl))
    check('transparent sketch mask left ink', inkOf(result.sketchSynthetic) === 0)
    check('synthetic sketch control paints no ink', inkOf(result.sketchSyntheticControl) > 0)
    check('synthetic sketch difference is missing', !!result.syntheticDiff)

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
    console.log('PASS sketch/spray194 independent mask GPU: paint, mask-vs-control pixels (real + transparent synthetic), replay, undo; ordinary Sketch mask geometry and mask-only updates remain unverified')
  } finally {
    await context.close()
    await browser.close()
  }
}

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
