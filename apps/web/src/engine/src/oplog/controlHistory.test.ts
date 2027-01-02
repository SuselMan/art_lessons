import { expect, it } from 'vitest'
import { makeStroke } from '../../testing/engineTestUtils'
import { captureControlBefore, type ControlHistoryEntry } from './controlHistory'

it('captures only the requested author and gesture, and revokes just the addressed operation', () => {
  const entries: ControlHistoryEntry[] = ['a', 'b', 'a', 'a'].map((user, i) => ({
    op: makeStroke(user, String(i), [], { id: String(i), strokeId: i === 3 ? 'other' : 'shared' }),
    state: i === 2 ? 'undone' : 'done',
  }))
  const undo = { type: 'operation_undo', id: 'control', userId: 'a', timestamp: 1, targetOpId: '2' } as const
  expect(captureControlBefore(entries, undo)).toEqual([{ id: '0', state: 'done' }, { id: '2', state: 'undone' }])
  expect(captureControlBefore(entries, { ...undo, userId: 'b' })).toEqual([])
  expect(captureControlBefore(entries, { ...undo, targetOpId: 'missing' })).toEqual([])
  expect(captureControlBefore(entries, { ...undo, type: 'operation_revoke', userId: 'b' }))
    .toEqual([{ id: '2', state: 'undone' }])
})
