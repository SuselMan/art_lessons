import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { hatchingPattern, assetId } from './support/hatchingTexture'

/**
 * #872 — GPU verification of the Hatching texture candidate.
 *
 * What this proves, all on real WebGL pixels (SwiftShader, real shaders):
 *
 *  1. The texture really clips the coverage. A textured Hatching brush and an
 *     otherwise identical untextured control are painted with the same dabs;
 *     the textured one must carry less ink (the Krita texture is a clip on the
 *     hatch coverage, not a pigment effect).
 *  2. Hard Multiply strength 0.25 / 0.5 / 1.0 produces increasing ink.
 *  3. The phase is the canvas, not the dab. The texture tile repeats every
 *     8 canvas pixels, so the very same stroke painted one tile period to the
 *     right must be much closer than a half-period shift.
 *  4. The texture survives a replay: the same operations replayed into a
 *     fresh engine must produce identical pixels.
 *  5. Undo removes the textured stroke (the engine-level undo; the room-level
 *     undo travels the same operation log).
 *
 * Run it against a dev server (the exact command is in
 * docs/brushes/hatching-texture-gpu-verification.md):
 *
 *   QA_URL=http://127.0.0.1:5386 QA_OUTPUT=/tmp/hatching-qa npx tsx e2e/hatchingTextureGPUQA.ts
 */

const PATTERN = hatchingPattern()
const ASSET = assetId()
const PERIOD = PATTERN.periodPx
const BASE_X = 160
const STROKE_LEN = 240
const CANVAS_W = 1024
const CANVAS_H = 768

