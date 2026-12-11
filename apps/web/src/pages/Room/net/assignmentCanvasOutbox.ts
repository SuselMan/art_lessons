import type { Operation, SendResult } from '@grafetto/shared'

import { Outbox } from './outbox'
import { createIndexedDbOutboxStorage } from './outboxStorage'
import type { RoomSocket } from './roomSocket'

export function createAssignmentCanvasOutbox(
  lessonId: string,
  folderId: string,
  getJoinedSocket: () => RoomSocket | null,
  onSettled: (operation: Operation, result: SendResult) => void,
) {
  return new Outbox({
    storage: createIndexedDbOutboxStorage(),
    roomId: `assignment:${lessonId}:${folderId}`,
    canSend: () => getJoinedSocket()?.connected === true,
    async send(operation) {
      const socket = getJoinedSocket()
      if (!socket?.connected) return { ok: false, reason: 'not_joined' }
      return socket.timeout(10_000).emitWithAck('assignment_canvas_operation', { folderId, operation })
    },
    onSettled,
  })
}
