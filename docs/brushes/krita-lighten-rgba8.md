# Krita Lighten modes on RGBA8

The Krita 6.0.4.1 RGBA8 registry contains 23 operators in the Lighten category.
Grafetto's Pixel importer maps those identities to the corresponding
composites. Krita's `dodge_hdr` and `vivid_light_hdr` are absent from this
color space, so both applications paint them with Normal on an RGBA8 canvas.
The pinned source and the limits of this comparison are recorded in
[krita-compatibility.md](krita-compatibility.md).

The comparison used a 24 px circular Pixel preset, 60% tool opacity and a
colored foreground over a background containing opaque and partially
transparent areas. One row of samples isolates an individual deposit. The
long-stroke comparison also exercises Wash's temporary accumulation and
Build-up's repeated application to the active layer.

All 18 single-deposit samples matched within one RGB level at the center
of the opaque background. This includes both painting actions for Normal,
Screen, Gamma Light, Soft Light IFS, Soft Light Pegtop, P-Norm A and
Luminosity SAI. Both HDR-only IDs produced the same center pixel as Normal
in Krita and in Chromium/WebGL.

For the long tests, the center of opaque Wash samples matched within one
channel level for Normal, Screen, Gamma Light, Soft Light IFS, Soft Light
Pegtop and P-Norm A. A long Build-up stroke produced more overlap in
Grafetto, including with Normal. The exact length and edge coverage of a long
stroke depend on emitted dab positions and raster masks. These differences
are kept with the broader Pixel stroke measurements in #872.

The focused extended-composite renderer suite passed 92 cases. Sixteen
importer cases covered composite IDs, aliases, Qt flags and the RGBA8
fallback. The registration test also checks that In, Out and Bumpmap
retain their dedicated imported operators.
