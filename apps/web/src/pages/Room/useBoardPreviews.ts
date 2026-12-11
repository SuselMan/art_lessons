import { useEffect, useRef, useState, type RefObject } from 'react'

import type { ServerToClientEvents } from '@grafetto/shared'

import type { RoomSocket } from './net/roomSocket'

export interface BoardPreview {
  src: string
  updatedAt: string
}

export function useBoardPreviews(socketRef: RefObject<RoomSocket | null>, lessonId: string | null, enabled: boolean) {
  const previews = useRef(new Map<string, BoardPreview>())
  const [, refresh] = useState(0)

  useEffect(() => {
    const socket = socketRef.current
    if (!socket || !lessonId || !enabled) return
    const entries = previews.current
    const watch = () => { socket.emit('watch_class_previews', true) }
    const receive: ServerToClientEvents['class_preview'] = ({ boardId, bytes, updatedAt }) => {
      const previous = entries.get(boardId)
      if (previous && previous.updatedAt >= updatedAt) return
      if (previous) URL.revokeObjectURL(previous.src)
      entries.set(boardId, { src: URL.createObjectURL(new Blob([bytes], { type: 'image/webp' })), updatedAt })
      refresh(version => version + 1)
    }
    socket.on('room_state', watch)
    socket.on('class_preview', receive)
    if (socket.connected) watch()
    return () => {
      socket.off('room_state', watch)
      socket.off('class_preview', receive)
      if (socket.connected) socket.emit('watch_class_previews', false)
      for (const { src } of entries.values()) URL.revokeObjectURL(src)
      entries.clear()
    }
  }, [socketRef, lessonId, enabled])

  return previews.current
}
