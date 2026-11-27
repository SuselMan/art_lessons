# IMAGESTAMP erase: private prototype

Do not integrate this WIP yet. Public KPP import never enables the private
context; portable profile, TS library and direct painter reject version 262.
The prototype retains the full RGB/alpha source planes, including when erase
is selected; it is restricted to static PNG RGB/RGBA8 native IMAGE, an
untimed unmasked root Pixel and ordinary BuildUp. Opaque all-gray PNG is MASK
and does not enter this path. Alpha-zero RGB is considered by the native
`allGray` classification, as in the local Qt5 probe.

Pinned `KisPaintOpSettings::effectivePaintOpCompositeOp` uses EraserMode to
override CompositeOp. Its EraserMode uses locked-property proxy and Qt bool;
this prototype accepts canonical true/false and erase CompositeOp only. The
separate `Krita/erase` field alone has not been established as native authority.
`KisBrush::paintDevice` builds the transformed full-colour dab, while
`KoCompositeOpErase` consumes its source alpha, mask and opacity; it does not
use source RGB in its final alpha operation. RGB is retained to avoid losing
information if the tool state changes. PNG RGB tRNS is not necessarily opaque.

No runtime admission, GPU verification, native-pixel comparison, source UI
locked-state behavior, replay or dynamic/dual/timer/other-format support is
claimed. The original import remains unchanged outside the private context.

A mock-GL route test with existing version84 confirms the retained RGBA upload,
original-alpha shader and erase uniform are selected together. It does not
establish actual GPU pixel values. On direct invocation the composition uniform
is read from descriptor `behavior.erase`, while `effectiveErase` is also passed
separately to the painter. Admission must require these to agree and bind the
same descriptor and erase mode for the full gesture before the 262 gate opens.
