import { KritaRandomSource, type KritaRandomSnapshot } from './nativeRandom'

/** WIP planning primitive. One native POINT/LINE operation consumes a single
 * sequential source: all primary requests, then all masking requests. An empty
 * primary list is still an operation and must not suppress the masking pass.
 * The caller owns persistence and must not commit either pass independently. */
export function planGeneratorRandomOperation<P, C, R, S>(
  snapshot: KritaRandomSnapshot,
  primary: readonly P[],
  child: readonly C[],
  planPrimary: (request: P, source: KritaRandomSource) => R,
  planChild: (request: C, source: KritaRandomSource) => S,
): { primary: R[]; child: S[]; random: KritaRandomSnapshot } {
  const source = KritaRandomSource.restore(snapshot)
  const primaryPlan = primary.map(request => planPrimary(request, source))
  const childPlan = child.map(request => planChild(request, source))
  return { primary: primaryPlan, child: childPlan, random: source.snapshot() }
}
