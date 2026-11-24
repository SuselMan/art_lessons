import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
// The scope guard is read from the source, not from the built package: a stale
// `packages/shared/dist` would answer for an older contract and turn a valid
// fixture into a false failure.
import { hasDyna210Scope } from '../packages/shared/src/brushDyna'
import { dynaFixture, DYNA_CONTROL_ID, DYNA_HISTORIC_ID, DYNA_TWO_CIRCLES_ID } from './support/dynaBrush'

/**
 * #872 — GPU verification of the second DynaDraw circle.
 *
 * What this proves, all on real WebGL pixels (SwiftShader, real shaders):
 *
 *  1. The native second circle really reaches the canvas. The same stroke is
 *     painted with the pair (`Dyna/useTwoCirles`) and with the control (one
 *     circle per segment). The pair must lay more ink and reach further along
 *     the stroke — the second circle stands at the *current* filtered
 *     position, so it is the forward edge that grows.
 *  2. The second circle has the same geometry as the first: the vertical
 *     extent of the mark (the circle radius) and the trailing edge (the
 *     circle of the previous filtered position) stay where they were.
 *  3. The historical record (`dyna.version: 1`, one circle) still paints the
 *     same mark as the control, so the second circle did not change the old
 *     replay.
 *  4. The pair survives a replay: the same operations replayed into a fresh
 *     engine must produce identical pixels.
 *  5. Undo removes the stroke (the engine-level undo; the room-level undo
 *     travels the same operation log).
 *
 * It does NOT claim a pixel-perfect match with Krita 3.x — the reference
 * output of the native paintop is not compared here, only the geometry and
 * the invariants of the DynaDraw circle contract.
 *
 * Run it against a dev server (the exact command is in
 * docs/brushes/dyna-two-circles-gpu-verification.md):
 *
 *   QA_URL=http://127.0.0.1:5386 QA_OUTPUT=/tmp/dyna-qa npx tsx e2e/dynaTwoCirclesGPUQA.ts
 */

const CANVAS_W = 1024
const CANVAS_H = 768
const BASE_X = 220
const STEP = 40
const DAB_COUNT = 14
const STROKE_Y = 400

