import { assignmentLayerId } from '@grafetto/shared'

import type { ILayerBuffer } from './ILayerBuffer'

export interface LayerBuffers extends Iterable<[string, ILayerBuffer]> {
  get(id: string): ILayerBuffer | undefined
  has(id: string): boolean
  set(id: string, buffer: ILayerBuffer): void
  delete(id: string): boolean
  clear(): void
  keys(): IterableIterator<string>
  values(): IterableIterator<ILayerBuffer>
  forEach(work: (buffer: ILayerBuffer, id: string) => void): void
}

/** A scoped editing and replay view of the renderer's resident layers. */
export class AssignmentLayerBuffers implements LayerBuffers {
  private readonly ids = new Set<string>()
  private readonly prefix: string

  private readonly scene: Map<string, ILayerBuffer>

  constructor(folderId: string, scene: Map<string, ILayerBuffer>) {
    this.scene = scene
    this.prefix = assignmentLayerId(folderId, '')
  }

  get(id: string) { return this.ids.has(id) ? this.scene.get(id) : undefined }
  has(id: string) { return this.ids.has(id) }
  keys() { return this.ids.keys() }

  set(id: string, buffer: ILayerBuffer) {
    if (!id.startsWith(this.prefix) || id === this.prefix) throw new Error('Layer is outside the assignment folder')
    this.ids.add(id)
    this.scene.set(id, buffer)
  }

  delete(id: string) {
    if (!this.ids.delete(id)) return false
    this.scene.delete(id)
    return true
  }

  clear() {
    for (const id of this.ids) this.scene.delete(id)
    this.ids.clear()
  }

  forEach(work: (buffer: ILayerBuffer, id: string) => void) {
    for (const [id, buffer] of this) work(buffer, id)
  }

  *values() {
    for (const [, buffer] of this) yield buffer
  }

  *[Symbol.iterator]() {
    for (const id of this.ids) {
      const buffer = this.scene.get(id)
      if (buffer) yield [id, buffer] as [string, ILayerBuffer]
    }
  }
}
