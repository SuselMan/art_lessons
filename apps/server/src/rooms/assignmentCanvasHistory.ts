import type { FastifyBaseLogger } from 'fastify'
import type { ClientToServerEvents, Operation, ServerToClientEvents } from '@grafetto/shared'
import { assignmentLayerId, canonicalStrokeStorage, IMPLICIT_LAYER_IDS } from '@grafetto/shared'
import type { DefaultEventsMap, Socket } from 'socket.io'

import { assignmentCanvasAccess } from './assignmentCanvasAccess.js'
import { appendAssignmentCanvasOperation, readAssignmentCanvasHistory } from './assignmentCanvasStore.js'
import { hasRequiredOperationBrushContext, pinOperationBrush } from '../brushLibrary/storage.js'
import { canSeeLessonBoard } from './classroom.js'
import { operationRejectReason } from './operationGate.js'
import { rooms } from './roomRegistry.js'
import { buildStructuralLog, deriveLayerIds } from './structuralLog.js'
import type { SocketData } from './socketData.js'

type RoomSocket = Socket<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>

export function registerAssignmentCanvasHistory(
  socket: RoomSocket,
  log: FastifyBaseLogger,
  broadcast?: (lessonId: string, folderId: string, operation: Operation) => void,
) {
  socket.on('assignment_canvas_operation', async (request, ack) => {
    if (typeof ack !== 'function') return
    const { lessonId, userId, observer } = socket.data
    if (observer || !lessonId || !userId) return ack({ ok: false, reason: 'not_joined' })
    const { folderId, operation } = request ?? {}
    if (typeof folderId !== 'string' || folderId.length > 64
      || typeof operation?.id !== 'string' || !operation.id || operation.id.length > 128) {
      return ack({ ok: false, reason: 'invalid_operation' })
    }
    try {
      const access = await assignmentCanvasAccess(lessonId, folderId, userId)
      if (!access) return ack({ ok: false, reason: 'board_not_yours' })
      let op: Operation
      try {
        op = canonicalStrokeStorage({ ...operation, userId })
      } catch {
        return ack({ ok: false, reason: 'invalid_operation' })
      }
      // Generator chunks require stream admission and durable pen-up, which
      // the ordinary room path owns until the folder transport supports it.
      if ((op.type === 'stroke' && op.generatorInput264 !== undefined)
        || !hasRequiredOperationBrushContext(lessonId, userId, op)) {
        return ack({ ok: false, reason: 'invalid_operation' })
      }
      const result = await appendAssignmentCanvasOperation(folderId, op, (history, nextSeq) => {
        const lesson = rooms.get(lessonId)
        if (!lesson || !socket.connected || socket.data.lessonId !== lessonId) return 'not_joined'
        if (!canSeeLessonBoard(lessonId, folderId, userId)) return 'board_not_yours'
        const lockedLayerIds = new Set<string>()
        const sharedLockedLayerIds = new Set<string>()
        for (const entry of history) {
          if (entry.type !== 'layer_owner_lock' && entry.type !== 'layer_lock') continue
          const targets = entry.type === 'layer_lock' ? sharedLockedLayerIds : lockedLayerIds
          if (entry.locked) targets.add(entry.layerId)
          else targets.delete(entry.layerId)
        }
        const structuralLog = buildStructuralLog(history)
        const { aliveIds, deletedIds } = deriveLayerIds(
          structuralLog,
          IMPLICIT_LAYER_IDS.map(id => assignmentLayerId(folderId, id)),
        )
        const reason = operationRejectReason({
          room: { boardOwnerId: access.canvas.ownerId },
          assignmentFolder: { id: folderId, findOperation: id => history.find(entry => entry.id === id) },
          operations: history, structuralLog, nextSeq, aliveIds, deletedIds, lockedLayerIds, sharedLockedLayerIds,
        }, {
          room: lesson.room, participants: lesson.participants,
          targetFrozen: lesson.frozenBoardIds.has(folderId), frozenUserIds: lesson.frozenUserIds,
        }, userId, op)
        if (!reason) pinOperationBrush(lessonId, userId, op)
        return reason
      })
      if ('reason' in result) return ack({ ok: false, reason: result.reason })
      broadcast?.(lessonId, folderId, result.operation)
      ack({ ok: true, seq: result.operation.seq!, duplicate: result.duplicate })
    } catch (error) {
      log.warn({ err: error, lessonId, folderId }, 'assignment canvas operation write failed')
      ack({ ok: false, reason: 'server_error' })
    }
  })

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
