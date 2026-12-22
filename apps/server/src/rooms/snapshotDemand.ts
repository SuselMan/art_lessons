import { SNAPSHOT_SEQ_INTERVAL } from '@grafetto/shared'
import type { SnapshotReplayPlan } from './snapshotReplayPlan.js'

// A checkpoint is owed until pixels exist, independently of structure uploads.
// After a checkpoint and its repair are both invalidated, waiting until
// the next boundary can leave that checkpoint without an independent base.
// Allow one more capture in the second half, only for a still invalid layer.
export function snapshotDemand(head: number, stored: ReadonlyMap<string, number>, plan: Pick<SnapshotReplayPlan,'coverage'>, rows?: readonly {layerId: string; seq: number}[]) {
  const boundary = Math.floor(head / SNAPSHOT_SEQ_INTERVAL) * SNAPSHOT_SEQ_INTERVAL
  const due = new Set<string>()
  const counts = new Map<string, number>()
  for (const row of rows ?? []) {
    if (row.seq >= boundary) counts.set(row.layerId, (counts.get(row.layerId) ?? 0) + 1)
  }
  for (const [layer, seq] of stored) {
    if (seq >= head) continue
    const canRepair = rows ? counts.get(layer) === 1 : seq === boundary
    const midpoint = boundary + SNAPSHOT_SEQ_INTERVAL / 2
    const rescue = head >= midpoint && seq < midpoint
    if (seq < boundary || ((canRepair || rescue) && plan.coverage.get(layer) !== seq)) due.add(layer)
  }
  return due
}
