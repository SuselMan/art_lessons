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


## Spray geometry revision 3

New imports use the zero defaults from `KisSprayOpOptionData::read` for diameter,
aspect, scale, spacing and population. Shape dimensions come from Qt integers.
The native spacing coefficient is stored in full. At LOD 0 Krita uses one pixel
for a diameter up to 2, otherwise half the diameter times the coefficient.
The native area radius separately uses integer division by two before the Size
sensor. Centre jitter, density and background retain that radius when scale is
zero. Proportional shape dimensions use successive QSize rounding.

For angular and polar radial curves the importer repeats the same source
spline independently on each axis. Radial curve density includes the factor
2x. The integration grid follows the pinned point-count and repeat formula.
Gaussian and cluster samplers use their native domains. A zero repeat or
zero-mass distribution suppresses the entire request, including background.
The portable curve compiler samples the spline at 4097 points and packs 257
inverse quantiles to U16. This bounds replay storage and introduces interpolation
error, particularly across disconnected probability intervals. The importer
accepts repeats through 32 (the pinned UI offers 1–10). Existing limits of 1024
explicit particles and 4096 expanded particles per request still apply.

The historical GPU evidence above covers revisions 1 and 2. Revision 3 was
reviewed against Krita `bd6e8d0` and the import, authoring and replay code.
GPU/native image comparison remains outstanding.
