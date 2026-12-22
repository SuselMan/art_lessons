import { useEffect, useRef, type RefObject } from 'react'

import type { LayerState, Operation, RejectReason } from '@grafetto/shared'

import type { PencilEngineAPI } from '../../engine'
import { prepareBrushPresets } from '../../lib/api/brushLibrary'
import { useRoomStore } from '../../stores/roomStore'
import { notifySourceRejected, notifyClearRejected, notifyDeleteRejected } from './useBoardOutbox'
import { AssignmentCanvasViews } from './assignmentCanvasViews'
import { fetchFolderSnapshot } from './net/assignmentSnapshots'
import { createAssignmentCanvasOutbox } from './net/assignmentCanvasOutbox'
import { subscribeToAssignmentCanvases } from './net/assignmentCanvasStream'
import type { Outbox } from './net/outbox'
import type { RoomSocket } from './net/roomSocket'

interface Dependencies {
  onProtectedUndo: (id: string, reason: RejectReason) => boolean
  onProtectedRedo: (id: string, reason: RejectReason) => boolean
  boardId: string | null
  lessonId: string | null
  ready: boolean
  engineEpoch: number
  engineRef: RefObject<PencilEngineAPI | null>
  socketRef: RefObject<RoomSocket | null>
  assignmentBaseRef: RefObject<LayerState | null>
  setShown: (id: string | null) => void
  syncLayers: () => void
  resolveTransform: (id: string) => void
}

