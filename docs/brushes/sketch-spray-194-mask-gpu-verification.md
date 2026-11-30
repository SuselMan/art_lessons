# Sketch/Spray Wash 194 — independent mask, browser WebGL check (#872)


> Update 2026-11-24: the preparation notes below describing a half-size mask
> threshold and a mid-gesture preset change are historical. The latter violates
> the execution-role contract and was removed. The corrected scenario passed
> Chromium/SwiftShader: the transparent synthetic Sketch mask yielded zero ink
> versus 26,102 in the control; real Sketch differed by 4 pixels (max 2), Spray
> by 1,743 (max 161); both replayed byte-identically and undo cleared ink.
> This is not evidence for ordinary Sketch mask geometry, mask-only updates,
> native Krita parity, or physical GPUs.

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

## The synthetic mask family (prepared 24 November 2026, NOT yet run)

The observed Sketch difference (4 pixels, channel delta 2) is weak evidence,
and the reason is structural, not a coincidence of the stroke:

- the real native194 Sketch root paints a **soft** primary footprint
  (tip aspect 1.667, hardness 0.55, horizontal fade 0.4);
- its independent masking child paints a **solid 24 px core** (the child's
  own `sizeByPressure` is `[[0,1],[1,1]]`), and the child's size comes from
  the dab's `sourceSize` (`secondaryBrushDabs`, `apps/web/src/engine/src/
  presets/brushBehavior.ts`);
- the composite multiplies the primary with that mask
  (`behavior.dual.blendMode === 'multiply'`, `u_secondaryGrayA = 1` for
  version 194), so the mask covers the whole ink of the primary and the
  multiply is nearly idempotent — only the faint fringes differ.

So the real fixture cannot show a large mask effect without changing the
brush itself. The script therefore adds a **second, synthetic family** that
keeps the real fixture as a separate control:

| | root | mask child | control |
| --- | --- | --- | --- |
| real family | verbatim `realSketch194` | verbatim 190 component | the same root, `behavior.dual` removed |
| synthetic family | verbatim `realSketch194` with a new id | the same child with `sizeByPressure = [[0,0.5],[1,0.5]]` (a 12 px mask core) | the same synthetic root, `behavior.dual` removed |

Both runs of the synthetic family get **identical dabs, seeds, stroke
geometry and stroke identity**; the only difference is the independent mask.
The synthetic root stays a valid native194 Wash root: the root's id/version,
the `sketch` block, the `alphaDarken` accumulation, `dual.sampling:
'independent'` and the child's identity/version are untouched, and
`nativeMaskComponentStructure` (packages/shared/src/independentMask190.ts)
does not pin the child's pressure→size curve. No combination sweep is
involved: one variant, chosen from the mechanism above.

The synthetic family's thresholds are a floor, not a target — a run below
them is a FAIL:

- `different >= 500` pixels between the masked and the control run;
- `max >= 8` channel delta.

The real family keeps its original thresholds untouched (`different > 0`,
`max > 0`); it is a control, not the evidence.

## The mask-only update on an already drawn stroke (prepared, NOT yet run)

The script now also drives the #872 regression on the GPU. One stroke is
painted in two chunks:

1. chunk 1 — 51 dabs, 2 px apart, from x = 200 to x = 300, `strokeEnd: false`;
2. chunk 2 — one dab at x = 301 (a 1 px move), `strokeEnd: true`, and a
   preset whose mask core is **wider** (24 px instead of 12 px).

The primary spacing of the 194 root is 0.1 of the diameter (2.4 px), so the
1 px move adds **no new primary dab** — only the independent mask changes.
The pixel oracle is therefore:

- `changed > 0`: the picture changed at all;
- `changedOutsideInk === 0`: **every** changed pixel already carried ink
  before the update, i.e. the accumulated coverage was recomposited with
  the current mask instead of new ink landing on blank paper.

With the pre-#872 behaviour (the tile kept the previous composite) the
picture would not change at all: the independent mask lives in a private
tile and is invisible on its own. `changed > 0` with every changed pixel
inside the painted region is exactly the difference between the two.

Open question, to be answered by the run: the second chunk switches the
preset of a running stroke (the same primary, a wider mask). The operation
log carries a preset per operation, so the scenario is expressible; whether
the engine accepts a preset change inside a stroke is exactly what the run
will show. If it does not, the report carries the error and the check
fails — the scenario is not silently skipped.

## Status of this preparation

The scenario was **not executed** in the session that prepared it (no
browser, no dev server, no Docker was started), so this document claims
**no PASS**. What is verified here: the script typechecks
(`tsc --noEmit -p tsconfig.e2e.json`, clean), the synthetic roots are
derived from the real fixture, and the thresholds are set. What is not
verified: the measured pixel numbers, the thresholds being met, and the
engine accepting the preset change inside a stroke. The next run must
produce `report.json` with the synthetic and mask-only numbers before any
of it can be called a PASS.


### Additional diagnostic: fully transparent synthetic child

A temporary variation of the synthetic Sketch child set its opacity to zero (in
addition to the 0.5 size scale). Chromium/SwiftShader produced zero ink with
that child versus 26,102 ink units and 166 changed pixels without a mask; the
maximum pixel difference was 172. This establishes that this extreme mask can
affect the output, not that ordinary mask shapes match Krita. The test still
exited nonzero: its synthetic evidence threshold required hundreds of pixels,
and its separate mask-only experiment changes execution role during a gesture,
which the engine rejects by contract. The latter is an invalid test scenario,
not evidence of a product regression. No native Krita or hardware GPU comparison
was performed.

### Spray image colour source (#872, static review)

Krita reads the old canvas colour into `m_inkColor`. Shape 4 draws its
transformed QImage and IMAGESTAMP draws the brush paint device. Neither image
reads that ink. Mask application receives it directly. The image HSV transform
and painter opacity remain active. [Krita spray_brush.cpp](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/spray/spray_brush.cpp#L258-L406)

New imports omit both `sampleInput` and `sourcePolicy` for these image paths.
The engine selects its frozen stroke-BEGIN layer from the stored policy.
Existing brush IDs retain their recorded dependency. Fill background still
uses the captured background colour. This change was traced through the
painter and importer without a GPU run or a pixel comparison.

### Masked Wash and the parent clock (#872, static review)

Sketch and Spray enable incremental painting only for Build-up. The freehand
strategy creates the masking renderer for indirect painting, and the host
reads `PaintOpSettings/isAirbrushing`. A saved `AirbrushOption/isAirbrushing`
alone does not schedule a masked stroke. The importer resolves repeated mask
properties in document order and reads the final QString or QByteArray with
Qt boolean semantics. It gives the child its own brush definition and settings.
[Krita freehand stroke](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/ui/tool/strokes/kis_painter_based_stroke_strategy.cpp#L315-L335)

A stationary-enabled root stores the host clock in v195 and retains the v190
independent child, its separate spacing and accumulated GrayA surface. The
family composite stays on the parent. Untimed masked strokes use v194. An
explicit import policy that disables host timing rejects the timed mask.
This extension was reviewed through import and replay code. The earlier GPU
results above cover the untimed path.
