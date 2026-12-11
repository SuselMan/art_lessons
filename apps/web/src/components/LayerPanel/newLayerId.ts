import { assignmentLayerId } from '@grafetto/shared'
import { nanoid } from 'nanoid'

import { useRoomStore } from '../../stores/roomStore'

export function newLayerId(): string {
  const id = nanoid(8)
  const { assignmentCanvasId } = useRoomStore.getState()
  return assignmentCanvasId ? assignmentLayerId(assignmentCanvasId, id) : id
}
