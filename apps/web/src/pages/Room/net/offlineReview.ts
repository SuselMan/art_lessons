import type { Operation } from '@grafetto/shared'
import type { OutboxEntry } from './outboxStorage'

export function offlineReviewBase(op: Operation) {
  switch (op.type) {
    case 'layer_clear': case 'layer_delete': case 'layer_move': case 'layer_merge': case 'layer_duplicate':
      return op.visibleSeq
    case 'layer_transform': case 'layer_filter': case 'area_transform': case 'area_clear': case 'paper_dry':
      return op.reviewedSeq
  }
}

export function atReview(op: Operation, base: number): Operation {
  switch (op.type) {
    case 'layer_clear': case 'layer_delete': case 'layer_move': case 'layer_merge': case 'layer_duplicate':
      return { ...op, visibleSeq: base, reviewedSeq: base }
    default: return { ...op, reviewedSeq: base }
  }
}

export function inCreationOrder(a: OutboxEntry, b: OutboxEntry) {
  return a.op.timestamp - b.op.timestamp || (a.order ?? 0) - (b.order ?? 0)
}
