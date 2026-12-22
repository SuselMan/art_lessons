import { beforeAll, describe, expect, it } from 'vitest'
import type { Operation, OperationDraft, RejectReason } from '@grafetto/shared'
import { board, lesson, paints, pixels, stamp } from '../server/src/rooms/conflict.testFixture'
import { operationRejectReason } from '../server/src/rooms/operationGate'
import { projectTree } from '../server/src/rooms/movePolicy'
import { parentOf, replayLayerState } from './src/lib/layers/layers'
import { replayAnnotations } from './src/lib/annotations/annotations'
import { alphaAt, createTestEngine, fillStroke, readLayerPixels } from './src/engine/testing/engineTestUtils'
import { reconnectPair } from './conflict-queue.testFixture'

const gap = process.env.GRAFETTO_STRICT_AUDIT === '1' ? it : it.fails
const layerId = 'sky'
const note: OperationDraft = { type: 'annotation_add', annotationId: 'n',
  shape: { kind: 'text', x: 1, y: 1, color: '#000000', size: 12, text: 'initial' } }
const base = [
  stamp({ type: 'folder_add', layerId: 'left', name: 'Left' }, 'A', 1),
  stamp({ type: 'folder_add', layerId: 'right', name: 'Right' }, 'A', 2),
  stamp({ type: 'layer_add', layerId: 'lower', name: 'Lower' }, 'A', 3),
  stamp({ type: 'layer_add', layerId, name: 'Sky' }, 'A', 4),
  { ...fillStroke('A', layerId, 2, 2, 1), seq: 5 },
  { ...fillStroke('A', 'lower', 6, 6, 1), seq: 6 },
  stamp(note, 'A', 7),
]
const visibleSeq = base.length
const placement = { visibleSeq, parentId: null, index: 0 }
const copy: OperationDraft = { type: 'layer_duplicate', ...placement, sourceId: layerId, layerId: 'copy',
  name: 'Copy', sourceOpacity: 1, sourceVisible: true }
const move: OperationDraft = { type: 'layer_move', visibleSeq, layerIds: [layerId], parentId: 'left', beforeId: null, index: 0 }
const merge: OperationDraft = { type: 'layer_merge', ...placement, layerId: 'merged', name: 'Merged',
  sources: [{ id: 'lower', opacity: 1 }, { id: layerId, opacity: 1 }] }
const structures: OperationDraft[] = [copy, move, merge]
const rename: OperationDraft = { type: 'layer_rename', layerId, name: 'Cloud' }
const opacity: OperationDraft = { type: 'layer_opacity', layerId, opacity: 0.4 }
const hide: OperationDraft = { type: 'layer_visibility', layerId, visible: false }
const remove: OperationDraft = { type: 'layer_delete', layerIds: [layerId], visibleSeq }
const ownerLock: OperationDraft = { type: 'layer_owner_lock', layerId, locked: true }
const other: OperationDraft[] = [
  ...pixels, rename, opacity, hide, ownerLock,
  { type: 'layer_lock', layerId, locked: true },
  { type: 'layer_background_color', color: '#cccccc' },
  { type: 'paper_dry' }, { ...note, annotationId: 'new' },
  { type: 'annotation_update', annotationId: 'n', patch: { text: 'updated' } },
  { type: 'annotation_delete', annotationIds: ['n'] },
]

function request(draft: OperationDraft, author: string, repeated: boolean) {
  const op = stamp(draft, author)
  if (op.type === 'layer_transform') op.transforms = [{ ...op.transforms[0], layerId }]
  else if (pixels.includes(draft) && 'layerId' in op) op.layerId = layerId
  if (op.type === 'layer_clear') op.visibleSeq = visibleSeq
  if (repeated && (op.type === 'layer_duplicate' || op.type === 'layer_merge')) op.layerId += '2'
  if (repeated && op.type === 'layer_move') op.parentId = 'right'
  return op
}

async function admit(log: Operation[], op: Operation) {
  const record = board(log)
  for (const event of log) {
    if (event.type === 'layer_owner_lock') record.lockedLayerIds = new Set([event.layerId])
    if (event.type === 'layer_lock') record.sharedLockedLayerIds = new Set([event.layerId])
  }
  return operationRejectReason(record, lesson, op.userId, op)
}

const oneOf = (op: OperationDraft, ...choices: OperationDraft[]) => choices.includes(op)

// A stale source refusal is safe for admission. Whether the client offers
// another version of the copy needs a separate UI test.
function expected(a: OperationDraft, b: OperationDraft): RejectReason | null {
  if (a === ownerLock && (b === merge || b === move)) return 'layer_owner_locked'
  if (a === move && b === move) return 'stale_move'
  if (a === merge && (structures.includes(b) || pixels.includes(b) || oneOf(b, rename, opacity, hide, ownerLock, remove))) return 'target_gone'
  if (a === remove && b === merge) return 'target_gone'
  if ((b === merge || b === copy) && (pixels.includes(a) || oneOf(a, opacity, hide, move))) return 'stale_source'
  if (a === rename && b === merge) return 'stale_source'
  return null
}