export function useAssignmentCanvases(deps: Dependencies) {
  const { boardId, lessonId, ready, engineEpoch, engineRef, socketRef, assignmentBaseRef,
    onProtectedUndo, onProtectedRedo, setShown, syncLayers, resolveTransform } = deps
  const runtime = useRef<{
    visibleSeq: () => number
    active: () => string | null
    route: (id: string) => boolean
    restoreTransport: () => Promise<void>
    defer: (apply: () => void) => void
    outbox: () => Outbox | undefined
  } | null>(null)
  const wanted = useRef<string | null>(null)

  useEffect(() => {
    const engine = engineRef.current
    const socket = socketRef.current
    if (!boardId || !lessonId || !ready || !engine || !socket) return

    const views = new AssignmentCanvasViews(engine, boardId)
    const outboxes = new Map<string, Outbox>()
    const loading = new Set<string>()
    const dirty = new Set<string>()
    const parked: (() => void)[] = []
    let frame = 0
    let disposed = false
    let restoringTransport = false
    let brushWork = Promise.resolve()

    const select = (id: string | null) => {
      if (id === views.activeId) return true
      if (!views.select(id, useRoomStore.getState().layerState)) return false
      assignmentBaseRef.current = id ? views.getBase(id) ?? null : null
      useRoomStore.setState({ assignmentCanvasId: id })
      setShown(id)
      socket.emit('view_assignment_canvas', { folderId: id })
      if (!id) for (const apply of parked.splice(0)) apply()
      syncLayers()
      engine.setActiveLayer(useRoomStore.getState().layerState.activeId)
      return true
    }

    const processFrame = () => {
      frame = 0
      const next = wanted.current
      const known = useRoomStore.getState().boards
      if (next && !known.some(board => board.id === next && board.canvasFolder)) wanted.current = null
      if (views.activeId && !known.some(board => board.id === views.activeId && board.canvasFolder)) {
        select(null)
      }
      for (const [id, outbox] of outboxes) {
        if (known.some(board => board.id === id && board.canvasFolder) || views.activeId === id) continue
        stream.discard(id)
        views.remove(id)
        outbox.dispose()
        outboxes.delete(id)
        loading.delete(id)
        dirty.delete(id)
      }
      const id = dirty.values().next().value
      if (id && views.update(id)) {
        dirty.delete(id)
        if (id === views.activeId) syncLayers()
      } else if (id) {
        dirty.delete(id)
        dirty.add(id)
      }
      const selected = restoringTransport || select(wanted.current)
      if (dirty.size || (!selected && !loading.has(wanted.current ?? ''))) schedule()
    }
    const schedule = () => {
      if (!disposed && !frame) frame = requestAnimationFrame(processFrame)
    }

    const stream = subscribeToAssignmentCanvases(socket, (id, operation) => {
      brushWork = brushWork.then(async () => {
        await prepareBrushPresets(['preset' in operation ? operation.preset : undefined],
          [operation.type === 'stroke' ? operation.brushSource : undefined])
        if (disposed || !outboxes.has(id)) return
        views.enqueue(id, operation)
        dirty.add(id)
        schedule()
      }).catch(error => console.error('Assignment canvas brush preparation failed', error))
    })

    const loadBoard = (id: string, name: string, retry = true) => {
      if (outboxes.has(id)) return
      views.add(id, name)
      loading.add(id)
      const outbox = createAssignmentCanvasOutbox(lessonId, id,
        () => socketRef.current === socket ? socket : null,
        (op, result) => {
          if (views.activeId === id) resolveTransform(op.id)
          if (!result.ok && views.activeId === id && (op.type === 'layer_move' || op.type === 'layer_merge' || op.type === 'layer_duplicate')) notifySourceRejected(op.type, result.reason)
          else if (!result.ok && op.type === 'operation_undo' && views.activeId === id &&
            onProtectedUndo(op.targetOpId, result.reason)) return
          else if (!result.ok && op.type === 'layer_delete' && views.activeId === id) notifyDeleteRejected(result.reason === 'stale_delete')
          else if (!result.ok && op.type === 'operation_redo' && views.activeId === id &&
            onProtectedRedo(op.targetOpId, result.reason)) return
          else if (!result.ok && op.type === 'layer_clear' && views.activeId === id) notifyClearRejected(result.reason === 'stale_clear')
          else if (!result.ok) console.warn('Assignment operation refused', result.reason)
        }, () => views.visibleSeqFor(id))
      outboxes.set(id, outbox)

      const load = async () => {
        const allowed = await stream.prepare(id).catch(error => {
          console.warn('Assignment canvas history unavailable', error)
          return false
        })
        await brushWork
        if (disposed || outboxes.get(id) !== outbox) return
        loading.delete(id)
        if (!allowed) {
          stream.discard(id)
          views.remove(id)
          outbox.dispose()
          outboxes.delete(id)
          dirty.delete(id)
          if (wanted.current === id) {
            // A click can race a failed preload. Start with a clean history
            // so a partially read page cannot be applied twice.
            if (retry) loadBoard(id, name, false)
            else wanted.current = views.activeId
          }
          return
        }
        const snapshot = await fetchFolderSnapshot(lessonId,id).catch(() => undefined)
        if (disposed || outboxes.get(id) !== outbox) return
        views.markLoaded(id,snapshot)
        dirty.add(id)
        schedule()
        await outbox.hydrate()
        await outbox.resendAll()
      }
      void load().catch(error => console.error('Assignment canvas outbox unavailable', error))
    }

    const syncRoster = (previous: ReturnType<typeof useRoomStore.getState>['boards'] = []) => {
      for (const board of useRoomStore.getState().boards) {
        if (board.canvasFolder && !previous.some(old => old.id === board.id && old.canvasFolder)) {
          loadBoard(board.id, board.name)
        }
      }
      schedule()
    }
    const unsubscribe = useRoomStore.subscribe((state, prev) => {
      if (state.boards !== prev.boards) syncRoster(prev.boards)
    })
    syncRoster()

    const publishTimer = setInterval(() => views.publish(lessonId),1000)
    runtime.current = {
      visibleSeq: () => views.visibleSeq,
      active: () => views.activeId,
      route(id) {
        const scope = useRoomStore.getState().boards.find(board => board.id === id && board.canvasFolder)
        wanted.current = scope ? id : null
        if (scope) loadBoard(scope.id, scope.name)
        if (!select(wanted.current)) schedule()
        return Boolean(scope) || id === boardId
      },
      async restoreTransport() {
        restoringTransport = true
        while (!disposed && !select(null)) {
          await new Promise<void>(resolve => setTimeout(resolve, 16))
        }
      },
      defer(apply) {
        if (views.activeId) parked.push(apply)
        else apply()
      },
      outbox: () => outboxes.get(views.activeId ?? ''),
    }
    return () => {
      clearInterval(publishTimer)
      disposed = true
      runtime.current = null
      cancelAnimationFrame(frame)
      unsubscribe()
      stream.close()
      for (const [id, outbox] of outboxes) {
        views.remove(id)
        outbox.dispose()
      }
      assignmentBaseRef.current = null
      useRoomStore.setState({ assignmentCanvasId: null })
      setShown(null)
    }
  }, [boardId, lessonId, ready, engineEpoch, engineRef, socketRef, assignmentBaseRef, setShown, syncLayers, resolveTransform, onProtectedUndo, onProtectedRedo])
  return { runtime, wanted }
}

export function sendAssignmentOperation(outbox: Outbox | undefined, operation: Operation): boolean {
  if (!outbox) return false
  void outbox.enqueue(operation)
  return true
}
