import type { FastifyBaseLogger } from 'fastify'
import type { ClientToServerEvents, ServerToClientEvents } from '@grafetto/shared'
import type { DefaultEventsMap, Socket } from 'socket.io'

import { assignmentCanvasAccess } from './assignmentCanvasAccess.js'
import { readAssignmentCanvasHistory } from './assignmentCanvasStore.js'
import type { SocketData } from './socketData.js'

type RoomSocket = Socket<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>

export function registerAssignmentCanvasHistory(socket: RoomSocket, log: FastifyBaseLogger) {
  let reading = false
  socket.on('assignment_canvas_history', async (request, ack) => {
    if (typeof ack !== 'function') return
    const { lessonId, userId } = socket.data
    if (reading || socket.data.observer || !lessonId || !userId
      || typeof request?.folderId !== 'string' || request.folderId.length > 64
      || !Number.isSafeInteger(request.afterSeq) || request.afterSeq < 0) {
      return ack({ ok: false })
    }

    reading = true
    try {
      if (!await assignmentCanvasAccess(lessonId, request.folderId, userId)) return ack({ ok: false })
      const page = await readAssignmentCanvasHistory(request.folderId, request.afterSeq)
      if (!page || !await assignmentCanvasAccess(lessonId, request.folderId, userId)
        || socket.data.lessonId !== lessonId || !socket.connected) return ack({ ok: false })
      ack({ ok: true, ...page })
    } catch (error) {
      log.warn({ err: error, lessonId }, 'assignment canvas history read failed')
      ack({ ok: false })
    } finally {
      reading = false
    }
  })
}
