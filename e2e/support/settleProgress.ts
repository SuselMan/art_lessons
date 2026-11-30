export type SettleProgress = { job: number | null; next: number; queued: number }

/** A different active job means the previous job completed; RAF alone does not. */
export function madeSettleProgress(previous: SettleProgress, current: SettleProgress): boolean {
  return current.queued < previous.queued || (previous.job !== null && current.job !== null && (
    current.job !== previous.job || current.next > previous.next
  ))
}
