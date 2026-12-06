import { dynaHostInterval, type BrushDescriptor } from '@grafetto/shared'

/** Krita bd6e8d0 host airbrush tick for timing v2 (native KPP timers).
 * KisResourcesSnapshot::airbrushingInterval() returns the bool
 * (preset && settings && settings->airbrushInterval()), so
 * KisToolFreehandHelper::computeAirbrushTimerInterval() is
 * qMax(1, qFloor(1 * AIRBRUSH_INTERVAL_FACTOR)) = 1 ms for every checked
 * airbrush, whatever PaintOpSettings/rate says (0 included). hostRate is
 * source provenance only; the paintop rate meters the dabs. Browsers clamp
 * nested timers to about 4 ms, which only coarsens wall-clock delivery.
 */
export const KRITA_AIRBRUSH_HOST_INTERVAL_MS = 1

export function airbrushHostInterval(brush: BrushDescriptor | null | undefined): number {
  return dynaHostInterval(brush)
    ?? (brush?.behavior?.timing?.version === 2 ? KRITA_AIRBRUSH_HOST_INTERVAL_MS : brush?.mypaint ? 16 : 1)
}
