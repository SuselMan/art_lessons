# Krita Pixel strokes in RGBA8

Thirteen authored KPPs ran in the pinned Krita 6.0.4.1 Linux build and Grafetto's Chromium/WebGL path. Each used a dot, pressure-varying paths and crossing strokes. Both received the same coordinates, pressure and foreground. The tilt case varies horizontal tilt and fixes vertical tilt at 35°. Drawing Angle follows the path direction. Spacing ran at 25% by default and at 125% in the wide-step preset.

Counted changed pixels using a threshold of three per premultiplied RGBA channel. The eraser used the same seeded surface in each app. The other cases started transparent.

| Preset | Krita | Grafetto | Common |
| --- | ---: | ---: | ---: |
| SVG mask | 13,839 | 15,366 | 13,712 |
| PNG brush with original colors | 19,791 | 19,591 | 19,104 |
| Text pipe | 16,324 | 16,034 | 15,387 |
| Erase | 10,484 | 11,162 | 10,092 |
| Foreground | 11,150 | 11,864 | 10,737 |
| Gradient | 11,145 | 11,864 | 10,731 |
| Uniform Random | 11,148 | 11,864 | 10,735 |
| Total Random | 11,150 | 11,864 | 10,737 |
| Pattern | 11,148 | 11,864 | 10,735 |
| Locked Pattern | 11,148 | 11,864 | 10,735 |
| Tilt Direction rotation | 11,549 | 12,395 | 11,013 |
| Drawing Angle rotation | 10,798 | 11,430 | 10,312 |
| Wide spacing | 4,802 | 7,404 | 4,461 |

Total Random produced zero changed pixels in Grafetto before the fix. Wash feedback copied into a texture while the color source sampler's texture unit was active, replacing its binding. The coverage and ceiling copies now use the coverage unit. The same authored brush produced a visible randomized stroke after the fix.

The gradient and pattern runs use different explicit browser and native canvas resources. These checks cover resource capture and rendering. Palette values and random seeds differ. Rotation and text demonstrate their own execution paths, with coverage differences recorded above. Wide spacing leaves gaps in both applications and has the largest relative footprint difference in the matrix.

The GIH frame selectors and paired masking brush cases are in [Krita stroke comparisons](krita-stroke-comparison-872.md). That matrix also records procedural and GBR dual-mask Multiply and Subtract, including a texture in the child brush. Linked and missing pattern behavior is covered in the [resource matrix](krita-resource-format-matrix.md).

The original KPPs, pen inputs, native RGBA, browser PNGs and captured operations are stored under `~/.local/share/grafetto/issue-872/pixel-strokes/`.
