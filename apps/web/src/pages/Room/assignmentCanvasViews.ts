import { assignmentLayerId, BACKGROUND_LAYER_ID, INITIAL_LAYER_ID, type LayerState, type Operation } from '@grafetto/shared'

import { FolderPublisher, type FolderSnapshot } from './net/assignmentSnapshots'
import type { PencilEngineAPI } from '../../engine'
import { hexToRgb } from '../../lib/browser/color'
import { computeCompositeOrder, insertAssignmentLayers, projectAssignmentLayers, replayLayerState } from '../../lib/layers/layers'
import { makeInitialLayerState } from '../../stores/slices/layerSlice'

interface Canvas {
  name: string
  base: LayerState
  state: LayerState
  pending: Operation[]
  loaded: boolean
  resident: boolean
  initialized: boolean
  head: number
  publisher: FolderPublisher
  snapshot?: FolderSnapshot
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

  // The last contiguous prefix includes a restored snapshot even with no replay tail.
  visibleSeqFor(id: string) { return this.folders.get(id)?.head ?? 0 }
  get visibleSeq() { return this.visibleSeqFor(this.activeFolder ?? '') }
  get activeId() { return this.activeFolder }

  add(id: string, name: string) {
    if (this.folders.has(id)) return
    const base = makeInitialLayerState()
    const initial = assignmentLayerId(id, INITIAL_LAYER_ID)
    base.items[initial] = { ...base.items[INITIAL_LAYER_ID], id: initial }
    delete base.items[INITIAL_LAYER_ID]
    base.rootOrder = [initial, BACKGROUND_LAYER_ID]
    base.activeId = initial
    this.folders.set(id, { name, base, state: base, pending: [], loaded: false, resident: false, initialized: false, head: 0, publisher: new FolderPublisher() })
  }

  enqueue(id: string, operation: Operation) {
    this.folders.get(id)?.pending.push(operation)
  }

  markLoaded(id: string, snapshot?: FolderSnapshot) {
    const folder = this.folders.get(id)
    if (!folder) return
    folder.loaded = true
    if (snapshot && snapshot.seq > 0 && snapshot.seq <= folder.pending.length &&
        folder.pending.slice(0,snapshot.seq).every((op,i) => op.seq === i+1)) folder.snapshot = snapshot
  }

  publish(lesson: string) {
    if (!this.activeFolder) return
    const folder = this.folders.get(this.activeFolder)
    if (!folder?.resident || folder.pending.length) return
    folder.publisher.observe(lesson,this.activeFolder,folder.head,this.engine)
  }

  private paint(id: string, folder: Canvas) {
    for (const op of folder.pending.splice(0, 32)) {
      if (op.seq === folder.head + 1) folder.head = op.seq
      if (op.seq === undefined || !this.engine.confirmOperation(op.id, op.seq)) {
        this.engine.appendOperation(op, 'remote')
      }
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
    if (!folder.initialized && folder.snapshot && this.engine.restoreAssignmentPrefix) {
      const snapshot = folder.snapshot
      try {
        const ready = this.engine.prepareAssignmentDrawingFolder(id, () => {
          this.engine.setBaseLayers([folder.base.activeId])
          this.engine.restoreAssignmentPrefix!(folder.pending.slice(0,snapshot.seq),snapshot.layers)
        },true)
        if (!ready) return false
        folder.initialized = true
        folder.pending.splice(0,snapshot.seq)
        folder.head = snapshot.seq
        folder.publisher.restored(snapshot.seq)
      } catch { /* The untouched authorized journal can recreate this folder. */ }
      folder.snapshot = undefined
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
