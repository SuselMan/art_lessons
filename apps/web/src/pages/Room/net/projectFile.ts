import { BACKGROUND_LAYER_ID, INITIAL_LAYER_ID, type BoardSummary, type LayerState, type Operation } from '@grafetto/shared'
import { PencilEngine, doneOperationsFromHistory, type PencilEngineAPI } from '../../../engine'
import { fetchBrushHistory } from './snapshotRestore'
import { makeInitialLayerState } from '../../../stores/slices/layerSlice'
import type { RoomInfo } from '../../../stores/slices/roomSlice'
import { hexToRgb } from '../../../lib/browser/color'
import { boardFile, decodeBoard, type BoardFile } from '../../../lib/layers/boardFile'
import { computeCompositeOrder, replayLayerState } from '../../../lib/layers/layers'

interface ProjectFile {
  format: 'grafetto-project-1'
  pages: BoardFile[]
}

async function renderPage(board: BoardSummary, room: RoomInfo) {
  let cursor = 2147483647
  const pages: Operation[][] = []
  do {
    const ops = await fetchBrushHistory(board.id, { beforeSeq: cursor, limit: 250 })
    if (!ops.length) break
    if (!ops[0].seq || ops[0].seq >= cursor) throw Error('Invalid project history')
    cursor = ops[0].seq
    pages.push(ops)
  } while (cursor > 1)
  const history = pages.reverse().flat()
  if (history.some((op, i) => op.seq !== i + 1)) throw Error('Incomplete project history')
  const ops = doneOperationsFromHistory(history)
  const state = replayLayerState(makeInitialLayerState(), ops)
  const canvas = document.createElement('canvas')
  canvas.width = room.width
  canvas.height = room.height
  const replay = new PencilEngine(canvas, { pageWidth: room.width, pageHeight: room.height,
    paper: room.paper, gradientFibres: true, paperColor: room.paperColor ? hexToRgb(room.paperColor) : undefined })
  try {
    replay.setLocked(true)
    replay.setBaseLayers([INITIAL_LAYER_ID, BACKGROUND_LAYER_ID])
    await replay.paperReady()
    await replay.preloadImages(ops)
    for (const op of ops) replay.appendOperation(op, 'localReplay')
    replay.setCompositeOrder(computeCompositeOrder(state), undefined, true, new Set(), state.sheet)
    return boardFile(replay, state, { ...room, name: board.name })
  } finally { replay.destroy() }
}

export async function projectFile(engine: PencilEngineAPI, state: LayerState, room: RoomInfo, boards: BoardSummary[]) {
  if (room.infinite || boards.length > 64 || !boards.some(b => b.id === room.id)) throw Error('Invalid page list')
  const current = boardFile(engine, state, { ...room, name: boards.find(b => b.id === room.id)!.name })
  const blobs: Blob[] = []
  let size = 0
  for (const board of boards) {
    const blob = board.id === room.id ? current : await renderPage(board, room)
    size += blob.size
    if (size > 128 * 1024 * 1024 - 1024) throw Error('Project too large')
    blobs.push(blob)
  }
  return new Blob(['{"format":"grafetto-project-1","pages":[', ...blobs.flatMap((blob, i) => i ? [',', blob] : [blob]), ']}'],
    { type: 'application/json' })
}

export async function importProject(doc: ProjectFile, author: string) {
  if (!Array.isArray(doc.pages) || !doc.pages.length || doc.pages.length > 64) throw Error('Invalid project')
  const pages = []
  for (const page of doc.pages) {
    if (page.infinite || page.paper !== doc.pages[0].paper || page.paperColor !== doc.pages[0].paperColor ||
        !page.name?.trim() || page.name.length > 256) throw Error('Invalid page')
    pages.push(await decodeBoard(page))
  }
  const { openRoomSocket } = await import('./roomSocket')
  const { sendOperationWithTimeout } = await import('./sendOperation')
  const { createBoard } = await import('../../../lib/api/api')
  const socket = openRoomSocket({ roomStateChunks: true })
  const root = pages[0].room
  try {
    for (const [index, { room, ops }] of pages.entries()) {
      const result = index === 0
        ? await socket.timeout(30000).emitWithAck('create_room', { room: root, accessMode: 'invite_only', name: '' })
        : await socket.timeout(30000).emitWithAck('join_room', { roomId: (await createBoard(root.id, room.name)).id, name: '' })
      if (!result.ok || result.userId !== author) throw Error('Cannot create page')
      if (index && (room.canvasWidth !== root.canvasWidth || room.canvasHeight !== root.canvasHeight)) {
        ops.unshift({ type: 'layer_transform', transforms: [{ layerId: INITIAL_LAYER_ID, matrix: [1,0,0,1,0,0] }],
          sheet: { w: room.canvasWidth!, h: room.canvasHeight! } })
      }
      for (const draft of ops) {
        const ack = await sendOperationWithTimeout(socket, {
          ...draft, id: crypto.randomUUID(), userId: author, timestamp: Date.now(),
        }, 30000)
        if (!ack.ok) throw Error('Cannot import page')
      }
    }
    return root.id
  } finally { socket.disconnect() }
}
