# IMAGESTAMP erase: review candidate

Do not merge until independent review. This candidate admits only static PNG
RGB/RGBA8 native IMAGE in untimed unmasked root Pixel BuildUp, retaining all
RGB/alpha planes. Opaque all-gray PNG is MASK and does not enter this path.
Alpha-zero RGB participates in native `allGray` classification, as in the local
Qt5 probe; PNG RGB tRNS is not necessarily opaque.

Pinned `KisPaintOpSettings::effectivePaintOpCompositeOp` uses EraserMode to
override CompositeOp. The candidate restricts the accepted source values and
preserves an approximate compatibility notice; the separate `Krita/erase`
field alone is not established as native authority and is not admitted here.
`KisBrush::paintDevice` builds a transformed full-colour dab. Pinned
`KoCompositeOpErase` consumes source alpha, mask and opacity, not RGB. The
runtime binds the versioned descriptor and active erase for each gesture.

An isolated Chromium/SwiftShader probe before activation changed pixels when
applying this eraser, produced identical split/single replay and identical
output after exchanging source RGB while retaining alpha. It is a synthetic
experiment with temporarily removed gates, not native pixel equivalence; run
it again against the final candidate. UI locked settings, native color-space
rounding, broad GPU, undo/context restoration, dynamic/dual/timer and other
resource formats remain unverified.
