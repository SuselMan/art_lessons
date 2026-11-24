# Hatching texture: Krita semantics and the Grafetto loss

Issue: #872, item «Подтверждённая потеря текстуры Hatching» → *Texture в Hatching*.
Status: **implemented, compatibility `approximate`** (branch
`agents/872-hatching-texture`). The texture survives the import, the shared scope
admits it for the Hatching family, and the engine applies it as a clip on the
hatch coverage. The `hatchingTexture` note reports `approximate`, not
`supported`: no native Krita dab and no GPU-side comparison was run, so a
native-equivalence claim would be unjustified.
Pinned Krita: `bd6e8d061d2f0388c5b10278786cf0fe62e3135f`.

## What Krita actually does

1. The generic brush-based paintop hands the texture to the **dab cache**, not to
   the family code — `plugins/paintops/libpaintop/kis_brush_based_paintop.cpp:107`:

   ```cpp
   m_dabCache->setTexturePostprocessing(&m_textureOption);
   ```

2. The Hatching paintop fetches its mask dab from that same cache —
   `plugins/paintops/hatching/kis_hatching_paintop.cpp:100`:

   ```cpp
   KisFixedPaintDeviceSP maskDab = m_dabCache->fetchDab(cs, color, info.pos(), shape, info, 1.0, &dstRect);
   ```

   So the dab that comes back already carries the texture modulation.

3. The hatch lines are drawn into a *separate* device (`m_hatchedDab`, pre-filled
   with the background colour when `useOpaqueBackground`), and composited with
   the textured dab as the fixed selection —
   `plugins/paintops/hatching/kis_hatching_paintop.cpp:166`:

   ```cpp
   painter()->bitBltWithFixedSelection(x, y, m_hatchedDab, maskDab, sw, sh);
   ```

4. The texture additionally forces `needSeparateOriginal`
   (`kis_dab_cache_base.cpp:142-145, 286`), i.e. Krita keeps the *untextured* dab
   alpha for the composite restore path.

### Semantics that follow

- The texture is a **clip**, not a pigment effect: final coverage is
  `hatch_line_coverage × textured_dab_alpha`. The lines fade out where the
  texture is dark; the pigment colour is untouched.
- The texture is **canvas-anchored**: it is rasterised in device space
  (`KisTextureMaskInfo`), so it does not follow the brush and it does **not**
  scale with the brush size (the dab is scaled by `KisLodTransform::lodToScale`,
  the texture is not).
- The texture applies to the whole dab shape, so for Hatching it is equivalent to
  multiplying the hatch coverage by the texture value.

## Where the loss was

Historical: this section describes the pre-change state, so its line numbers
refer to `krita_hatching.py` and `brushHatching.ts` *before* this branch.
Three independent places, all confirmed by reading the code:

1. **Importer drops the field.** The generic texture block in
   `scripts/brush-import/krita_import.py:1452-1530` builds `d['texture']`
   (id, strength, periodPx, patternSize, application, offset) and emits its
   compatibility notes. `scripts/brush-import/krita_hatching.py:38` then deletes it:

   ```python
   for key in ('scatter','texture','wet'):d.pop(key,None)
   ```

   The notes survive — which is why the import report claims the texture is
   retained while the descriptor has none.

2. **The importer also disables the material modes.**
   `scripts/brush-import/krita_hatching.py:32` calls
   `preset(..., _allow_texture_material=False, ...)`, so
   `Texture/Pattern/TexturingMode` 2/3 (Lightness/Gradient, which need a
   compiled alpha asset) are never built for Hatching at all.

3. **The descriptor scope rejects it.** `packages/shared/src/brushHatching.ts:31`
   rejects any Hatching descriptor that carries a root `texture` field, so even
   a fixed importer would be refused at admission.

4. **The engine cannot apply it.** The Hatching stamp shader
   (`apps/web/src/engine/src/raster/brushHatchingShader.ts`) computes only the
   hatch coverage and the opaque background; the uniform list it is built with
   (`apps/web/src/engine/src/dabs/BrushBehaviorPainter.ts:107`) contains no
   texture sampler.

### Reproduction

`scripts/brush-import/test_krita_hatching_texture.py` builds a synthetic Hatching
KPP with an embedded 8×8 PNG texture and imports it. Before the fix it printed:

```
descriptor keys : ['behavior', ..., 'hatching', 'id', 'model', ...]
has texture     : False
has hatching    : True
compatibility   :
    texture | approximate | Native alpha-operation parameters and grid retained; ...
```

The note said the texture was retained; the descriptor had none. The file used
to carry two `expectedFailure` tests for that mismatch and one control (a
Hatching KPP without a texture must stay untouched).

