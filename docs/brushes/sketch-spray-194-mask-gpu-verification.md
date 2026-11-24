# Sketch/Spray Wash 194 — independent mask, browser WebGL check (#872)

What this document describes: a targeted browser scenario that paints the real
native Sketch 194 and Spray 194 roots **with their independent mask** and
compares them against the same roots **without the mask**, on real WebGL
pixels, plus a replay and an undo.

The scenario is `e2e/sketchSpray194MaskGPUQA.ts`.

## What it is built on

The descriptors are not hand-written for the test. They are the importer's own
output, kept in the shared package:

- `packages/shared/src/brushSketchSpray194.testFixture.ts`
  - `realSketch194` — the whole native194 Sketch root (`sketch.mode: 'mask'`,
    `maskSignal: 'native-dab-v1'`, Wash `alphaDarken` accumulation) carrying
    `behavior.dual` with the independent190 masking component;
  - `realSpray194` — the whole native194 Spray root with the same component;
  - `realMaskChild190` — the masking component itself.

The control is the same root with `behavior.dual` removed and nothing else
changed. Its id is a different one (`imported-1940000000000002` /
`...003`) because the brush registry is keyed by `id@version` and refuses to
replace an entry.

The engine-side counterpart of this scenario is
`apps/web/src/engine/src/dabs/BrushBehaviorPainter.secondaryDirty194.test.ts`
(mock GL, same fixtures). This scenario is the GPU half of the same contract:
where that test counts composite draws, this one counts pixels.

## Running it

```
# 1. a dev server (the scenario drives the engine module straight from source)
pnpm --filter @grafetto/web dev            # http://127.0.0.1:5173 by default

# 2. baked paper textures — a fresh worktree has none, and without them the
#    sheet stays blank and every measurement below reads zero
pnpm --filter @grafetto/web bake:paper

# 3. the scenario
QA_URL=http://127.0.0.1:5173 QA_OUTPUT=/tmp/sketch-spray-194-qa \
  npx tsx e2e/sketchSpray194MaskGPUQA.ts
```

The script writes `/tmp/sketch-spray-194-qa/report.json` (all measurements,
every page error, the list of failed checks) and prints one line per family.
A failing check sets the exit code to 1; the report is written either way.

Chromium runs with `--use-angle=swiftshader`, so the WebGL context is real
software GL and the shaders are the production ones.

## What it asserts

| # | Check | Signal |
| --- | --- | --- |
| 1 | Both real 194 roots paint | `ink > 0` against the blank sheet, for the masked run and for the control |
| 2 | The independent mask reaches the pixels | masked vs control: `different > 0` pixels, `max > 0` channel delta |
| 3 | Replay is deterministic | the same operation in a fresh engine: `different === 0`, `max === 0` (byte-identical pixels) |
| 4 | Undo removes the stroke | `engine.undo()` returns the operation and the ink after it is under 5 % of the ink before |
| 5 | The page stayed clean | no `pageerror` |

The stroke carries the seeded gesture identity the engine's random-context gate
requires (`br1.<nonce>.<sequentialSeed>.<strokeSeed>`), the fixed seed pair, and
the canonical source channels of the recorded-pen 188/194 contract
(`sourceSize`, `sourceScale`, `sourceAngle`, `sourceTwist`,
`sourceTangentialPressure`, `sourceTime`, `normalizedSpeed`) on every dab.

## What it does not prove — the gaps

- **No Krita parity claim.** The script compares Grafetto's masked run with
  Grafetto's control run. It says nothing about whether the result looks like
  Krita's Sketch/Spray Wash, and it does not compare a reference PNG.
- **No device claim.** SwiftShader is software GL on this machine. Touch,
  pressure, tilt and the real tablet's GPU are not part of this scenario.
- **The mask-only recomposite is not measured here.** The regression this
  branch fixes — an independent mask change must recomposite the region the
  primary stroke already coloured — is covered by the mock-GL engine test
  (`BrushBehaviorPainter.secondaryDirty194.test.ts`). On the GPU, that
  scenario is a two-chunk gesture (a mask-only continuation) and is *not*
  part of this script; adding it is the natural next step, and it needs its
  own pixel oracle (comparing a chunked stroke against a single-chunk one).
- **Only one stroke geometry.** One 24-dab line, one size, one pressure. No
  pressure ramp, no tilt, no speed sweep, no multi-layer case.
- **Undo is engine-level.** The room-level undo travels the same operation
  log, but the scenario drives the engine directly, so it does not exercise
  the room's undo path.
- **The paper is baked once.** A changed paper bake changes the pixel values,
  not the comparisons: every measurement is relative (against the blank sheet
  or against the control run), never an absolute colour.

## Why the browser at all

The mock-GL test can count composite draws but cannot tell whether the
independent mask changed what is on the screen. The browser scenario is the
only place where the mask, the Wash accumulation and the recomposite are seen
as the pixels a participant would actually see.

## Observed 24 November 2026 (WIP)

After fixing the test's user identity for undo and admitting validated Spray194
Wash dual descriptors to `stageSpraySourceRequest`, this scenario exited 0 on
Chromium/SwiftShader. Spray masked/control differed in 1743 pixels (maximum
channel delta 161); Sketch differed in only 4 pixels (maximum 2), which is too
small to establish a visually meaningful mask effect. Both replays matched at
zero pixels and both engine-level undo checks removed the stroke. This run did
not cover multi-user interleaving, mask-only updates on a real GPU, tile
boundaries, physical devices or native Krita. The first run failed before
Spray paint because request staging rejected all dual brushes; its undo failure
was caused by a mismatched test user identity.
