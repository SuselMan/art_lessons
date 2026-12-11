import type { Operation, ServerToClientEvents } from '@grafetto/shared'

import type { RoomSocket } from './roomSocket'

/** One subscription on the lesson socket. A confirmation may arrive while
 * the initial history page is in flight, or ahead of an earlier commit. */
export function subscribeToAssignmentCanvases(
  socket: RoomSocket,
  apply: (folderId: string, operation: Operation) => void,
) {
  interface Cursor {
    seq: number
    authorized: boolean
    queued: Map<number, Operation>
  }
  const cursors = new Map<string, Cursor>()
  let reads = Promise.resolve()
  let stopped = false

  const receive = (id: string, cursor: Cursor, operation: Operation) => {
    const seq = operation.seq
    if (seq === undefined || seq <= cursor.seq) return
    cursor.queued.set(seq, operation)
    while (cursor.authorized && !stopped && cursors.get(id) === cursor) {
      const nextSeq = cursor.seq + 1
      const next = cursor.queued.get(nextSeq)
      if (!next) break
      apply(id, next)
      cursor.queued.delete(nextSeq)
      cursor.seq = nextSeq
    }
  }

  const confirmed: ServerToClientEvents['assignment_canvas_confirmed'] = ({ folderId, operation }) => {
    const cursor = cursors.get(folderId)
    if (cursor) receive(folderId, cursor, operation)
  }
  socket.on('assignment_canvas_confirmed', confirmed)

  function prepare(folderId: string, afterSeq = 0): Promise<boolean> {
    const cursor = { seq: afterSeq, authorized: false, queued: new Map<number, Operation>() }
    cursors.set(folderId, cursor)
    const current = () => !stopped && cursors.get(folderId) === cursor
    const load = reads.then(async () => {
      while (current()) {
        const before = cursor.seq
        const response = await socket.timeout(10_000).emitWithAck('assignment_canvas_history', { folderId, afterSeq: before })
        if (!current()) return false
        if (!response.ok) {
          cursors.delete(folderId)
          return false
        }
        for (const operation of response.operations) receive(folderId, cursor, operation)
        cursor.authorized = true
        const first = cursor.queued.get(cursor.seq + 1)
        if (first) receive(folderId, cursor, first)
        if (cursor.seq >= response.watermark) return true
        if (cursor.seq === before) throw new Error('Assignment canvas history is missing operations')
      }
      return false
    })
    reads = load.then(() => undefined, () => undefined)
    return load
  }

  return {
    prepare,
    discard: (folderId: string) => cursors.delete(folderId),
    close: () => {
      stopped = true
      socket.off('assignment_canvas_confirmed', confirmed)
      cursors.clear()
    },
  }
}
