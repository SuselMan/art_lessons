# Particle capacity: private prototype

Do not activate or merge this WIP. Existing schema/import/portable limits remain
16384 points per request. `particleStampChunks` yields bounded iteration-major
chunks, and `planParticleChunks` validates a whole logical request on a cloned
solver state, records bounds, then reproduces chunks from another clone. The
caller must stage output privately and commit the solver and target together;
any invalid coordinate or resource failure must discard the stage rather than
silently skip a point or publish a partial request.

Addressed checks cover exact order/state against the existing 16000-point
solver, 500×300 finite points and rejection without mutation. No renderer uses
this planner. The ordinary painter currently combines all dabs and all points;
Particle Wash also applies per-request limits. Integration requires bounded
CPU memory across dabs, tile discovery before publication, GPU reservations,
request/gesture identity, replay/preview and rollback on loss/failure. Existing
Particle212 staging targets a different dual-mask scope and cannot be assumed
safe for this path without an explicit audit and tests.

The first-request stage and its reservation are prototypes only. After a
cleanup exception the underlying stage marks itself disposed before cleanup
finishes, while scratch and target destruction can already have released some
resources. Retrying those destroy methods can release a buffer twice; the
wrapper therefore retains its reservation permanently on this failure. A
recoverable design needs per-resource ownership and progress tracking, plus a
policy for operations whose completion is ambiguous after an exception.

Successful publication returns retired live buffers separately. The owner destroys them before releasing the reservation when publication uses
its commit method. The 12
planes per tile estimate has not been audited against all transient allocations.
Partial errors during target apply and detach, continuation staging, atomic
multi-dab requests and replay/preview remain unproved. Keep public admission
closed until these are addressed and independently reviewed.

The private owner now tracks retired buffers when its `commit` method is used,
but still exposes mutable target and scratch references for experimental
rendering. `BrushBehaviorPainter` directly reads and writes `brushBehavior`,
calls `getOrCreate`, and invokes target methods such as `resolveForPaint` and
`markContentPainted`. Freezing the wrapper does not protect those objects: a
caller can destroy or mutate them outside the owner protocol. A safe integration
needs a narrower rendering capability or a trusted internal rendering operation,
with post-render checks and tests for callback reentrancy and retained handles.
The prototype must not be connected to the public renderer as it stands.

## Internal rendering extraction required

The existing `BrushBehaviorPainter.paint` owns a binding keyed by scratch and
publishes state before its generic rendering loop. Its generic path also has
texture leases, preview-tail handling, coverage and ceiling planes, per-tile
presentation and final content marking. Particle dispatch inside that loop uses
`SketchLineBatch.paintParticlePoints`, which depends on `SprayShapeBatch` and
the shared line staging buffer. These are private painter resources: simply
calling the painter with the private stage leaks stage references into its
binding and does not establish the budget or transaction boundary.

An actual internal operation must: (1) snapshot and validate the admitted brush,
request and execution identity; (2) plan the entire logical request and pin
all required tiles before writes; (3) acquire audited bounded GL resources;
(4) draw iteration-major placement chunks to private coverage/ceiling planes
with the same blending and tile origins as the existing Particle branch;
(5) present those planes only to private stage targets and mark their bounds;
(6) validate authority and publish target and solver state together; and
(7) destroy retired and private resources before releasing the reservation.
Continuation and multi-dab ownership need their own complete transaction protocol.
No callback given to arbitrary callers may receive raw stage, scratch, tile,
buffer, GL or batch references; synchronous reentry, context loss, budget
failure and references retained by internal painter caches need explicit tests.
This extraction is a substantial renderer change, not a wrapper around the
current `paint` method. Existing placement tests do not verify the GL path.

## Cleanup postconditions still needed

The isolated cleanup journal cannot yet be connected safely to real stage
owners. `AccumulationBuffer.destroy` deletes its texture and framebuffer in
sequence without recording which call completed. `RibbonScratchPool.release`
may retain a buffer in the free pool or destroy it and update counters; a
retained free buffer still consumes GPU memory and requires an explicit budget
transfer, not merely a successful release. Grid pin release marks itself
released before decrementing all pins and running eviction. None of these
owners exposes an authoritative per-resource completion state after an
exception. A predicate supplied by the caller would merely assert, not prove,
the postcondition. Introducing completion tracking and accounting transfer
in these owners, with fault-injection coverage and context-loss semantics, is
required before the journal can release a stage reservation after failure.

Krita native pixel matching, GPU precision, source event timing, unusually large
or unstable world coordinates and all affected engine/portable roles remain
open. Do not infer that the checklist item is complete from the private tests.
