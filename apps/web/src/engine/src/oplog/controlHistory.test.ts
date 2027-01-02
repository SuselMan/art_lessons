import { expect, it } from 'vitest'
import { makeStroke } from '../../testing/engineTestUtils'
import { captureControlBefore } from './controlHistory'
import { OperationLog } from './OperationLog'

it('captures only the requested author and gesture, and revokes just the addressed operation', () => {
  const log = new OperationLog()
  for (const [i, user] of ['a', 'b', 'a', 'a'].entries()) {
    log.append(makeStroke(user, String(i), [], { id: String(i), strokeId: i === 3 ? 'other' : 'shared' }))
  }
  log.entryById('2')!.state = 'undone'
  const undo = { type: 'operation_undo', id: 'control', userId: 'a', timestamp: 1, targetOpId: '2' } as const
  expect(captureControlBefore(log, undo)).toEqual([{ id: '0', state: 'done' }, { id: '2', state: 'undone' }])
  expect(captureControlBefore(log, { ...undo, userId: 'b' })).toEqual([])
  expect(captureControlBefore(log, { ...undo, targetOpId: 'missing' })).toEqual([])
  expect(captureControlBefore(log, { ...undo, type: 'operation_revoke', userId: 'b' }))
    .toEqual([{ id: '2', state: 'undone' }])
})
