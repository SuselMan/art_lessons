# Thin Pixel auto-mask geometry (#872)

Root Pixel standard ellipse and rectangle masks with a generator ratio in
[0.01, 0.0625) use descriptor 277. Both the original ratio and its reciprocal
are retained. Multiplication by the original ratio matters immediately before
integer truncation. Historical 233 descriptors continue to consume their
recorded dab dimensions and have no source-size requirement.

Krita bd6e8d061d2f0388c5b10278786cf0fe62e3135f uses two sizes for these tips.

* KisMaskGenerator::width/height in libs/image/kis_base_mask_generator.cpp
  return the floating diameter and diameter times ratio for two spikes.
  These dimensions determine the procedural mask under the Size response.
* KisAutoBrush constructs its brush resource using qint32 width/height setters
  after applying a one-pixel minimum. Its second allocation maps that integer
  rectangle at identity, before setAngle. KisBrushOp::paintAt rejects a request
  if either constructor dimension times the painting scale is strictly below
  0.01. For diameter 20.9, ratio 0.01 and scale 0.01 the 20-by-1 resource
  passes, and the mask has floating dimensions 0.209 by 0.00209.
* KisBrushBasedPaintOp::effectiveSpacing obtains characteristicSize from the
  rotated constructor rectangle. In this fixed-angle scope the extra option
  rotation is zero. Fixed spacing scales the resulting axes linearly. Automatic
  spacing takes the square root above one pixel and Grafetto uses document LOD 0.
  A rejected paint request uses the distance sampler's half-pixel floor.

The source operands are captured by DabSystem in the existing two-double packed
size/response fields. Preview forks copy the capture setting. Operation decoding
and renderer admission validate the pair for 277, including the stroke endpoint.
Both procedural geometry and rotated tile bounds use the floating paint size.
The existing GPU standard mask evaluates the ellipse/rectangle using its scalar
sampling profile. Krita dab-cache placement and SIMD/U8 pixel identity have not
been compared. Other engines, resource tips, more than two spikes, mask children,
and other rendering policies are outside this root Pixel contract.

The shared auto-brush importer also preserves the ratio when an engine owns
its own descriptor version. Procedural Sketch uses it for mask selection,
Bristle uses it while constructing the initial hair mask, and Hatching,
Tangent geometry 206, independent masks and Pixel composite profiles retain
the ratio in the portable tip. The replay stamp retains aspects up to 100 for
these newly admitted thin profiles. Their engine-specific spacing, masking,
shape selection and compositing restrictions still apply. Ordinary Pixel stamp contracts, including closed composites and generated
bitmap fallbacks, capture the same diameter/response pair as 277. Independent
child samples compute their pair from the child's own diameter and response.
The spiked constructor uses a square bounding box. Specialized paintops retain
their own sampling and spacing paths. Historical 233 retains its original
replay.
