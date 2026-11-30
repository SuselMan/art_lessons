# Native Curve pen and history

Krita reads lineWidth and strokeHistorySize as integers, curvesOpacity as a
double, and smoothing and makeConnection as booleans. Their absent values
are zero or false. After trimming its point list the paintop reads first()
whenever its length reaches the requested history. Grafetto rejects missing
or zero history because that would read an empty list. With one history point
the quadratic/cubic controls coincide and only the optional connection can
draw. The bounded window accepts up to 300 points.

Pinned sources at bd6e8d061d2f0388c5b10278786cf0fe62e3135f:
[option reads](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/curvebrush/KisCurveOpOptionData.cpp),
[paintLine](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/curvebrush/kis_curve_paintop.cpp),
[integer size setter](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/curvebrush/kis_curve_paintop_settings.cpp).

Curve trace v3 selects the native zero-width pen for an absent/zero width or
allows single-point history. Existing traces retain their previous rendering.
Source and tool preferences store the real initial zero. The author snapshots
size at stroke start and truncates a resized width to the native integer. In
v3 the positive F32 Dab.size value 0.5 represents zero. The flat size response
and integral positive sizes keep the representation unambiguous. Server,
packed and plain replay use the same request width. The line-width sensor
multiplies the integer before a zero result becomes one target pixel.

BrushBehaviorPainter sends the tile origin to SketchLineBatch.paintCurves.
SketchLineBatch.paint subtracts that origin from world coordinates and sets
u_resolution to the coverage framebuffer dimensions. This makes the width
one texel on the layer in author, preview and replay. Camera zoom is applied
when the layer is displayed. The existing capsule coverage and subdivision
approximate Qt antialiasing and joins. Pixel parity has not been established.

The standalone historical prototype patch predates authored-width capture.
