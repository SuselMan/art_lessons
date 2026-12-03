# Krita brush regression checks

The fixtures for the pinned RGBA8 release cover distinct execution paths. Import tests author small KPPs in temporary directories. Browser tests use the published brush descriptor and a controlled canvas or an instrumented WebGL backend. Recorded Krita and real WebGL strokes complement these tests.

| Mechanism | Reproducible tests and paired captures |
| --- | --- |
| Resources and admission | `test_krita_resource_references179.py`, `test_texture_resources872.py`, `test_pattern_bundle_bmp872.py` and `test_captured_svg.py`. Authored missing-resource Pixel triplet and format details in the [resource matrix](krita-resource-format-matrix.md). |
| Pen input, spacing and tips | `test_krita_rotation.py`, `test_krita_tilt215.py`, `test_pixel_text_tip872.py`, `index.kritaSpacing.test.ts`, `gihFrameGeometry.test.ts` and `BrushPainter.gihRandom234.test.ts`. Native and browser presets in the [Pixel matrix](krita-pixel-stroke-matrix.md) and [GIH progression](krita-stroke-comparison-872.md). |
| Pixel color sources, textures and nested masks | `brushColorSource290.test.ts`, `BrushPainter.textureLightnessWash171.test.ts`, `test_texture_modes872.py`, `test_pixel_null_texture872.py` and `BrushPainter.independentMask190.test.ts`. The Total Random regression checks the texture binding across consecutive Wash dabs. |
| Compositing | `BrushBehaviorPainter.extendedBlend.test.ts` and the HSL, HSI and HSY GPU tests. The added Destination In and Destination Atop cases cover the transparent part of automatic tips in Build-up and Wash. Both fail against the parent of the bounds fix. Native witnesses in the [Mix](krita-mix-rgba8.md) and [Lighten](krita-lighten-rgba8.md) comparisons. |
| Canvas effects and source ownership | `test_krita_filter.py`, `test_krita_deform.py`, `FilterUnsharp159.prestate.test.ts`, `SmudgePainter.Deform145.test.ts` and `index.cloneProjection149.test.ts`. The Deform suite uses the current imprint owner to verify prefix binding and release. |
| Engine timing and paint | `test_deform_timer160.py`, `test_mypaint_sampling257.py`, `test_krita_mypaint.py`, `DabSystem.rate164165.test.ts`, and `SmudgePainter.foregroundStrategies.test.ts`. Paired cases in the [engine matrix](krita-engine-stroke-matrix.md) and [Color Smudge and Bristle](krita-smudge-bristle-strokes.md) captures. |
| Rare resource and brush combinations | Exact source KPPs, hashes and measurements in the [Deevad and Nylnook comparison](krita-rare-bundle-strokes.md). |

Run import modules with `python3 -m unittest` from `scripts/brush-import` and selected Web tests with `pnpm exec vitest run <paths>` from the workspace root. Results here cover representative mechanisms. The complete local and CI run and residual differences between paired strokes have separate checklist rows.
