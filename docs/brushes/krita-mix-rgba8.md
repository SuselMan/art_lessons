# Krita Mix mode stroke checks

These checks use the pinned Linux build from
[krita-compatibility.md](krita-compatibility.md). Each authored KPP was opened
in Krita and imported through Grafetto's normal loader. A tablet tap with full
pressure and stroke opacity 0.6 applied an automatic 24 px mask over the same
coloured RGBA8 layer. WebGL output was exported from Chromium and checked
against the pixels of the painted layer in Krita.

The 19 cases covered Normal, Allanon, Grain Extract, Geometric Mean, Parallel,
Interpolation 2×, Penumbra D, Gamma 2.2 Lambert, Hard Overlay, Hard Mix Softer
Photoshop, Destination In, Destination Atop, Behind, Greater, Alpha Darken,
Marker, Erase and the two HDR identifiers. All 38 Build-up and Wash outputs
agreed within one byte per channel at the three interior sample locations.
Hard Mix HDR and Hard Overlay HDR followed Normal in this RGBA8 build.

Destination In and Destination Atop also affect transparent source pixels
inside the composited dab. Krita's 24 px circular mask affected a 48×48
rectangle in Build-up. An 18 px mask affected 36×36 and a 40 px mask 80×80.
Rectangle and ellipse tips with a 2:1 aspect agreed on the larger rotated
destination rectangle in Krita, while keeping their different mask coverage.
Grafetto uses the larger region only for these two operators with automatic
tips. For Wash it composites the resulting 64×64 temporary device cells,
including the next cell when the larger rectangle crosses its boundary. The
repeat captures agreed on both the Build-up extent (after translating the
native event origin by one pixel on both axes) and the Wash cell extent.
Krita can retain hidden RGB at zero alpha and the WebGL export clears it.

The samples cover the ordinary Pixel paths and a representative subset of
composites. Their interior-pixel tolerance doesn't establish exact edge
coverage, arbitrary tip and engine combinations, the Hard Alpha Darken
preference, replay or device parity. Captures, authored KPP files and comparison
scripts are stored in the #872 workspace evidence directory `mix-rgba8`.
