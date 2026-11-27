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

Krita native pixel matching, GPU precision, source event timing, unusually large
or unstable world coordinates and all affected engine/portable roles remain
open. Do not infer that the checklist item is complete from the private tests.
