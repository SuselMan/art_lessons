# Masking master size: inactive prototype

Do not merge or activate this WIP. Version 260 is rejected by the public
library validator and the direct runtime. The importer still rejects native
ratios outside 0.01..8 and does not produce this version.

The pinned Krita `createMaskingSettings` multiplies the unpressured parent
size by the coefficient and then applies `maxMaskingBrushSize`, which is
`min(15000, 3 * maximumBrushSize)` in the user's configuration. A future
versioned descriptor should capture an explicit cap, initially 3000 only as
the documented default configuration assumption, and retain it on replay.

The prototype defines a `master260` policy and applies it to the captured
parent diameter before child dynamics. It is incomplete: importer, Python
portable validation, all engine guards and author/server/replay preflight,
identity binding, resource allocation and tests remain to be implemented.
The first intended scope excludes timer, texture, wet, scatter, animation and
extra behavior controls; inherited pressure curves still require validation.
Keep this separate from native190/194/195 and Particle212 until each role is
audited; old descriptors must remain unchanged.

## Current evidence

The bounded sampling regression has been run with the runtime gate temporarily
removed: it exercises author sampler capture, preview fork, packed replay,
child sizing, whole-batch validation, and descriptor mutation rejection.
The test remains skipped while the gate is closed. This is not an engine or GPU
end-to-end test. Public importer and portable admission remain disabled; brush
preparation, real render/replay and independent review are still required.