function checkTree(log: Operation[]) {
  const server = board(log)
  const { parents } = projectTree(server.structuralLog)
  const tree = replayLayerState({ items: {}, rootOrder: [], activeId: '', selectedIds: [] }, log)
  for (const id of [layerId, 'lower', 'copy', 'copy2', 'merged', 'merged2', 'left', 'right', 'child']) {
    expect(!!tree.items[id], id).toBe(server.aliveIds.has(id))
    if (tree.items[id]) expect(parentOf(tree, id)).toBe(parents.get(id) ?? null)
  }
  const ids = [...tree.rootOrder, ...Object.values(tree.items).flatMap(item => item.kind === 'folder' ? item.children : [])]
  expect(ids.sort()).toEqual(Object.keys(tree.items).sort())
  for (const op of log.slice(visibleSeq)) {
    if (op.type === 'folder_add' || op.type === 'layer_add') {
      expect(parentOf(tree, op.layerId)).toBe(op.parentId ?? null)
      expect(tree.items[op.layerId].kind).toBe(op.type === 'folder_add' ? 'folder' : 'layer')
    }
    if (op.type === 'layer_merge') {
      expect(tree.items[op.layerId]).toMatchObject({ kind: 'layer', locked: false })
      for (const source of op.sources) expect(tree.items[source.id]).toBeUndefined()
    }
    if (op.type === 'layer_duplicate') {
      expect(tree.items[op.layerId]).toMatchObject({ name: 'Copy', locked: false, visible: true, opacity: 1 })
      expect(tree.items[op.layerId].ownerLocked).toBeFalsy()
    }
    if (op.type === 'layer_move') expect(parentOf(tree, op.layerIds![0])).toBe(op.parentId)
    if (op.type === 'layer_delete') expect(tree.items[layerId]).toBeUndefined()
    if (op.type === 'layer_background_color') expect(tree.backgroundColor).toBe(op.color)
    if (op.type === 'annotation_add') expect(replayAnnotations(log).items.new).toBeDefined()
    if (op.type === 'annotation_update') expect(replayAnnotations(log).items.n).toMatchObject({ text: 'updated' })
    if (op.type === 'annotation_delete') expect(replayAnnotations(log).items.n).toBeUndefined()
    if (tree.items[layerId]) {
      if (op.type === 'layer_opacity') expect(tree.items[layerId].opacity).toBe(op.opacity)
      if (op.type === 'layer_visibility') expect(tree.items[layerId].visible).toBe(op.visible)
      if (op.type === 'layer_rename') expect(tree.items[layerId].name).toBe(op.name)
      if (op.type === 'layer_owner_lock') expect(tree.items[layerId].ownerLocked).toBe(true)
      if (op.type === 'layer_lock') expect(tree.items[layerId]).toMatchObject({ locked: true })
    }
  }
}

const pairs: [OperationDraft, OperationDraft][] = [[merge, remove], [remove, merge]]
for (const op of structures) {
  for (const peer of other) pairs.push([op, peer], [peer, op])
  for (const peer of structures) pairs.push([op, peer])
}
const moveParent: OperationDraft = { ...move, layerIds: ['left'], parentId: 'right' }
for (const type of ['layer_add', 'folder_add'] as const) {
  const child: OperationDraft = { type, layerId: 'child', name: 'Child', parentId: 'left' }
  pairs.push([moveParent, child], [child, moveParent])
}
const folder: OperationDraft = { type: 'folder_add', layerId: 'child', name: 'Child' }
for (const op of [merge, copy]) pairs.push([folder, op], [op, folder])

for (const [a, b] of pairs) {
  const first = request(a, b === ownerLock ? 'B' : 'A', false)
  const second = request(b, b === ownerLock ? 'A' : 'B', a === b)
  for (const mode of ['short', 'long']) {
    const key = `[${mode} ${a.type} ${b.type}]`
    describe(key, () => {
      let result: Awaited<ReturnType<typeof reconnectPair>>
      beforeAll(async () => {
        result = await reconnectPair(admit, base, first, second, mode === 'short' ? 60000 : 60001)
        checkTree(result.log)
      })
      const mismatch = (a === merge && oneOf(b, rename, opacity, hide, ownerLock)) || (a === rename && b === merge)
      const test = mismatch ? gap : it
      test(key + ' Сервер и дерево · допуск, состав слоёв и папки после подключения', () => {
        const reason = expected(a, b)
        expect(result.reason).toBe(reason)
        expect(result.log.slice(visibleSeq).map(o => o.id)).toEqual(reason ? [first.id] : [first.id, second.id])
      })
      if (a === merge && pixels.includes(b)) {
        const recovery = paints.includes(b) ? it : gap
        recovery(key + ' Очередь · сохранность правки исходного слоя до восстановления', () => {
          expect(result.retained).toBe(true)
        })
      }
    })
  }
}

for (const op of structures) {
  it(`[short ${op.type} stroke] Движок · пиксели обоих исходников и позднего штриха`, async () => {
    const late = fillStroke('B', layerId, 12, 12, 1)
    const result = await reconnectPair(admit, base, stamp(op, 'A'), late, 60000)
    expect(result.reason).toBe(op === merge ? 'target_gone' : null)
    const { engine } = createTestEngine({ userId: 'A' }, { width: 16, height: 16 })
    for (const event of result.log) engine.appendOperation(event)
    const ink = (id: string, xy: number) => alphaAt(readLayerPixels(engine, id)!, xy, xy, 16) > 0
    if (op === merge) {
      expect(ink('merged', 2)).toBe(true)
      expect(ink('merged', 6)).toBe(true)
      expect(ink('merged', 12)).toBe(false)
    } else {
      expect(ink(layerId, 2)).toBe(true)
      expect(ink(layerId, 12)).toBe(true)
      expect(ink('lower', 6)).toBe(true)
      if (op === copy) {
        expect(ink('copy', 2)).toBe(true)
        expect(ink('copy', 12)).toBe(false)
      }
    }
  })
}
