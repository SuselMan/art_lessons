# Round Marker small-size admission: inactive prototype

The helper and its tests are a prototype only. No importer, descriptor, wire
admission, authoring, replay or renderer path uses version 258 here.

Pinned Krita `kis_roundmarkerop.cpp` computes `diameter = baseDiameter * scale`
and returns before updating its previous circle when
`checkSizeTooSmall(scale, diameter, diameter)` sees `scale * diameter < .01`.
The existing renderer drops diameters below .5 after generating behavior stamps.
For example, diameter .1 from base .1 and scale 1 is admitted by Krita; roughly
the same diameter from base 30 and scale .01 is not.

Remaining work before activation:

* Record the actual base size and scale in every authoring dab and endpoint,
  including timed and replay paths. The existing `captureBrushSourceSize`
  truncates and clamps to at least 1 and is unsuitable for this paint op.
* Require canonical captured inputs at both operation validation and descriptor
  validation, and gate before any state or previous-coverage-circle mutation.
  Prove author, remote, storage, and partial/preview replay paths with tests.
* Resolve precision: `sourceSize` and `sourceScale` currently serialize as
  float32 while Krita's calculations use qreal. Near the admission boundary the
  float32 reconstruction can choose a different branch. A bounded profile or new
  representation must be justified; the prototype does not claim exact parity.
* Check direct runtime calls, pressure settings, changing brush size and any
  scale/LOD factors, then validate actual rendered pixels and circle clipping.
* Preserve all old descriptor identities and rendering. Version 258 has not
  been activated and must be checked again for collisions before integration.
