import { expect, it } from 'vitest'
import type { Operation } from '@grafetto/shared'
import { createPendingPreviews } from './net/pendingPreviews'
import { visibleBoardSeq } from './useLayerPanelBridge'

it('limits clear consent to the restored and fully revealed prefix', () => {
  const pending = createPendingPreviews()
  const stream = { pendingPreviewsRef: { current: pending }, deferredOpsQueueRef: { current: [] as Operation[] },
    restoredSeqRef: { current: 10 }, lastConfirmedSeqRef: { current: 0 } }
  expect(visibleBoardSeq(stream)).toBe(10)
  stream.lastConfirmedSeqRef.current = 14
  pending.add('animating', 13)
  expect(visibleBoardSeq(stream)).toBe(12)
  stream.deferredOpsQueueRef.current.push({ id: 'u', type: 'operation_undo', targetOpId: 't', userId: 'A', timestamp: 0, seq: 11 })
  expect(visibleBoardSeq(stream)).toBe(10)
  pending.remove('animating')
  stream.deferredOpsQueueRef.current.length = 0
  expect(visibleBoardSeq(stream)).toBe(14)
})
