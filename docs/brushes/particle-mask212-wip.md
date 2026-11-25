# Particle Wash with independent mask — WIP #872

Version 212 stages the Particle root, independently sampled Pixel mask and their continuation before replacing live tiles and scratch. The staging owner reserves memory against the engine wash budget; ambiguous rollback or cleanup retains ownership and its reservation.

In the source worktree, Chromium/SwiftShader tests covered a two-tile stroke, transparent mask, visible tapered tail, replay, undo, redo and WebGL context restoration. The isolated port repeated those checks. Native Krita comparison, physical GPU and checkpoint eviction are not established. Python importer validation and its tests remain deferred.

The isolated port was checked against its integration-branch base in Chromium/SwiftShader: 55 nonzero-alpha pixels, transparent child zero, visible tapered finish (34 changed RGBA bytes), and byte-identical repeat, chunking and two-tile discovery. Engine replay/undo/redo/context restoration also matched byte-for-byte; staging reservation returned to zero.

When staging resources are temporarily unavailable, Engine retains the accepted journal entry and blocks the layer for replay instead of leaving a partially painted result. A Chromium/SwiftShader probe held the full staging reservation, verified the resource block and unchanged pixels, then released it and observed byte-identical recovery. Oversized tiles above the fixed staging ceiling remain blocked until regional staging is implemented.
