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

## Path investigation

`KisRoundMarkerOpOptionData::read` uses `getDouble` for diameter. In Grafetto,
`setSize` and `_physicalSize` preserve the supplied number, and the tool store
uses imported `sourceDefaults.sizePx`, so values below 1 are reachable. At the
boundary, native `.01 * 1 * 1 >= .01` is true whereas the existing wire's
`Math.fround(.01)` is `0.009999999776482582`, changing the decision. Packed dab
layouts 3–6 allow a positive fractional source size but encode it and source
scale as float32. Merely adding capture and the current helper is therefore not
an exact implementation; a new float64 representation or a separately captured
native admission decision with an explicit trust/validation contract is needed.

Author `_makeDab` currently calls `captureBrushSourceSize` and captures scale
separately; enable a marker-specific capture without modifying other profiles.
Prediction uses `forkForPreview`, which copies `captureSourceSize`; live tip uses
`peekTipDabs`. Both pass to `_paintDabs` and need the same canonicalized inputs.
Ordinary Round Marker has no end sample today; a supplied endpoint must still
be validated if a versioned contract admits one. Dabs reach server operationGate
and descriptor-specific `BrushLibraryStorage.acceptsExecutionInputs`; renderer
`BrushBehaviorPainter` validates inputs too. The client has additional explicit
source-input checks in `engine/index.ts` at the stored/remote paths around 3402,
4611 and 7070, which must include the new profile. Gate before behavior state
and before advancing `previousCoverageCircle`; a rejected dab must not replace
the previous circle. Verify independent chunks and speculative scratch reuse.
