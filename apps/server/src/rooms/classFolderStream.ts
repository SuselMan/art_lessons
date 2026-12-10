import type { FastifyBaseLogger } from 'fastify'
import type { DefaultEventsMap, Socket } from 'socket.io'
import type { ClientToServerEvents, Operation, ServerToClientEvents } from '@grafetto/shared'

import { getClassroom, getLessonBoards } from './classroom.js'
import { ensureRoomLoaded, retainRoomLoadIntent } from './roomLoader.js'
import { getParticipant, getRoomGate, getRoomSnapshot, retainRoomForJoin } from './rooms.js'
import type { SocketData } from './socketData.js'
import { prepareSnapshotReplay } from './snapshotReplayLoader.js'

type RoomSocket = Socket<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>
const MAX_WATCHED_FOLDERS = 4

/** Personal work follows the teacher's lesson connection while another folder is active. */
export function createClassFolderStream(log: FastifyBaseLogger, admit: (roomId: string, log: FastifyBaseLogger) => boolean) {
  const subscribers = new Map<string, Set<RoomSocket>>()

  function mayWatch(socket: RoomSocket, boardId: string): boolean {
    const { lessonId, roomId, userId, observer } = socket.data
    if (!lessonId || !roomId || !userId || observer || !socket.connected) return false
    return getClassroom(lessonId)?.ownerId === userId
      && getParticipant(lessonId, userId)?.boardId === roomId
      && getLessonBoards(lessonId)?.some(board => board.id === boardId && !!board.ownerId && !!board.assignmentId) === true
  }

  return {
    register(socket: RoomSocket) {
      let generation = 0
      const releases = new Map<string, () => void>()

      function clear() {
        for (const release of releases.values()) release()
        releases.clear()
      }

      const reset = () => { generation++; clear() }
      socket.on('disconnect', reset)
      socket.on('watch_class_folders', async requested => {
        if (!Array.isArray(requested) || requested.length > MAX_WATCHED_FOLDERS) return
        const current = ++generation
        const boards = [...new Set(requested)].filter(board => typeof board === 'string' && mayWatch(socket, board))
        for (const [board, release] of releases) {
          if (boards.includes(board)) continue
          release()
          releases.delete(board)
        }

        for (const boardId of boards) {
          if (current !== generation || !mayWatch(socket, boardId)) return
          if (releases.has(boardId)) continue
          const residency = retainRoomForJoin(boardId)
          const intent = retainRoomLoadIntent(boardId)
          let retained = false
          try {
            if (!admit(boardId, log)) continue
            await ensureRoomLoaded(boardId, residency)
            const replay = await prepareSnapshotReplay(boardId)
            if (current !== generation || intent.isCancelled() || !mayWatch(socket, boardId)
              || getRoomGate(boardId)?.lessonId !== socket.data.lessonId) continue
            const state = getRoomSnapshot(boardId, undefined, socket.data.userId, replay)
            if (!state) continue
            const watchers = subscribers.get(boardId) ?? new Set<RoomSocket>()
            watchers.add(socket)
            subscribers.set(boardId, watchers)
            // Initial state and subscription share the same synchronous step.
            socket.emit('class_folder_state', {
              boardId, snapshot: replay.index, watermark: replay.watermark, operations: state.tailOperations,
            })
            releases.set(boardId, () => {
              watchers.delete(socket)
              if (!watchers.size) subscribers.delete(boardId)
              residency.release()
            })
            retained = true
          } catch (error) {
            log.warn({ err: error, boardId }, 'class folder preload failed')
          } finally {
            intent.release()
            if (!retained) residency.release()
          }
        }
      })
      return reset
    },
    publish(boardId: string, operation: Operation) {
      const watchers = subscribers.get(boardId)
      if (!watchers) return
      for (const socket of watchers) {
        if (mayWatch(socket, boardId)) socket.emit('class_folder_operation', { boardId, operation })
      }
    },
  }
}
