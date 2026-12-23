import { GLAZE_REF } from '@grafetto/shared'
// Exercise the queue and the admission gate together. Only the transport and
// clock are simulated. No claim about compositing, dialogs or actual sockets.
import { beforeAll, expect, it } from 'vitest'
import type { Operation } from '@grafetto/shared'
import { board, lesson, paints, pixels, stamp } from '../server/src/rooms/conflict.testFixture'
import { operationRejectReason } from '../server/src/rooms/operationGate'
import { Outbox } from './src/pages/Room/net/outbox'
import { createInMemoryOutboxStorage } from './src/pages/Room/net/outboxStorage'


async function reconnect(peer: Operation, local: Operation, elapsed: number) {
  let online = false
  let now = local.timestamp
  const log: Operation[] = []
  const queue = new Outbox({
    roomId: 'room', storage: createInMemoryOutboxStorage(), now: () => now,
    canSend: () => online,
    send: async op => {
      const reason = operationRejectReason(board(log), lesson, op.userId, op)
      if (reason) return { ok: false, reason }
      const seq = log.length + 1
      log.push({ ...op, seq })
      return { ok: true, seq }
    },
  })
  try {
    expect(operationRejectReason(board([]), lesson, local.userId, local)).toBeNull()
    await queue.enqueue(local)
    expect(queue.pendingCount).toBe(1)
    expect(log).toHaveLength(0)
    expect(operationRejectReason(board([]), lesson, peer.userId, peer)).toBeNull()
    log.push(peer)
    now += elapsed
    online = true
    await queue.resendAll()
    await queue.whenIdle(250)
    return { ids: log.map(o => o.id), pending: queue.pendingCount }
  } finally { queue.dispose() }
}

const wet = stamp(paints[0], 'B')
if (wet.type !== 'stroke') throw Error('Expected stroke')
wet.tool = 'digitalBrush'
wet.preset = `${GLAZE_REF}:water-100:pigment-0`
const pairs = pixels.flatMap(first => paints.map(second => [stamp(first, 'A', 1), stamp(second, 'B')]))
pairs.push([stamp({ type: 'paper_dry' }, 'A', 1), wet])
for (const [peer, local] of pairs) {
  for (const elapsed of [60000, 60001]) {
    const short = elapsed === 60000
    let result: Awaited<ReturnType<typeof reconnect>>
    beforeAll(async () => { result = await reconnect(peer, local, elapsed) })
    it(`[${short ? 'short' : 'long'} ${peer.type} ${local.type}] Очередь и сервер · публикация через ${elapsed} мс`, () => {
      expect(result).toEqual(short ? { ids: [peer.id, local.id], pending: 0 } : { ids: [peer.id], pending: 1 })
    })
  }
}

it('accepts a long reconnect after my own stroke or a peer stroke on another layer', async () => {
  const local = stamp(paints[0], 'B')
  const peer = stamp(paints[0], 'A', 1)
  if (peer.type !== 'stroke') throw Error('Expected stroke')
  for (const prior of [{ ...peer, userId: 'B' }, { ...peer, layerId: 'other' }]) {
    expect(operationRejectReason(board([prior]), lesson, 'B', { ...local, reviewedSeq: 0, longReconnect: true })).toBeNull()
  }
})
