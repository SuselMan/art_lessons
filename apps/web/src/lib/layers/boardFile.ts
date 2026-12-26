import { validImageHeader, validPlacement, type HomographyMatrixTuple, validLayerText, type LayerText, BACKGROUND_LAYER_ID, INITIAL_LAYER_ID, LAYER_BLEND_MODES, PAPER_TYPES,
  type LayerState, type LayerBlendMode, type OperationDraft, type PaperType } from '@grafetto/shared'
import { maskTargets } from './layers'
import { nanoid } from 'nanoid'
import type { PencilEngineAPI } from '../../engine'
import type { RoomInfo } from '../../stores/slices/roomSlice'

interface Plane {
  placed?: { width: number; height: number; matrix: HomographyMatrixTuple }
  text?: LayerText
  ref?: number
  maskFor?: number
  detachedMask?: boolean
  name: string
  visible: boolean
  opacity: number
  blendMode?: LayerBlendMode
  clipped?: boolean
  alphaLocked?: boolean
  children?: Plane[]
  image?: string
}
export interface BoardFile {
  format: 'grafetto-board-1'
  name: string
  paper: PaperType
  paperColor?: string
  backgroundColor?: string
  backgroundVisible: boolean
  infinite: boolean
  x: number
  y: number
  width: number
  height: number
  layers: Plane[]
}

export function boardFile(engine: PencilEngineAPI, state: LayerState, room: RoomInfo): Blob {
  const ids = Object.values(state.items).filter(i => i.kind === 'layer' && i.id !== BACKGROUND_LAYER_ID).map(i => i.id)
  const refs = Object.keys(state.items).filter(id => id !== BACKGROUND_LAYER_ID)
  const targets = maskTargets(state)
  const { planes, rect } = engine.readPlanes(ids)
  const canvas = document.createElement('canvas')
  canvas.width = rect.width
  canvas.height = rect.height
  const ctx = canvas.getContext('2d')!
  function stack(order: string[]): Plane[] {
    return order.filter(id => id !== BACKGROUND_LAYER_ID).map(id => {
      const item = state.items[id]
      const common = { ref: refs.indexOf(id), name: item.name, visible: item.visible, opacity: item.opacity }
      if (item.kind === 'folder') return { ...common, children: stack(item.children) }
      if (item.placed) {
        const { sourceId, width, height, matrix } = item.placed
        const source = engine.getOperations().find(op => op.id === sourceId)
        if (source?.type !== 'image_import' || !source.placement) throw Error('Missing image source')
        return { ...common, placed: { width, height, matrix }, image: source.image, blendMode: item.blendMode, clipped: item.clipped }
      }
      ctx.putImageData(planes.get(id)!, 0, 0)
      const image = canvas.toDataURL()
      if (image.length > 19 * 1024 * 1024 || image === 'data:,') throw Error('Layer too large')
      return { ...common, image, text: item.text, maskFor: targets.has(id) ? refs.indexOf(targets.get(id)!) : undefined,
        detachedMask: (item.maskFor && !targets.has(id)) || undefined, blendMode: item.blendMode, clipped: item.clipped, alphaLocked: item.alphaLocked }
    })
  }
  const doc: BoardFile = { format: 'grafetto-board-1', name: room.name, paper: room.paper,
    paperColor: room.paperColor, infinite: room.infinite, ...rect, backgroundColor: state.backgroundColor,
    backgroundVisible: state.items[BACKGROUND_LAYER_ID]?.visible ?? true, layers: stack(state.rootOrder) }
  const blob = new Blob([JSON.stringify(doc)], { type: 'application/json' })
  if (blob.size > 128 * 1024 * 1024) throw Error('Board too large')
  return blob
}

