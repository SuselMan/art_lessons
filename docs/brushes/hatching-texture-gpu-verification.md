# Hatching texture: GPU verification of the candidate

Issue: #872, item «Подтверждённая потеря текстуры Hatching» → *Texture в Hatching*.
Branch: `agents/872-hatching-gpu` (from `cbf5f76b3`).
Status: **a single Chromium/SwiftShader run passed** after correcting the fixture
asset identifier and the hard-Multiply strength expectation. This is not a native
Krita comparison or a physical-GPU test. The compatibility note remains
`approximate`; see
[hatching-texture-krita-semantics.md](./hatching-texture-krita-semantics.md).

## What is checked

| # | Claim | How | Where |
| --- | --- | --- | --- |
| 1 | The texture reaches the GPU as a **coverage clip**, not a pigment effect | The dab painter must push the native Multiply application `[1, 0, w, h]` and the canvas-anchored phase to `u_textureApplication` / `u_textureMapping`, and the strength to `u_texStrength` | `apps/web/src/engine/index.hatchingTextureCoverage.test.ts` |
| 2 | The untextured control is really untextured | The same brush without `texture` must carry `[0, 0, 1, 1]` and strength `0` | same file |
| 3 | The descriptor stays inside the shared Hatching contract | `isHatchingDescriptor` accepts both the textured and the control descriptor | same file |
| 4 | The texture **clips** the coverage on real pixels | A textured brush and an otherwise identical control are painted with the same dabs; the textured one must carry less ink | `e2e/hatchingTextureGPUQA.ts` |
| 5 | The native strength is honoured | 0.25 / 0.5 / 1.0 must produce a strictly decreasing amount of ink | same |
| 6 | The phase belongs to the **canvas**, not the dab | The tile repeats every 8 canvas pixels, so the same stroke painted one period to the right must be pixel-identical; a half-period shift must differ | same |
| 7 | The textured path survives a **replay** | The same operations replayed into a fresh engine must give identical pixels | same |
| 8 | The textured stroke is **undoable** | The engine-level undo must remove the ink | same |

The synthetic brush is the one the importer emits for a Hatching brush that
carries a texture (`scripts/brush-import/krita_hatching.py` keeps the generic
texture and rewrites the paintop to `paintbrush`): a `stamp` model brush with a
`hatching` block, `paperInteraction: 0`, `accumulation: 'directOver'`, and a
texture with `application.mode: 'multiply'`, `soft: false`, `periodPx`,
`patternSize` and `strength`. The tile itself is the checked-in fixture
`e2e/fixtures/hatchingTexturePattern.json` (8×8 diagonal stripes, 235 = open,
45 = closed), so the unit run and the GPU run read the same pattern.

The hatch angle is `0` in the GPU run on purpose: horizontal hatch lines make the
hatch pattern invariant under a horizontal shift, so the *only* thing a shift
can change is the texture phase — which is exactly claim 6.

## Commands

### 1. The part that runs without a browser (executed here, green)

```
npx vitest run apps/web/src/engine/index.hatchingTextureCoverage.test.ts
```

Proves: the importer-shaped textured Hatching descriptor is admitted by the
shared contract (`isHatchingDescriptor`), and the dab painter really pushes the
native Multiply application, the tile size, the canvas-anchored phase and the
native strength to the GPU — and that the untextured control pushes neither.

```
npx vitest run apps/web/src/engine/index.hatchingTextureCoverage.test.ts \
  apps/web/src/engine/src/raster/brushHatchingTexture.test.ts \
  apps/web/src/engine/src/presets/brushHatching.test.ts \
  apps/web/src/engine/src/dabs/BrushPainter.hatchingNoise204.test.ts
```

Result in this worktree: **4 files, 14 tests, all passed**.

### 2. The GPU part (executed 24 November 2026)

```
# terminal 1 — the dev server the QA script talks to
pnpm --filter @grafetto/web dev --host --port 5386

# terminal 2 — the GPU run
QA_URL=http://127.0.0.1:5386 QA_OUTPUT=/tmp/hatching-qa npx tsx e2e/hatchingTextureGPUQA.ts
```

Proves, on real WebGL pixels (Chromium + SwiftShader, the same launch flags as
`e2e/brushBehaviorGPUQA.ts`): the texture clips the coverage against the
control, the strength ramp is monotonic, the phase follows the canvas and
is closer after a full-period shift than a half-period shift, a replay is pixel-identical, and the textured
stroke can be undone. The report is written to `$QA_OUTPUT/report.json`.

The script is self-contained: it installs the synthetic brush library and the
texture pixels inside the page, so no `.kpp` file and no Krita are needed.

### 3. Static checks (run here, green)

```
npx tsc --noEmit -p tsconfig.e2e.json   # the QA script and its fixture module
npx vitest run                          # the whole unit suite
```

## Notes for whoever runs the GPU part

- The undo check uses the **engine-level** undo (`PencilEngine.undo()`). The
  room-level undo travels the same operation log, but the room path needs a
  live server and a room, which this task forbade.
- If claim 6 fails, the likely cause is the phase source
  (`brushTextureApplication` reduces the tile origin modulo the period) rather
  than the hatch geometry — the hatch angle is fixed to `0` for that check.
- The mock WebGL harness had no `blendColor`, which the Hatching program calls;
  it was added as a recorded, ignored call
  (`apps/web/src/engine/testing/mockGL.ts`), because without it the hatching
  path cannot be exercised in the unit harness at all.

## Observed result on Chromium / SwiftShader

The corrected harness exited 0. Ink totals were 542325 for the untextured control and 152060 / 256082 / 373234 at hard Multiply strengths 0.25 / 0.5 / 1.0. The full-period translation differed at 35449 pixels (maximum channel delta 18); the half-period translation differed at 35655 pixels (maximum 204). These are not pixel-identical results. Replay had zero differing pixels; undo removed the stroke. No comparison with native Krita, physical GPU, room peer or re-entry was performed.
