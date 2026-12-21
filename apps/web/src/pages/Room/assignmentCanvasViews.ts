import { assignmentLayerId, BACKGROUND_LAYER_ID, INITIAL_LAYER_ID, type LayerState, type Operation } from '@grafetto/shared'

import type { PencilEngineAPI } from '../../engine'
import { hexToRgb } from '../../lib/browser/color'
import { computeCompositeOrder, insertAssignmentLayers, projectAssignmentLayers, replayLayerState } from '../../lib/layers/layers'
import { makeInitialLayerState } from '../../stores/slices/layerSlice'

interface Canvas {
  name: string
  base: LayerState
  state: LayerState
  visibleSeq: number
  pending: Operation[]
  loaded: boolean
  resident: boolean
  initialized: boolean
}

/** Maintains the hidden roots of one lesson's scene. The selected scope
 * determines which layers are composited, and which log receives editing. */
export class AssignmentCanvasViews {
  private readonly folders = new Map<string, Canvas>()
  private lessonLayers = makeInitialLayerState()
  private activeFolder: string | null = null

  private readonly engine: PencilEngineAPI
  private readonly transportBoard: string

  constructor(engine: PencilEngineAPI, transportBoard: string) {
    this.engine = engine
    this.transportBoard = transportBoard
  }

  get visibleSeq() { return this.folders.get(this.activeFolder ?? '')?.visibleSeq ?? 0 }
  get activeId() { return this.activeFolder }

  add(id: string, name: string) {
    if (this.folders.has(id)) return
    const base = makeInitialLayerState()
    const initial = assignmentLayerId(id, INITIAL_LAYER_ID)
    base.items[initial] = { ...base.items[INITIAL_LAYER_ID], id: initial }
    delete base.items[INITIAL_LAYER_ID]
    base.rootOrder = [initial, BACKGROUND_LAYER_ID]
    base.activeId = initial
    this.folders.set(id, { name, base, state: base, visibleSeq: 0, pending: [], loaded: false, resident: false, initialized: false })
  }

  enqueue(id: string, operation: Operation) {
    this.folders.get(id)?.pending.push(operation)
  }

  markLoaded(id: string) {
    const folder = this.folders.get(id)
    if (folder) folder.loaded = true
  }

  private paint(id: string, folder: Canvas) {
    for (const op of folder.pending.splice(0, 32)) {
      if (op.seq === undefined || !this.engine.confirmOperation(op.id, op.seq)) {
        this.engine.appendOperation(op, 'remote')
      }
      if (op.seq !== undefined) folder.visibleSeq = op.seq
    }
    folder.state = replayLayerState(folder.base, this.engine.getOperations())
    this.lessonLayers = insertAssignmentLayers(this.lessonLayers, id, folder.name, folder.state)
    this.compose(id, folder)
  }

  private compose(id: string, folder: Canvas) {
    const layers = projectAssignmentLayers(this.lessonLayers, id)
    this.engine.setCompositeOrder(computeCompositeOrder(layers),
      folder.state.backgroundColor ? hexToRgb(folder.state.backgroundColor) : undefined,
      folder.state.items[BACKGROUND_LAYER_ID]?.visible ?? true)
  }

  /** Render a bounded batch between frames so preload yields to the editor. */
  update(id: string): boolean {
    const folder = this.folders.get(id)
    if (!folder?.loaded) return false
    if (folder.resident && folder.pending.length === 0) return true
    if (this.activeFolder === id) {
      this.paint(id, folder)
      return folder.pending.length === 0
    }
    const prepared = this.engine.prepareAssignmentDrawingFolder(id, () => {
      if (!folder.initialized) this.engine.setBaseLayers([folder.base.activeId])
      this.paint(id, folder)
    }, !folder.initialized)
    folder.initialized ||= prepared
    folder.resident ||= prepared && folder.pending.length === 0
    return folder.resident
  }

  select(id: string | null, baseLessonLayers?: LayerState): boolean {
    if (id === this.activeFolder) return true
    const folder = id === null ? undefined : this.folders.get(id)
    if (id !== null && !folder?.resident) return false
    if (!this.engine.activateDrawingFolder(this.activeFolder ?? this.transportBoard, id ?? this.transportBoard)) return false
    if (baseLessonLayers && this.activeFolder === null) {
      this.lessonLayers = baseLessonLayers
      for (const [folderId, canvas] of this.folders) {
        if (canvas.resident) this.lessonLayers = insertAssignmentLayers(this.lessonLayers, folderId, canvas.name, canvas.state)
      }
    }
    this.activeFolder = id
    if (id !== null && folder) this.compose(id, folder)
    return true
  }

  getBase(id: string) { return this.folders.get(id)?.base }

  async preview(id: string) {
    const folder = this.folders.get(id)
    if (!folder?.resident) return null
    return this.engine.bakePreview(160, computeCompositeOrder(projectAssignmentLayers(this.lessonLayers, id)))
  }

  remove(id: string): boolean {
    if (this.activeFolder === id && !this.select(null)) return false
    this.folders.delete(id)
    this.engine.discardDrawingFolder(id)
    const root = assignmentLayerId(id, '')
    this.lessonLayers = {
      ...this.lessonLayers,
      items: Object.fromEntries(Object.entries(this.lessonLayers.items).filter(([layerId]) => !layerId.startsWith(root))),
      rootOrder: this.lessonLayers.rootOrder.filter(layerId => layerId !== root),
    }
    return true
  }
}