// Reconstruct commands from an allowlist. No source room, author, access settings or history.
export async function decodeBoard(doc: BoardFile) {
  const { width, height, x, y } = doc
  if (doc.format !== 'grafetto-board-1' || !PAPER_TYPES.includes(doc.paper) ||
      typeof doc.name !== 'string' || typeof doc.infinite !== 'boolean' || typeof doc.backgroundVisible !== 'boolean' ||
      ![width, height].every(n => Number.isInteger(n) && n >= (doc.infinite ? 1 : 100) && n <= (doc.infinite ? 8192 : 4096)) ||
      ![x, y].every(n => Number.isFinite(n) && Math.abs(n) < 1e8) ||
      [doc.paperColor, doc.backgroundColor].some(c => c !== undefined && (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c)))) throw Error('Invalid board')
  const ops: OperationDraft[] = []
  const refs = new Map<number, string>()
  function resolve(ref: number) {
    if (!Number.isInteger(ref) || ref < 0 || ref >= 512) throw Error('Invalid layer reference')
    if (!refs.has(ref)) refs.set(ref, nanoid())
    return refs.get(ref)!
  }
  const seen = new Set<number>()
  const targets = new Set<number>()
  const bases = new Set<number>()
  let count = 0, rasters = 0
  async function stack(items: Plane[], depth: number, parentId?: string) {
    if (depth > 32 || !Array.isArray(items)) throw Error('Invalid stack')
    for (const item of [...items].reverse()) {
      if (++count > 512 || typeof item.name !== 'string' || item.name.length > 512 ||
          typeof item.visible !== 'boolean' || !Number.isFinite(item.opacity) || item.opacity < 0 || item.opacity > 1 ||
          item.blendMode !== undefined && !LAYER_BLEND_MODES.includes(item.blendMode) ||
          [item.alphaLocked, item.clipped].some(v => v !== undefined && typeof v !== 'boolean')) throw Error('Invalid layer')
      const layerId = item.ref === undefined ? nanoid() : resolve(item.ref)
      if (item.ref !== undefined) {
        if (seen.has(item.ref)) throw Error('Invalid layer reference')
        seen.add(item.ref)
        if (item.maskFor === undefined && !item.detachedMask) bases.add(item.ref)
      }
      if (item.detachedMask !== undefined && (item.detachedMask !== true || item.maskFor !== undefined)) throw Error('Invalid mask')
      if (item.children !== undefined) {
        if (item.maskFor !== undefined || item.detachedMask) throw Error('Invalid folder mask')
        ops.push({ type: 'folder_add', layerId, parentId, name: item.name })
        await stack(item.children, depth + 1, layerId)
      } else {
        const image = item.image
        if (++rasters * width * height > 64 * 1024 * 1024 || typeof image !== 'string') throw Error('Invalid image')
        if (item.placed) {
          const { width: w, height: h, matrix } = item.placed
          if (item.text || item.maskFor !== undefined || item.detachedMask || item.alphaLocked ||
              !validPlacement(matrix, w, h) || !validImageHeader(image, w, h)) throw Error('Invalid placed image')
          const decoded = new Image()
          decoded.src = image
          await decoded.decode()
          if (decoded.naturalWidth !== w || decoded.naturalHeight !== h) throw Error('Image size mismatch')
          ops.push({ type: 'layer_add', layerId, parentId, name: item.name },
            { type: 'image_import', layerId, image, width: w, height: h, placement: matrix })
        } else {
          if (image.length > 19 * 1024 * 1024 || !image.startsWith('data:image/png;base64,iVBORw0KGgo')) throw Error('Invalid image')
          const header = atob(image.slice(22, 54))
          const size = new DataView(Uint8Array.from(header, c => c.charCodeAt(0)).buffer)
          if (size.getUint32(16) !== width || size.getUint32(20) !== height) throw Error('Invalid image size')
          const decoded = new Image()
          decoded.src = image
          await decoded.decode()
          if (decoded.naturalWidth !== width || decoded.naturalHeight !== height) throw Error('Image size mismatch')
          const maskFor = item.detachedMask ? layerId : item.maskFor === undefined ? undefined : resolve(item.maskFor)
          if (item.maskFor !== undefined) targets.add(item.maskFor)
          if (item.text !== undefined && !validLayerText(item.text)) throw Error('Invalid text')
          ops.push({ type: 'layer_add', ...(item.text && { textOnly: true }), maskFor, layerId, parentId, name: item.name },
            { type: 'image_import', ...(item.text && { text: item.text }), layerId, image, width, height, x: doc.infinite ? x : 0, y: doc.infinite ? y : 0 })
        }
        if (item.blendMode) ops.push({ type: 'layer_style', layerId, blendMode: item.blendMode })
        if (item.alphaLocked) ops.push({ type: 'layer_style', layerId, alphaLocked: true })
        if (item.clipped) ops.push({ type: 'layer_style', layerId, clipped: true })
      }
      if (!item.visible) ops.push({ type: 'layer_visibility', layerId, visible: false })
      if (item.opacity !== 1) ops.push({ type: 'layer_opacity', layerId, opacity: item.opacity })
    }
  }
  await stack(doc.layers, 0)
  for (const target of targets) if (!bases.has(target)) throw Error('Missing mask base')
  if (!rasters) throw Error('Empty board')
  ops.push({ type: 'layer_delete', layerIds: [INITIAL_LAYER_ID], visibleSeq: 0 })
  if (doc.backgroundColor) ops.push({ type: 'layer_background_color', color: doc.backgroundColor })
  if (!doc.backgroundVisible) ops.push({ type: 'layer_visibility', layerId: BACKGROUND_LAYER_ID, visible: false })
  const room = { id: nanoid(8), name: doc.name, paper: doc.paper, paperColor: doc.paperColor,
    infinite: doc.infinite, ...(!doc.infinite && { canvasWidth: width, canvasHeight: height }) }
  return { room, ops }
}
