import { beforeEach, expect, it, vi } from 'vitest'

import { assignmentCanvasAccess } from './assignmentCanvasAccess.js'
import { registerAssignmentCanvasHistory } from './assignmentCanvasHistory.js'
import { readAssignmentCanvasHistory } from './assignmentCanvasStore.js'

vi.mock('./assignmentCanvasAccess.js', () => ({ assignmentCanvasAccess: vi.fn() }))
vi.mock('./assignmentCanvasStore.js', () => ({ readAssignmentCanvasHistory: vi.fn() }))

const access = vi.mocked(assignmentCanvasAccess)
const read = vi.mocked(readAssignmentCanvasHistory)
const permitted = {
  canvas: { id: 'alice', name: 'Alice', ownerId: 'student', assignmentId: 'round' },
  canDraw: true,
}

function setup() {
  const handlers = new Map<string, (request: unknown, ack: (result: unknown) => void) => Promise<void>>()
  const socket = {
    connected: true,
    data: { lessonId: 'lesson', roomId: 'lesson', userId: 'teacher' },
    on: (event: string, handler: (request: unknown, ack: (result: unknown) => void) => Promise<void>) =>
      handlers.set(event, handler),
  }
  registerAssignmentCanvasHistory(socket as unknown as Parameters<typeof registerAssignmentCanvasHistory>[0],
    { warn: vi.fn() } as unknown as Parameters<typeof registerAssignmentCanvasHistory>[1])
  const request = async (afterSeq = 0) => {
    const ack = vi.fn()
    await handlers.get('assignment_canvas_history')!({ folderId: 'alice', afterSeq }, ack)
    return ack.mock.calls[0]?.[0]
  }
  return { request, socket }
}

beforeEach(() => {
  access.mockReset().mockResolvedValue(permitted)
  read.mockReset().mockResolvedValue({ watermark: 3, operations: [] })
})

it('loads the authorized folder without changing the socket room', async () => {
  const { request, socket } = setup()
  expect(await request(3)).toEqual({ ok: true, watermark: 3, operations: [] })
  expect(access).toHaveBeenCalledWith('lesson', 'alice', 'teacher')
  expect(read).toHaveBeenCalledWith('alice', 3)
  expect(socket.data.roomId).toBe('lesson')
})

it('does not send history if the viewer lost access while reading', async () => {
  access.mockResolvedValueOnce(permitted).mockResolvedValueOnce(null)
  expect(await setup().request()).toEqual({ ok: false })
  expect(read).toHaveBeenCalledOnce()
})

it('does not read an inaccessible folder or an invalid cursor', async () => {
  access.mockResolvedValue(null)
  const { request } = setup()
  expect(await request(-1)).toEqual({ ok: false })
  expect(access).not.toHaveBeenCalled()
  expect(await request()).toEqual({ ok: false })
  expect(read).not.toHaveBeenCalled()
})
