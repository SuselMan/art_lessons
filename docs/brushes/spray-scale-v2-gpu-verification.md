# Spray scale v2: browser GPU check, 2026-11-24

Chromium with ANGLE/SwiftShader rendered the same recorded dab with two
synthetic, unmasked Spray descriptors. Both use root revision 43, diameter
100, Spray/scale 2, fixed seed and 90 particles; the changed rendering field
is `spray.version` (1 versus 2). Each root also has a different registry id.

| Measurement | v1 | v2 |
| --- | ---: | ---: |
| Changed pixels relative to paper | 2538 | 2393 |
| Sum of maximum RGB differences from paper | 344379 | 334515 |
| Ink bounding box, inclusive | (93,78)–(443,443) | (173,166)–(351,351) |
| Replay differing pixels | 0 | 0 |
| Undo operation / ink remaining | stroke / 0 | stroke / 0 |

The two outputs differ at 4655 pixels (maximum channel difference 212).
The observed narrower v2 footprint is consistent with applying scale once to
particle offsets. This test does not independently establish the exact
geometry, density, jitter or background: the corresponding CPU checks cover
the numeric formulas. It does not compare with Krita, a physical GPU, a real
imported preset, live input, networking or a combination sweep.

The reproducible harness is `e2e/sprayScaleV2GPUQA.ts`. It uses one
fixed recorded dab and the regular engine export; the page was loaded from
an isolated local frontend and backend with a disposable PostgreSQL instance.
No page errors or scenario failures were reported.
