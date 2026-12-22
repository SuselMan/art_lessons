import { SNAPSHOT_SEQ_INTERVAL } from '@grafetto/shared'
import type { SnapshotReplayPlan } from './snapshotReplayPlan.js'

// A checkpoint is owed until pixels exist, independently of structure uploads.
// One repair per interval after a checkpoint. Subsequent corrections coalesce
// until the next interval, keeping the preceding independent base available.
export function snapshotDemand(head: number, stored: ReadonlyMap<string, number>, plan: Pick<SnapshotReplayPlan,'coverage'>) {
  const boundary = Math.floor(head / SNAPSHOT_SEQ_INTERVAL) * SNAPSHOT_SEQ_INTERVAL
  const due = new Set<string>()
  for (const [layer, seq] of stored) {
    if (seq >= head) continue
    if (seq < boundary || (seq === boundary && plan.coverage.get(layer) !== seq)) due.add(layer)
  }
  return due
}
