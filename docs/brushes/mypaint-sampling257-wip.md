# MyPaint Krita sampling: WIP

This branch is a research prototype, not an enabled brush profile. Imports
continue to use the historical sampler and report its approximation; portable
and shared validators reject version 257. The two draft painter tests are
intentionally skipped until its resource bound is independently proven.

The experimental WASM oracle follows the pinned Krita rectangular sample and
Qt5 float32 weight rounding. It flushes the requested tiled-surface page before
reading it. Tests cover the unusual outside-circle corner weight, partial and
zero alpha, page crossings, and queued dabs. Krita mixes straight U8 pixels;
Grafetto has premultiplied Q15 pixels, so lost straight RGB and rounding cannot
be recovered. Native color space and final raster remain approximate.

The draft activation limits brush radius to 64 px and excludes radius mappings,
random/speed offsets, tracking noise and smoothing, smudge radius dynamics and
smudge-transparency dynamics. It derives a conservative rectangle around the
previous and current inputs, with a 68 px margin, rejects more than 512 pages,
and reserves those pages before creating brush state. This is not yet a proof:
verify every libmypaint path that can move a dab or enlarge its sample, prior
state and finish behavior, sampler overflow and allocation failures, and that
the reserved rectangle covers all actual requests for the entire batch. A
conservative rejection can also reject a diagonal path that actually fits.

Before enabling, independently verify full source-to-runtime scope, replay and
packet boundaries, queue/lease failure atomicity, unsupported settings and
native output. The experimental exports and descriptor draft are not a stable
wire or API contract.
