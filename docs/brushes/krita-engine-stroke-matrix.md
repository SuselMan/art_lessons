# Krita stroke matrix for the remaining engines

The pinned Krita 6.0.4.1 RGBA8 build and Grafetto in Chromium/WebGL imported
the same KPP presets. The input includes a short stroke, a long pressure ramp,
crossing strokes, and a stationary press of about 180 ms. The cells show
nontransparent pixels in the corresponding crop, Krita / Grafetto. Some
wide strokes extend outside their crop. The counts measure coverage.

| Engine and preset | Short | Long | Crossing | Stationary |
| --- | ---: | ---: | ---: | ---: |
| gridbrush | 1376/1992 | 7599/7354 | 3850/3543 | 1376/1328 |
| hatchingbrush | 2/4 | 0/0 | 21/47 | 0/0 |
| curvebrush | 0/0 | 760/760 | 970/900 | 0/0 |
| sketchbrush | 27/27 | 190/190 | 176/178 | 1/1 |
| spraybrush | 5540/5509 | 9478/9483 | 4950/4950 | 2087/1983 |
| particlebrush | 4/4 | 515/374 | 317/324 | 3/2 |
| experimentbrush | 21/0 | 0/0 | 0/0 | 0/0 |
| roundmarker | 2390/2392 | 7030/7220 | 4813/4774 | 1396/1396 |
| tangentnormal | 7/26 | 0/0 | 112/212 | 0/0 |
| mypaintbrush | 913/927 | 4568/4599 | 3663/3662 | 0/0 |
| dynabrush | —/632 | —/6923 | —/4658 | —/0 |
| hatchingbrush-wide | 60/142 | 642/666 | 523/531 | 60/60 |
| sketchbrush-wide | 28/27 | 190/190 | 207/200 | 1/1 |
| tangentnormal-wide | 893/1026 | 4494/4652 | 3632/3674 | 448/448 |
| experimentbrush-shaped | 218/193 | 2172/1960 | 558/450 | 0/0 |

The wide Hatching and Tangent Normal presets exercise visible coverage in
both applications. The wider Sketch preset exercises its simple mode.
Experiment needs area to paint a polygon. Its shallow path produced a small
native mark and an empty Grafetto result. The shaped path produced filled
polygons in both. Particle also shows a coverage difference in the long
stroke. The matrix records those differences for the stroke likeness check.

Legacy Dyna is absent from the pinned build. Its table row is from Grafetto.
The earlier comparison against the historical Krita source is documented in
[krita-dyna-second-circle-872.md](krita-dyna-second-circle-872.md). Replay and
undo were verified in [dyna-two-circles-gpu-verification.md](dyna-two-circles-gpu-verification.md).
