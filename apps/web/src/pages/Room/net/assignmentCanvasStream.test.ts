import { expect, it, vi } from 'vitest'
import type { Operation, ServerToClientEvents } from '@grafetto/shared'

import { subscribeToAssignmentCanvases } from './assignmentCanvasStream'
import type { RoomSocket } from './roomSocket'

function operation(seq: number): Operation {
  return { id: String(seq), timestamp: seq, userId: 'student', seq, type: 'layer_clear', layerId: 'ink' }
}

function setup() {
  let onConfirmed: ServerToClientEvents['assignment_canvas_confirmed'] | undefined
  const emitWithAck = vi.fn()
  const socket = {
    timeout: () => ({ emitWithAck }),
    on: (_: string, receive: typeof onConfirmed) => { onConfirmed = receive },
    off: () => { onConfirmed = undefined },
  }
  const apply = vi.fn()
  const stream = subscribeToAssignmentCanvases(socket as unknown as RoomSocket, apply)
  return {
    ...stream, apply, emitWithAck,
    confirm: (seq: number) => onConfirmed?.({ folderId: 'alice', operation: operation(seq) }),
  }
}

it('drains live operations in history order after authorization', async () => {
  const stream = setup()
  stream.emitWithAck.mockResolvedValueOnce({ ok: true, watermark: 2, operations: [operation(1)] })
    .mockResolvedValueOnce({ ok: true, watermark: 2, operations: [operation(2)] })
  const ready = stream.prepare('alice')
  stream.confirm(3)
  stream.confirm(1)
  expect(stream.apply).not.toHaveBeenCalled()
  expect(await ready).toBe(true)
  expect(stream.emitWithAck).toHaveBeenLastCalledWith('assignment_canvas_history', { folderId: 'alice', afterSeq: 1 })
  stream.confirm(2)
  stream.confirm(5)
  stream.confirm(4)
  expect(stream.apply.mock.calls).toEqual([1, 2, 3, 4, 5].map(seq => ['alice', operation(seq)]))
  stream.close()
})

it('drops buffered operations when reading the folder is denied', async () => {
  const stream = setup()
  stream.emitWithAck.mockResolvedValueOnce({ ok: false })
  const ready = stream.prepare('alice')
  stream.confirm(1)
  expect(await ready).toBe(false)
  stream.confirm(2)
  expect(stream.apply).not.toHaveBeenCalled()
  stream.close()
})