async function main() {
  const out = process.env.QA_OUTPUT ?? '/tmp/grafetto-dyna-qa'
  await mkdir(out, { recursive: true })

  const control = dynaFixture({ id: DYNA_CONTROL_ID, version: 2, twoCircles: false })
  const pair = dynaFixture({ id: DYNA_TWO_CIRCLES_ID, version: 2, twoCircles: true })
  const historic = dynaFixture({ id: DYNA_HISTORIC_ID, version: 1 })

  // The engine's own scope guard must admit every fixture before the browser
  // run; a rejected fixture would otherwise fail as a confusing paint error.
  for (const fixture of [control, pair, historic]) {
    expect(hasDyna210Scope(fixture.descriptor)).toBe(true)
  }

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
      async (payload) => {
        // The dev server serves the engine as source; the paths are typed as
        // plain strings so that the typechecker does not try to resolve them
        // (same trick as e2e/brushBehaviorGPUQA.ts).
        const enginePath: string = '/src/engine/index.ts'
        const registryPath: string = '/src/engine/brushLibrary.ts'
        const { PencilEngine } = await import(enginePath)
        const registry = await import(registryPath)
        const { control, pair, historic, baseX, step, dabCount, strokeY, width, height } = payload

        registry.installBrushLibrary({
          schemaVersion: 1,
          brushes: [
            { name: 'Dyna control (one circle)', source: 'qa', warnings: [], descriptor: control.descriptor },
            { name: 'Dyna two circles', source: 'qa', warnings: [], descriptor: pair.descriptor },
            { name: 'Dyna historical (version 1)', source: 'qa', warnings: [], descriptor: historic.descriptor },
          ],
          assets: [],
          skipped: [],
        })

        // A fresh dab list per stroke: the engine may enrich a dab in place,
        // and the replay must start from the very same input.
        const makeDabs = () => Array.from({ length: dabCount }, (_, i) => ({
          x: baseX + i * step,
          y: strokeY,
          size: 20,
          pressure: 1,
          tiltX: 0,
          tiltY: 0,
          aspectRatio: 1,
          angle: 0,
          opacity: 1,
          t: i * step,
        }))

        const openEngine = () => {
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          canvas.style.cssText = `position:fixed;left:10000px;width:${width}px;height:${height}px`
          document.body.append(canvas)
          const engine = new PencilEngine(canvas, { pageWidth: width, pageHeight: height, userId: 'dyna-qa' })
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
        const paint = async (preset: string) => {
          const { canvas, engine } = openEngine()
          await prepare(engine)
          engine.appendOperation(
            {
              id: 'op-0',
              type: 'stroke',
              userId: 'dyna-qa',
              timestamp: 0,
              seq: 1,
              strokeId: 'one-gesture',
              strokeEnd: true,
              tool: 'digitalBrush',
              preset,
              layerId: 'ink',
              color: [0.1, 0.1, 0.1],
              dabs: makeDabs(),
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

        /** Ink against the blank sheet, plus the footprint of the mark. */
        const measure = (pixels: Uint8ClampedArray) => {
          let ink = 0
          let changed = 0
          let leadingX = -1
          let trailingX = Number.POSITIVE_INFINITY
          let topY = Number.POSITIVE_INFINITY
          let bottomY = -1
          for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
              const i = (y * width + x) * 4
              let delta = 0
              for (let c = 0; c < 3; c++) delta = Math.max(delta, Math.abs(pixels[i + c] - blank[i + c]))
              if (delta <= 0) continue
              ink += delta
              changed++
              if (x > leadingX) leadingX = x
              if (x < trailingX) trailingX = x
              if (y < topY) topY = y
              if (y > bottomY) bottomY = y
            }
          }
          return { ink, changed, leadingX, trailingX, topY, bottomY, extentY: bottomY - topY }
        }

        const controlRun = await paint(control.preset)
        const pairRun = await paint(pair.preset)
        const historicRun = await paint(historic.preset)
        // Replay: the same operations into a fresh engine.
        const replayRun = await paint(pair.preset)

        const compare = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
          let different = 0
          let max = 0
          const left = baseX - 120
          const right = baseX + step * (dabCount - 1) + 120
          for (let y = strokeY - 120; y < strokeY + 120; y++) {
            for (let x = left; x < right; x++) {
              const i = (y * width + x) * 4
              let delta = 0
              for (let c = 0; c < 3; c++) delta = Math.max(delta, Math.abs(a[i + c] - b[i + c]))
              if (delta > 0) different++
              max = Math.max(max, delta)
            }
          }
          return { different, max }
        }
        const replayDiff = compare(pairRun.pixels, replayRun.pixels)

        // Undo: the engine-level undo removes the stroke from the log, and the
        // layer must lose the ink with it.
        const undoOperation = pairRun.engine.undo()
        const afterUndo = measure(await readPixels(pairRun.engine))

        for (const run of [controlRun, pairRun, historicRun, replayRun]) {
          run.engine.destroy()
          run.canvas.remove()
        }

        return {
          control: measure(controlRun.pixels),
          pair: measure(pairRun.pixels),
          historic: measure(historicRun.pixels),
          replayDiff,
          undo: { operation: undoOperation ? undoOperation.type : null, inkAfter: afterUndo.ink },
        }
      },
      {
        control,
        pair,
        historic,
        baseX: BASE_X,
        step: STEP,
        dabCount: DAB_COUNT,
        strokeY: STROKE_Y,
        width: CANVAS_W,
        height: CANVAS_H,
      },
    )

    console.log('Dyna two circles GPU result', result)

    // 1. The second circle reaches the canvas: more ink, and the mark reaches
    // further along the stroke, because the second circle stands at the
    // current filtered position.
    expect(result.control.ink).toBeGreaterThan(0)
    expect(result.pair.ink).toBeGreaterThan(result.control.ink)
    expect(result.pair.changed).toBeGreaterThan(result.control.changed)
    expect(result.pair.leadingX).toBeGreaterThan(result.control.leadingX)
    // One filter step ahead, not a runaway: the native gap is the filtered
    // velocity of the stroke, a few pixels per segment.
    expect(result.pair.leadingX - result.control.leadingX).toBeLessThanOrEqual(24)
    // 2. The same geometry: the circle of the previous filtered position (the
    // trailing edge) and the radius (the vertical extent) stay where they were.
    expect(Math.abs(result.pair.trailingX - result.control.trailingX)).toBeLessThanOrEqual(2)
    expect(Math.abs(result.pair.extentY - result.control.extentY)).toBeLessThanOrEqual(2)
    // 3. The historical single-circle record still paints the same mark.
    expect(result.historic.ink).toBeGreaterThan(0)
    expect(Math.abs(result.historic.ink - result.control.ink) / result.control.ink).toBeLessThan(0.05)
    // 4. Replay must be deterministic for the two-circle path.
    expect(result.replayDiff.different).toBe(0)
    expect(result.replayDiff.max).toBe(0)
    // 5. Undo removes the stroke.
    expect(result.undo.operation).not.toBeNull()
    expect(result.undo.inkAfter).toBeLessThan(result.pair.ink * 0.05)
    expect(errors).toEqual([])

    await writeFile(`${out}/report.json`, JSON.stringify({ result, errors }, null, 2))
    console.log('PASS dyna two circles GPU: second circle on canvas, same geometry, replay, undo')
  } finally {
    await context.close()
    await browser.close()
  }
}

void main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
