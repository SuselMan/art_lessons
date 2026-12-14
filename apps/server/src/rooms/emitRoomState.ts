import type { ClientToServerEvents, ServerToClientEvents } from '@grafetto/shared'
import type { DefaultEventsMap, Socket } from 'socket.io'
import type { SocketData } from './socketData.js'

type RoomSocket = Socket<ClientToServerEvents, ServerToClientEvents, DefaultEventsMap, SocketData>
type RoomState = Parameters<ServerToClientEvents['room_state']>[0]

// Even after escaping and UTF-8 encoding, each fragment is under 1 MiB.
const FRAGMENT_LENGTH = 128 * 1024

export function emitRoomState(socket: RoomSocket, state: RoomState): void {
  if (socket.handshake.auth.roomStateChunks !== true || state.tailOperations.length === 0) {
    socket.emit('room_state', state)
    return
  }

  let pending = ''
  for (const operation of state.tailOperations) {
    pending += JSON.stringify(operation) + '\n'
    let offset = 0
    while (pending.length - offset >= FRAGMENT_LENGTH) {
      socket.emit('room_state_tail', pending.slice(offset, offset + FRAGMENT_LENGTH))
      offset += FRAGMENT_LENGTH
    }
    pending = pending.slice(offset)
  }
  if (pending) socket.emit('room_state_tail', pending)
  socket.emit('room_state', { ...state, tailOperations: [] })
}
