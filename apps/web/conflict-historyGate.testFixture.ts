import { fixtureStrokeUndos } from '../server/src/rooms/conflict.testFixture'
import type { Operation } from '@grafetto/shared'
import { vi } from 'vitest'
import { checkStrokeUndoExpiry } from '../server/src/rooms/strokeUndoExpiry'
import { admit, record } from './conflict-cases.testFixture'

// No gaps or snapshots. The registry holds the entire accepted prefix.
const rooms = vi.hoisted(() => new Map())
vi.mock('../server/src/rooms/roomRegistry.js', () => ({ rooms, flushRoomWrites: vi.fn() }))
vi.mock('../server/src/rooms/activeStrokeUndos.js', () => ({
  activeStrokeUndos: async (room: string, head: number, target: Operation) =>
    fixtureStrokeUndos(rooms.get(room).operations, head, target),
}))
vi.mock('../server/src/db/prisma.js', () => ({ prisma: {
  operation: { findFirst: async () => null, findMany: async () => [] },
  roomLayerSnapshot: { findMany: async () => [] },
} }))

export async function gate(log: Operation[], op: Operation) {
  const reason = await admit(log, op)
  if (reason || (op.type !== 'operation_undo' && op.type !== 'operation_redo')) return reason
  rooms.set('room', { ...record(log), coveredSeqByLayer: new Map(), operationsById: new Map(log.map(o => [o.id, o])) })
  try {
    const verdict = await checkStrokeUndoExpiry('room', op)
    return typeof verdict === 'string' ? verdict : null
  } finally { rooms.delete('room') }
}
