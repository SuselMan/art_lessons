import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { madeSettleProgress } from './settleProgress'

test('settle watchdog counts work, including replacement by a new active job', () => {
  const previous = { job: 5, next: 2, queued: 0 }
  assert.equal(madeSettleProgress(previous, { job: 6, next: 3, queued: 0 }), true)
  assert.equal(madeSettleProgress(previous, { job: 5, next: 3, queued: 0 }), true)
  assert.equal(madeSettleProgress({ ...previous, queued: 1 }, previous), true)
  assert.equal(madeSettleProgress(previous, { ...previous }), false)
  assert.equal(madeSettleProgress(previous, { job: 5, next: 1, queued: 0 }), false)
  assert.equal(madeSettleProgress(previous, { job: null, next: 0, queued: 0 }), false)
  assert.equal(madeSettleProgress({ job: null, next: 0, queued: 0 }, previous), false)
})
