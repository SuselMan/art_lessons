# Hatching texture: Krita semantics and the Grafetto loss

Issue: #872, item «Подтверждённая потеря текстуры Hatching» → *Texture в Hatching*.
Status: **investigated, not implemented.** The loss is confirmed and reproduced;
the fix is not written, because it crosses `packages/shared` (manager-owned) and
the engine side cannot be exercised in this worktree (no `node_modules`).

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

## Where Grafetto loses it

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

`scripts/brush-import/test_krita_hatching_texture.py` (added with this change)
builds a synthetic Hatching KPP with an embedded 8×8 PNG texture and imports it:

```
descriptor keys : ['behavior', ..., 'hatching', 'id', 'model', ...]
has texture     : False
has hatching    : True
compatibility   :
    texture | approximate | Native alpha-operation parameters and grid retained; ...
```

The note says the texture is retained; the descriptor has none. The two
`expectedFailure` tests in that file pin the desired contract; the third test is
the control (a Hatching KPP without a texture must stay untouched).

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
in the same world space as `hatchingPlane`, not in stamp space.

The second trap is version numbering: the generic importer bumps the descriptor
version for non-multiply texture modes (`d['version']=max(d['version'],75)`),
which would collide with the Hatching family's own version ladder
(47 / 94 / 204) that `convert.py` gates on.

## Minimal change set

1. **Importer** (`scripts/brush-import/krita_hatching.py`)
   - stop popping `texture` (line 38);
   - decide the version marker for a textured Hatching descriptor, or carry the
     texture inside the family instead of the root `texture` field;
   - restrict `Texture/Pattern/TexturingMode` to the modes the engine will
     actually implement for Hatching, and reject the rest explicitly rather than
     dropping them silently;
   - remove the misleading "retained" note when the field is not kept.
2. **Descriptor scope** (`packages/shared/src/brushHatching.ts`) — admit the
   texture for Hatching, with the same exclusions the other families use.
   *This file is manager-owned; the agent must not edit it.*
3. **Engine** — request the canvas-anchored texture resource for the Hatching
   painter (`apps/web/src/engine/src/dabs/BrushPreparation.ts` prepares resources
   per painter), bind it, and multiply the hatch coverage by it in
   `apps/web/src/engine/src/raster/brushHatchingShader.ts`.
4. **Tests** — the Python profiling test above, a shared scope test, and an
   engine test that a texture dark enough to zero removes the hatch lines and
   that `strength` scales it.

## Verification gaps

- The engine side was not exercised: this worktree has no `node_modules` and no
  `pnpm`, so neither `vitest` nor `typecheck` can run here.
- No native Krita dab was compared; the semantics above come from reading the
  pinned source, not from a stroke-level diff.
- Wash (`PaintOpAction=2`) and replay of a textured Hatching stroke are untested —
  both are open items in #872 independently of the texture loss.
