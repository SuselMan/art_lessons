import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { BACKGROUND_LAYER_ID, IMPLICIT_LAYER_IDS, type LayerState, type Operation, type ServerToClientEvents } from '@grafetto/shared'

import { PencilEngine, type PencilEngineAPI } from '../../engine'
import { hexToRgb } from '../../lib/browser/color'
import { computeCompositeOrder, replayLayerState } from '../../lib/layers/layers'
import { makeInitialLayerState } from '../../stores/slices/layerSlice'
import { useRoomStore } from '../../stores/roomStore'
import type { RoomSocket } from './net/roomSocket'
import { restoreLatestSnapshot } from './net/snapshotRestore'

type FolderState = Parameters<ServerToClientEvents['class_folder_state']>[0]

function canReplay(operation: Operation, seen: ReadonlySet<string>): boolean {
  switch (operation.type) {
    case 'stroke': return operation.tool === 'pencil' || operation.tool === 'eraser'
    case 'operation_revoke':
    case 'operation_undo':
    case 'operation_redo': return seen.has(operation.targetOpId)
    case 'folder_add':
    case 'layer_add':
    case 'layer_delete':
    case 'layer_move':
    case 'layer_opacity':
    case 'layer_background_color':
    case 'layer_visibility':
    case 'layer_style':
    case 'layer_rename':
    case 'layer_owner_lock':
    case 'layer_lock':
    case 'layer_clear': return true
    default: return false
  }
}

function applyOrder(engine: PencilEngine, base: LayerState, operations: Operation[]) {
  const state = replayLayerState(base, operations)
  engine.setActiveLayer(state.activeId)
  engine.setCompositeOrder(computeCompositeOrder(state),
    state.backgroundColor ? hexToRgb(state.backgroundColor) : undefined,
    state.items[BACKGROUND_LAYER_ID]?.visible ?? true)
}

interface ResidentFolder {
  engine: PencilEngine
  base: LayerState | null
  snapshotSeq: number | null
  watermark: number
  operations: Operation[]
  seen: Set<string>
  ready: boolean
  abort: AbortController
}

export function useDrawingFolders(
  engineRef: RefObject<PencilEngineAPI | null>, socketRef: RefObject<RoomSocket | null>,
  connected: boolean, enabled: boolean, requested: string, engineEpoch: number,
) {
  const folders = useRef(new Map<string, ResidentFolder>())
  const watched = useRef(new Set<string>())
  const retire = useCallback((id: string) => {
    const folder = folders.current.get(id)
    if (!folder) return
    folder.abort.abort()
    folder.engine.discardDrawingFolder(id)
    folders.current.delete(id)
  }, [])

  const activate = useCallback((
    origin: string, id: string, watermark: number | undefined,
    previous: Omit<ResidentFolder, 'engine' | 'ready' | 'abort'> | null,
  ) => {
    const folder = folders.current.get(id)
    if (!folder?.ready || folder.engine !== engineRef.current || folder.watermark !== watermark) return null
    if (!folder.engine.activateDrawingFolder(origin, id)) return null
    folders.current.delete(id)
    if (previous && watched.current.has(origin)) {
      folders.current.set(origin, { ...previous, engine: folder.engine, ready: true, abort: new AbortController() })
    } else folder.engine.discardDrawingFolder(origin)
    return folder
  }, [engineRef])

  useEffect(() => {
    const socket = socketRef.current
    const engine = engineRef.current
    if (!enabled || !connected || !socket || !(engine instanceof PencilEngine)) return
    const requestedIds = new Set(requested ? requested.split(',') : [])
    watched.current = requestedIds
    for (const id of folders.current.keys()) if (!requestedIds.has(id) || folders.current.get(id)?.engine !== engine) retire(id)
    const receive = (state: FolderState) => {
      const id = state.boardId
      if (!requestedIds.has(id) || id === useRoomStore.getState().boardId) return
      retire(id)
      const seen = new Set<string>()
      if (state.snapshot?.replayStructure || state.snapshot?.historyLayers?.length) return
      for (const operation of state.operations) {
        if ((operation.seq ?? 0) <= (state.snapshot?.seq ?? 0) || !canReplay(operation, seen)) return
        seen.add(operation.id)
      }
      const folder: ResidentFolder = {
        engine, base: null, snapshotSeq: state.snapshot?.seq ?? null, watermark: state.watermark,
        operations: [...state.operations], seen, ready: false, abort: new AbortController(),
      }
      folders.current.set(id, folder)
      const current = () => folders.current.get(id) === folder && engineRef.current === engine
        && id !== useRoomStore.getState().boardId
      const draw = (work: () => void, reset = false) => {
        if (!current() || !engine.prepareDrawingFolder(id, work, reset)) throw new DOMException('Folder unavailable', 'AbortError')
      }
      void (async () => {
        if (state.snapshot) {
          const outcome = await restoreLatestSnapshot(id, {
            beginLayers: base => {
              folder.base = base
              draw(() => engine.setBaseLayers(Object.values(base.items).filter(item => item.kind === 'layer').map(item => item.id)), true)
            },
            applyLayer: (layerId, tiles, seq) => {
              draw(() => { void engine.restoreLayerFromSnapshot(layerId, tiles, seq) })
            },
          }, { snapshot: state.snapshot, signal: folder.abort.signal })
          if (outcome.status !== 'restored') throw Error('Folder snapshot unavailable')
        } else draw(() => engine.setBaseLayers(IMPLICIT_LAYER_IDS), true)
        const base = folder.base ?? makeInitialLayerState()
        draw(() => {
          for (const operation of folder.operations) engine.appendOperation(operation, 'remote')
          applyOrder(engine, base, folder.base ? engine.getOperationsSinceRestore() : engine.getOperations())
        })
        folder.ready = true
      })().catch(() => { if (folders.current.get(id) === folder) retire(id) })
    }

    const update: ServerToClientEvents['class_folder_operation'] = ({ boardId, operation }) => {
      const folder = folders.current.get(boardId)
      if (!folder || boardId === useRoomStore.getState().boardId) return
      const seq = operation.seq ?? 0
      if (seq <= folder.watermark) return
      if (seq !== folder.watermark + 1 || !canReplay(operation, folder.seen)) return retire(boardId)
      folder.seen.add(operation.id)
      folder.operations.push(operation)
      folder.watermark = seq
      if (!folder.ready) return
      try {
        if (!engine.prepareDrawingFolder(boardId, () => {
          engine.appendOperation(operation, 'remote')
          applyOrder(engine, folder.base ?? makeInitialLayerState(),
            folder.base ? engine.getOperationsSinceRestore() : engine.getOperations())
        }, false)) retire(boardId)
      } catch {
        retire(boardId)
      }
    }

    socket.on('class_folder_state', receive)
    socket.on('class_folder_operation', update)
    socket.emit('watch_class_folders', [...requestedIds])
    return () => {
      socket.off('class_folder_state', receive)
      socket.off('class_folder_operation', update)
      if (socket.connected) socket.emit('watch_class_folders', [])
      for (const id of watched.current) retire(id)
      watched.current.clear()
    }
  }, [connected, enabled, engineEpoch, engineRef, requested, retire, socketRef])

  const isPrepared = (id: string) => {
    const folder = folders.current.get(id)
    return folder?.ready === true && folder.engine === engineRef.current
  }
  return { activate, isPrepared }
}
