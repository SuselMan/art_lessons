import { describe, expect, it } from 'vitest'
import type { Operation } from '@grafetto/shared'
import { replayLocal, saveDraft } from './localBoard'
import type { CreatorNavState } from './joinFlow'
import type { OutboxEntry } from './outboxStorage'

const op = (id: string, timestamp: number, userId = 'a') => ({ id, timestamp, userId } as Operation)
const queued = (op: Operation): OutboxEntry => ({ op, roomId: 'room', attempts: 0, nextRetryAt: 0 })

describe('local room replay', () => {
  it('refuses snapshot tails, gaps and duplicate sequence numbers', () => {
    const last = { ...op('last', 1), seq: 2 }
    expect(replayLocal('a', 2, [last], [])).toBeNull()
    expect(replayLocal('a', 2, [last, last], [])).toBeNull()
    expect(replayLocal('a', 1, [last], [])).toBeNull()
  })
  it('retains server order, then replays only unconfirmed edits by this author in draw order', () => {
    const log = [{ ...op('b', 8, 'b'), seq: 1 }, { ...op('a', 5), seq: 2 }]
    const one = op('z', 6), two = op('y', 7)
    expect(replayLocal('a', 2, log, [
      queued(two), queued(op('b2', 4, 'b')), queued(one), queued(log[1]),
      { ...queued(op('held', 9)), heldReason: 'stale_source' },
      { ...queued(op('blocked', 10)), recovery: 'blocked' },
      { ...queued(op('waiting', 11)), generatorHistoryPending: true },
    ])).toEqual({ operations: [...log, one, two], pending: ['z', 'y'] })
  })
  it('never persists passwords or invitations', async () => {
    for (const settings of [{ password: 'example' }, { invites: ['a@example.org'] }]) {
      await expect(saveDraft(settings as CreatorNavState, 'a')).rejects.toThrow('Access settings')
    }
  })
})
