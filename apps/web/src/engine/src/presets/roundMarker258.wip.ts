/** Experimental admission law for the ordinary Krita Round Marker paint op.
 * This helper is deliberately not wired to an import or renderer profile.
 * Krita computes diameter first, then checkSizeTooSmall(scale, diameter, diameter).
 * The inputs must retain their author-side double precision across replay.
 */
export function roundMarker258Admitted(sourceSize: number, sourceScale: number): boolean {
  if (!Number.isFinite(sourceSize) || sourceSize <= 0 || sourceSize > 100000 ||
      !Number.isFinite(sourceScale) || sourceScale < 0 || sourceScale > 1)
    throw new RangeError('Round Marker requires canonical source size and scale')
  const diameter = sourceSize * sourceScale
  return sourceScale * diameter >= 0.01
}
