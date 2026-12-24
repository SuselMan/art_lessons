import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect } from 'vitest'
import type { Operation, OperationDraft } from '@grafetto/shared'
import { board, lesson, stamp } from '../server/src/rooms/conflict.testFixture'
import { operationRejectReason } from '../server/src/rooms/operationGate'
import { replayLayerState } from './src/lib/layers/layers'
import { replayAnnotations } from './src/lib/annotations/annotations'
import { reviewDoneOperations } from './src/lib/annotations/reviewHistory'

export const times = [['short', 60000], ['long', 60001]] as const
const html = readFileSync(new URL('../../docs/qa/conflict-matrix.html', import.meta.url), 'utf8')
const model = html.split('<script>')[1].split('const $=')[0]
const decision: (a: string, b: string, long: boolean) => number = runInNewContext(model + `
  ;(a,b,long) => decide(ops.findIndex(o=>o[0]===a),ops.findIndex(o=>o[0]===b),long).mode
`, {}, { timeout: 2000 })

export function rule(a: Operation, b: Operation, elapsed: number) {
  return decision(a.type, b.type, elapsed > 60000)
}

export const layerId = 'sky'
export const add = { type: 'layer_add', layerId, name: 'Sky' } satisfies OperationDraft
export const folder = { type: 'folder_add', layerId: 'group', name: 'Group' } satisfies OperationDraft
export const note: OperationDraft = { type: 'annotation_add', annotationId: 'n',
  shape: { kind: 'text', x: 1, y: 1, color: '#000000', size: 12, text: 'initial' } }
export const notes: OperationDraft[] = [
  { ...note, annotationId: 'new' },
  { type: 'annotation_update', annotationId: 'n', patch: { text: 'edit' } },
  { type: 'annotation_delete', annotationIds: ['n'] },
]
export const dry: OperationDraft = { type: 'paper_dry' }
export const background: OperationDraft = { type: 'layer_background_color', color: '#abcdef' }
export const locks: OperationDraft[] = [
  { type: 'layer_lock', layerId, locked: true },
  { type: 'layer_owner_lock', layerId, locked: true },
]
export const properties: OperationDraft[] = [
  { type: 'layer_rename', layerId, name: 'Cloud' },
  { type: 'layer_opacity', layerId, opacity: 0.4 },
  { type: 'layer_style', layerId, clipped: true },
  { type: 'layer_visibility', layerId, visible: false },
]
export function request(draft: OperationDraft, user: string, head: number, id: string) {
  const op = { ...stamp(draft, user), id }
  op.reviewedSeq = head
  delete op.seq
  if (op.type === 'layer_transform') op.transforms = [{ ...op.transforms[0], layerId }]
  if ('layerId' in op && op.layerId === 'layer-1') op.layerId = layerId
  if ('visibleSeq' in op) op.visibleSeq = head
  return op
}

export function record(log: Operation[]) {
  const state = board(log)
  for (const op of log) {
    if (op.type === 'layer_owner_lock') state.lockedLayerIds = new Set([op.layerId])
    if (op.type === 'layer_lock') state.sharedLockedLayerIds = new Set([op.layerId])
  }
  return state
}
export async function admit(log: Operation[], op: Operation) {
  return operationRejectReason(record(log), lesson, op.userId, op)
}
export const tree = (log: Operation[]) => replayLayerState({ items: {}, rootOrder: [], activeId: '', selectedIds: [] }, log)
export const annotations = (log: Operation[]) => replayAnnotations(reviewDoneOperations(log)).items

// Supply the expected operations separately from the received log.
export function checkEffects(log: Operation[], expected: Operation[]) {
  const layers = tree(log)
  const items = annotations(log)
  for (const op of expected) {
    switch (op.type) {
      case 'layer_add':
      case 'folder_add':
        expect(layers.items[op.layerId]).toMatchObject({ kind: op.type === 'layer_add' ? 'layer' : 'folder' })
        break
      case 'layer_delete':
        for (const id of op.layerIds) expect(layers.items[id]).toBeUndefined()
        break
      case 'layer_visibility': expect(layers.items[layerId].visible).toBe(op.visible); break
      case 'layer_opacity': expect(layers.items[layerId].opacity).toBe(op.opacity); break
      case 'layer_style': if ('clipped' in op) expect(layers.items[layerId]).toMatchObject({ clipped: op.clipped }); break
      case 'layer_rename': expect(layers.items[layerId].name).toBe(op.name); break
      case 'layer_background_color': expect(layers.backgroundColor).toBe(op.color); break
      case 'layer_lock': expect(layers.items[layerId].locked).toBe(true); break
      case 'layer_owner_lock': expect(layers.items[layerId].ownerLocked).toBe(true); break
      case 'annotation_add': expect(items[op.annotationId]).toMatchObject(op.shape); break
      case 'annotation_update': expect(items[op.annotationId]).toMatchObject(op.patch); break
      case 'annotation_delete':
        for (const id of op.annotationIds) expect(items[id]).toBeUndefined()
        break
      default: expect(log.find(entry => entry.id === op.id)).toMatchObject(op)
    }
  }
}
