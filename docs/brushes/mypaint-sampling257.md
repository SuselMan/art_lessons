# Krita MyPaint colour sampling

New root KPP imports and JSON MyPaint brushes in Krita bundles with active
smudge select the rectangular surface sampler. Untimed direct-tilt KPP uses
revision 257. Timed, erasing, and bundle profiles keep their respective input
and erase rules and carry the explicit sampling field. Saved profiles lacking
the field and standalone MyPaint imports use their recorded tiled sampler.

Krita bd6e8d0 MyPaintSurface::getColorImpl uses an integer rectangle centred at
the brush location, the outer-circle test, signed Qt-rounded weights and an
alpha-weighted colour mix. At centre (16, 16), radius 4, the corner at (12, 12)
gets weight 255. Grafetto accumulates the signed weights in 64-bit integers,
using premultiplied Q15 target pixels and returning rounded U8 channel values.
The sampled layer, colour space and quantization can differ from native Krita.

The pinned libmypaint kernel bounds its computed sampling radius at 1000 px.
Before reading a tile, the sampler flushes pending dabs for that tile. A painted
tile is read directly. Other tiles share one read-only 64 × 64 page, independent
of the writable transaction pool. The per-recorded-input quantization point
also applies during replay and stroke completion.
