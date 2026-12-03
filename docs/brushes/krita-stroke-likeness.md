# Representative stroke likeness in Krita 6.0.4.1

The reference build and RGBA8 scope are recorded in [krita-compatibility.md](krita-compatibility.md).

## Short Color Smudge with an empty source

The same 24 px KPP used Modern Color Smudge in Normal mode with 0.15 fixed spacing
and a circular generated tip. The pointer moved horizontally at full pressure in
1 px steps. The first sampled dab sets the pickup position. Legacy brush definitions
double the characteristic size used for spacing while leaving the rendered mask
diameter unchanged. Import now preserves that distinction for an unrotated circular
legacy auto tip. Explicit BrushVersion 2 retains its existing spacing profile.
The adaptive spacing calculation also receives the doubled axes before its square
root. See [KisBrush](https://raw.githubusercontent.com/KDE/krita/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/brush/kis_brush.cpp)
and [KisColorSmudgeOp](https://raw.githubusercontent.com/KDE/krita/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/colorsmudge/kis_colorsmudgeop.cpp).

| Travel in px | Krita | Grafetto before | Grafetto after |
| --- | ---: | ---: | ---: |
| 4–7 | 0 | 448 | 0 |
| 8 | 448 | 544 | 448 |
| 12 | 448 | 616 | 448 |
| 16 | 614 | 712 | 614 |
| 26 | 802 | 976 | 780 |

The counts include pixels with alpha greater than 3. Peak alpha at 26 px converged
from 123 to the native 63. Native position and edge rounding still differ. The
native BrushVersion 2 control reached 448 visible pixels at 5 px, confirming that
the legacy definition accounts for the longer threshold.

The [Pixel](krita-pixel-stroke-matrix.md), [engine](krita-engine-stroke-matrix.md),
[Color Smudge and Bristle](krita-smudge-bristle-strokes.md), and
[rare preset](krita-rare-bundle-strokes.md) comparisons record the remaining
differences in coverage, color, and per-engine rasterization.