async function main() {
  const out = process.env.QA_OUTPUT ?? '/tmp/grafetto-hatching-qa'
  await mkdir(out, { recursive: true })
  const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const context = await browser.newContext({ baseURL: process.env.QA_URL ?? 'http://127.0.0.1:5386' })
  await context.addInitScript('globalThis.__name = (fn) => fn')
  const errors: string[] = []
  try {
    const page = await context.newPage()
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/create')
    await page.locator('form input[type=text]').first().waitFor()

    const result = await page.evaluate(
      async ({ assetId, pixels, period, strokeLen, baseX, width, height }) => {
        // The dev server serves the engine as source; the paths are variables
        // so that the typechecker does not try to resolve them (same trick as
        // e2e/brushBehaviorGPUQA.ts).
        const enginePath = '/src/engine/index.ts'
        const registryPath = '/src/engine/brushLibrary.ts'
        const { PencilEngine } = await import(enginePath)
        const registry = await import(registryPath)
        registry.installBrushPixels(assetId, new Uint8Array(pixels))

        const make = (id: string, strength: number, withoutTexture = false) => ({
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
          ...(withoutTexture
            ? {}
            : {
                texture: {
                  id: assetId,
                  periodPx: period,
                  strength,
                  application: { mode: 'multiply', soft: false },
                  patternSize: { width: period, height: period },
                },
              }),
          // angle 0 keeps the hatch lines horizontal, so the hatch pattern is
          // invariant under a horizontal shift and the only thing such a shift
          // can change is the texture phase.
          hatching: {
            version: 1,
            angle: 0,
            separation: period,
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
        })

        registry.installBrushLibrary({
          schemaVersion: 1,
          brushes: [
            { name: 'Hatching control (no texture)', source: 'qa', warnings: [], descriptor: make('imported-1111111111111111aaaaaaaa', 1, true) },
            { name: 'Hatching texture 0.25', source: 'qa', warnings: [], descriptor: make('imported-2222222222222222aaaaaaaa', 0.25) },
            { name: 'Hatching texture 0.50', source: 'qa', warnings: [], descriptor: make('imported-3333333333333333aaaaaaaa', 0.5) },
            { name: 'Hatching texture 1.00', source: 'qa', warnings: [], descriptor: make('imported-4444444444444444aaaaaaaa', 1) },
          ],
          assets: [{ id: assetId, size: period, file: `${assetId.slice(6)}.bin` }],
          skipped: [],
        })

        const dabsFor = (x: number) =>
          Array.from({ length: 48 }, (_, i) => ({
            x: x + i * 5,
            y: 380 + Math.round(Math.sin(i / 8) * 40),
            size: 26,
            pressure: 0.8,
            tiltX: 0,
            tiltY: 0,
            aspectRatio: 1,
            angle: 0,
            opacity: 0.8,
            t: i * 8,
          }))

        const openEngine = () => {
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          canvas.style.cssText = `position:fixed;left:10000px;width:${width}px;height:${height}px`
          document.body.append(canvas)
          const engine = new PencilEngine(canvas, { pageWidth: width, pageHeight: height, userId: 'hatching-qa' })
          return { canvas, engine }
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
        const prepare = async (engine: InstanceType<typeof PencilEngine>) => {
          await engine.paperReady()
          engine.setBaseLayers(['ink'])
          engine.setActiveLayer('ink')
          engine.setCompositeOrder([{ id: 'ink', opacity: 1 }])
        }
        const paint = async (preset: string, x: number) => {
          const { canvas, engine } = openEngine()
          await prepare(engine)
          engine.appendOperation(
            {
              id: 'op-0',
              type: 'stroke',
              userId: 'hatching-qa',
              timestamp: 0,
              seq: 1,
              strokeId: 'one-gesture',
              strokeEnd: true,
              tool: 'digitalBrush',
              preset,
              layerId: 'ink',
              color: [0.1, 0.1, 0.1],
              dabs: dabsFor(x),
            },
            'remote',
          )
          const pixels = await readPixels(engine)
          return { pixels, engine, canvas }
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
        const read = async (preset: string, x: number) => {
          const run = await paint(preset, x)
          return { ...measure(run.pixels), pixels: run.pixels, engine: run.engine, canvas: run.canvas }
        }

        const control = await read('brush:imported-1111111111111111aaaaaaaa@47', baseX)
        const weak = await read('brush:imported-2222222222222222aaaaaaaa@47', baseX)
        const half = await read('brush:imported-3333333333333333aaaaaaaa@47', baseX)
        const strong = await read('brush:imported-4444444444444444aaaaaaaa@47', baseX)
        // Phase: the same stroke one tile period to the right, and half a period.
        const shifted = await read('brush:imported-4444444444444444aaaaaaaa@47', baseX + period)
        const halfShifted = await read('brush:imported-4444444444444444aaaaaaaa@47', baseX + period / 2)
        // Replay: the same operations into a fresh engine.
        const replayed = await read('brush:imported-4444444444444444aaaaaaaa@47', baseX)

        const compare = (a: Uint8ClampedArray, b: Uint8ClampedArray, offsetX: number) => {
          let different = 0
          let max = 0
          for (let y = 300; y < 460; y++) {
            for (let x = baseX; x < baseX + strokeLen; x++) {
              const ai = (y * width + x) * 4
              const bi = (y * width + x + offsetX) * 4
              let delta = 0
              for (let c = 0; c < 3; c++) delta = Math.max(delta, Math.abs(a[ai + c] - b[bi + c]))
              if (delta > 0) different++
              max = Math.max(max, delta)
            }
          }
          return { different, max }
        }
        const phaseFull = compare(strong.pixels, shifted.pixels, period)
        const phaseHalf = compare(strong.pixels, halfShifted.pixels, period / 2)
        const replayDiff = compare(strong.pixels, replayed.pixels, 0)

        // Undo: the engine-level undo removes the stroke from the log, and the
        // layer must lose the ink with it.
        const undoOperation = strong.engine.undo()
        const afterUndo = measure(await readPixels(strong.engine)).ink

        for (const run of [control, weak, half, strong, shifted, halfShifted, replayed]) {
          run.engine.destroy()
          run.canvas.remove()
        }

        const hash = async (bytes: Uint8ClampedArray) =>
          [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)))].map((v) => v.toString(16).padStart(2, '0')).join('')

        return {
          control: { ink: control.ink, changed: control.changed, hash: await hash(control.pixels) },
          weak: { ink: weak.ink, changed: weak.changed },
          half: { ink: half.ink, changed: half.changed },
          strong: { ink: strong.ink, changed: strong.changed, hash: await hash(strong.pixels) },
          phaseFull,
          phaseHalf,
          replayDiff,
          undo: { operation: undoOperation ? undoOperation.type : null, inkAfter: afterUndo },
        }
      },
      { assetId: ASSET, pixels: Array.from(PATTERN.pixels), period: PERIOD, strokeLen: STROKE_LEN, baseX: BASE_X, width: CANVAS_W, height: CANVAS_H },
    )

    console.log('Hatching texture GPU result', result)

    // 1. The texture clips the coverage: less ink than the untextured control.
    expect(result.strong.ink).toBeGreaterThan(0)
    expect(result.strong.ink).toBeLessThan(result.control.ink)
    // Hard Multiply scales coverage by strength; Soft Multiply has a different law.
    expect(result.weak.ink).toBeLessThan(result.half.ink)
    expect(result.half.ink).toBeLessThan(result.strong.ink)
    // Rasterisation can differ slightly after translation. A full period must
    // remain substantially closer than a half-period shift.
    expect(result.phaseFull.max).toBeLessThanOrEqual(32)
    expect(result.phaseFull.max).toBeLessThan(result.phaseHalf.max)
    expect(result.phaseHalf.different).toBeGreaterThan(0)
    // 4. Replay must be deterministic for the textured path.
    expect(result.replayDiff.different).toBe(0)
    expect(result.replayDiff.max).toBe(0)
    // 5. Undo removes the textured stroke.
    expect(result.undo.operation).not.toBeNull()
    expect(result.undo.inkAfter).toBeLessThan(result.strong.ink)
    expect(errors).toEqual([])

    await writeFile(`${out}/report.json`, JSON.stringify({ result, errors }, null, 2))
    console.log('PASS hatching texture GPU: clip, strength, canvas phase, replay, undo')
  } finally {
    await context.close()
    await browser.close()
  }
}

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