After the fix the same file pins the *fixed* contract with plain assertions —
the texture survives, the unsupported modes are refused explicitly, and the
`hatchingTexture` note reports `approximate` and names what was not compared.
The control test is still there.

## Mapping to Grafetto, and the trap

Grafetto's Hatching is a world-anchored infinite-line pattern
(`apps/web/src/engine/src/presets/brushHatching.ts`, `hatchingPlane`) rasterised
per pixel and clipped by the procedural tip mask in the shader (`shape *= hatch`).
The tip mask plays exactly the role of Krita's textured dab. So the
Krita-equivalent mapping is one term:

```
shape *= hatch * textureValue        // textureValue ∈ [0,1], canvas/world space
```

**The trap:** implementing the texture as a *pigment* modulation (darkening the
lines) instead of a *clip* would look plausible and would not match Krita.
The texture must scale the coverage of the hatch lines, and it must be sampled
in the same tile space as `hatchingPlane` — the hatch plane is built from the
tile world origin and evaluated at the fragment's device pixel, so the texture
has to follow it, not the stamp space.

The second trap is version numbering: the generic importer bumps the descriptor
version for non-multiply texture modes (`d['version']=max(d['version'],75)`),
which would collide with the Hatching family's own version ladder
(47 / 94 / 204) that `convert.py` gates on.

## The change set as implemented

1. **Importer** (`scripts/brush-import/krita_hatching.py`)
   - `texture` is no longer popped; the family keeps the generic texture field,
     so the descriptor version stays inside the Hatching ladder (47 / 67 / 94)
     and never collides with the generic bump to 75.
   - `Texture/Pattern/TexturingMode` is restricted to the native Multiply (0)
     and Subtract (1) alpha operations — the two modes the engine implements as
     a coverage clip. Every other mode (2/3 Lightness/Gradient material, 4…11
     extended alpha operations) is now **refused explicitly** instead of being
     dropped silently; `Texture/Pattern/AutoInvertOnErase` is refused too,
     because the paired erase texture needs the generic revision 77 marker.
   - Hatching mask noise (revision 204) and a texture cannot be combined: the
     204 scope forbids a root texture, so the importer refuses the pair.
   - A `hatchingTexture` compatibility note states the clip semantics and
     reports `approximate`: it names what was *not* compared (native phase and
     offset rules, runtime filtering, byte quantization) instead of claiming
     native equivalence.
2. **Descriptor scope** (`packages/shared/src/brushHatching.ts`) — the family
   admits a root texture with the same exclusions the other families use: the
   material models and the erase pair stay closed, and only the
   `multiply`/`subtract` alpha operations are allowed.
3. **Engine** — no new shader branch was needed: the Hatching stamp program is
   built from the same `BRUSH_STAMP_FRAG` template as every other stamp, and
   its texture block runs *before* the hatch multiplication, so the coverage
   ends up as `tip × texture × hatch` — the same functional shape as Krita's
   `hatch_line_coverage × textured_dab_alpha`. The pigment is untouched.
   The texture is sampled through `u_textureApplication`/`u_textureMapping`:
   the grid is looked up at the fragment's device pixel, with the phase being
   the tile world origin reduced modulo the tile period, so the pattern neither
   follows the brush nor scales with the brush size. This is a functional
   correspondence read from the code, not a measured match to native output.
4. **Tests** — `scripts/brush-import/test_krita_hatching_texture.py` (import
   keeps the texture, refuses the unsupported modes, keeps the note honest),
   `packages/shared/src/brushes.hatchingTexture.test.ts` (scope) and
   `apps/web/src/engine/src/raster/brushHatchingTexture.test.ts` (the clip
   reaches the coverage, not the pigment; the pattern is canvas-anchored).

## Verification gaps

These are the reasons the `hatchingTexture` note reports `approximate` and not
`supported`.

- The Python tests run green on this branch (Pillow in a local venv):

  ```
  ~/.local/share/grafetto/brush-import-python/bin/python -m unittest \
      test_krita_hatching test_krita_hatching_mirror test_krita_hatching_texture
  ```

  21 tests, all passing. The TS side ran with the repository-root `vitest`
  against this worktree.
- **No native Krita dab was compared.** The semantics above come from reading
  the pinned source, not from a stroke-level diff.
- **No GPU-side comparison was run.** The engine side is verified by unit tests
  over the shader source and the texture-mapping helper, not by comparing
  rendered output against native Krita.
- Consequently the native phase and offset rules, the runtime texture filtering
  and the byte quantization are explicitly **not claimed**; only the functional
  clip semantics are.
- Wash (`PaintOpAction=2`) and replay of a textured Hatching stroke are untested —
  both are open items in #872 independently of the texture loss.
- Hatching mask noise (revision 204) combined with a texture stays refused; it
  needs its own scope decision before it can be admitted.

