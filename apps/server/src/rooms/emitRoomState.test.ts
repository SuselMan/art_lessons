import { describe, expect, it, vi } from 'vitest'
import { emitRoomState } from './emitRoomState.js'

type RoomSocket = Parameters<typeof emitRoomState>[0]
type RoomState = Parameters<typeof emitRoomState>[1]

describe('emitRoomState', () => {
  const operations = [
    { type: 'annotation_add', text: 'аб😀\\\n'.repeat(160_000) },
    { type: 'layer_move', layerId: 'target' },
  ]
  const state = { room: { id: 'room' }, tailOperations: operations } as unknown as RoomState

  it('sends bounded fragments in replay order and commits the state last', () => {
    const emit = vi.fn()
    emitRoomState({ emit, handshake: { auth: { roomStateChunks: true } } } as unknown as RoomSocket, state)
    const packets = emit.mock.calls.slice(0, -1)
    expect(packets.length).toBeGreaterThan(1)
    for (const [event, fragment] of packets) {
      expect(event).toBe('room_state_tail')
      expect(Buffer.byteLength(JSON.stringify([event, fragment]))).toBeLessThan(1024 * 1024)
    }
    const replay = packets.map(([, fragment]) => fragment).join('')
    expect(replay.trimEnd().split('\n').map(line => JSON.parse(line))).toEqual(operations)
    expect(emit).toHaveBeenLastCalledWith('room_state', { ...state, tailOperations: [] })
  })

  it('sends the existing state format to clients without chunk support', () => {
    const emit = vi.fn()
    emitRoomState({ emit, handshake: { auth: {} } } as unknown as RoomSocket, state)
    expect(emit).toHaveBeenCalledExactlyOnceWith('room_state', state)
  })
})
