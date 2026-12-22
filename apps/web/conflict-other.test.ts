import { beforeAll, describe, expect, it } from 'vitest'
import type { OperationDraft } from '@grafetto/shared'
import { edits, pixels, stamp } from '../server/src/rooms/conflict.testFixture'
import { reconnectPair } from './conflict-queue.testFixture'
import { add, admit, background, checkEffects, dry, folder, gap, layerId, locks, note,
  notes, properties, request, rule, times, tree } from './conflict-cases.testFixture'

const base = [stamp(add, 'B', 1), stamp(note, 'B', 2), stamp(folder, 'A', 3)]
const remove: OperationDraft = { type: 'layer_delete', layerIds: [layerId], visibleSeq: base.length }
const newLayer: OperationDraft = { ...add, layerId: 'fresh', parentId: 'group' }
const newFolder: OperationDraft = { ...folder, layerId: 'fresh', parentId: 'group' }
const creates: OperationDraft[] = [newLayer, newFolder]
const all = [...pixels, ...creates, remove, ...properties, background, ...locks, dry, ...notes]

for (const a of all) for (const b of all) {
  // Existing suites cover deletion vs paint/properties and both orders
  // of paint vs paint. Dependencies on a new layer have their own harness.
  const peer = creates.includes(a) ? b : a
  if (a === newLayer || b === newLayer) {
    if (![...creates, remove, dry, background, ...notes].includes(peer)) continue
  }
  if ((a === remove || b === remove) && [...pixels, ...properties].includes(a === remove ? b : a)) continue
  if (pixels.includes(a) && pixels.includes(b) && !edits.includes(b) && b.type !== 'layer_clear') continue
  if (a === dry && b.type === 'stroke') continue
  if (notes.includes(a) && notes.includes(b) && a !== b && (a === notes[0] || b === notes[0])) continue

  const ownerSecond = b === locks[1] || a === notes[1] || a === notes[2] || (a === locks[1] && b === locks[0])
  const first = request(a, a === locks[1] || !ownerSecond ? 'A' : 'B', base.length, 'first')
  const second = request(b, ownerSecond ? 'A' : 'B', base.length, 'second')
  if (a === b) {
    if (second.type === 'layer_rename') second.name = 'Rain'
    if (second.type === 'layer_opacity') second.opacity = 0.7
    if (second.type === 'layer_visibility') second.visible = true
    if (second.type === 'layer_background_color') second.color = '#111111'
    if (second.type === 'annotation_update') second.patch = { text: 'different' }
    if (second.type === 'annotation_add') second.annotationId = 'second-note'
  }
  if (creates.includes(a) && creates.includes(b) && 'layerId' in second) second.layerId = 'other'
  const parentRace = (creates.includes(a) && b === remove) || (creates.includes(b) && a === remove)
  if (parentRace) {
    if (first.type === 'layer_delete') first.layerIds = ['group']
    if (second.type === 'layer_delete') second.layerIds = ['group']
  }
  if (first.type === 'stroke' && b === dry) {
    first.tool = 'watercolor'
    first.preset = 'normal:100:0:PB29:round'
  }
  for (const [mode, elapsed] of times) {
    const key = `[${mode} ${a.type} ${b.type}]`
    describe(key, () => {
      let result: Awaited<ReturnType<typeof reconnectPair>>
      const decision = rule(first, second, elapsed)
      const stop = decision === 2 || decision === 3
      beforeAll(async () => {
        expect([0, 1, 2, 3]).toContain(decision)
        result = await reconnectPair(admit, base, first, second, elapsed)
        expect(result.log[base.length]).toMatchObject(first)
        expect(result.reason).not.toBe('invalid_operation')
      })
      const known = (pixels.includes(a) && edits.includes(b)) || (parentRace && a === remove) ||
        (notes.includes(a) && notes.includes(b) && stop) || (a.type === 'stroke' && b === dry) ||
        (a === remove && locks.includes(b))
      const test = known ? gap : it
      const label = stop ? 'Сервер · вторая команда остановлена, результат первой сохранён'
        : 'Очередь и сервер · обе команды применены в порядке доставки'
      test(key + ' ' + label, () => {
        expect(result.reason !== null).toBe(stop)
        expect(result.log.slice(base.length).map(op => op.id)).toEqual(stop ? [first.id] : [first.id, second.id])
        if (creates.includes(a) && creates.includes(b)) {
          expect(tree(result.log).items.group).toMatchObject({ children: expect.arrayContaining(['fresh', 'other']) })
        }
        if (parentRace && b === remove) expect(tree(result.log).items.group).toMatchObject({ children: ['fresh'] })
        if (parentRace && a === remove) expect(tree(result.log).items.fresh).toBeUndefined()
        if (locks.includes(a) && stop) expect(result.reason).toBe(a === locks[0] ? 'layer_locked' : 'layer_owner_locked')
        if (a === remove && stop) expect(result.reason).toBe('target_gone')
        if (pixels.includes(a) && b.type === 'layer_clear') expect(result.reason).toBe('stale_clear')
        const overwritten = a === b && (properties.includes(a) || a === background)
        const removed = locks.includes(a) && b === remove && !stop
        checkEffects(result.log, stop ? [first] : overwritten || removed ? [second] : [first, second])
      })
      if (a === locks[1] && b === locks[0]) {
        it(key + ' Права · участник не снимает защиту владельца общим замком', async () => {
          const attempt = { ...second, userId: 'B', locked: false }
          const outcome = await reconnectPair(admit, base, first, attempt, elapsed)
          expect(tree(outcome.log).items.sky.ownerLocked).toBe(true)
        })
      }
      if (locks.includes(a) && pixels.includes(b) && stop) {
        gap(key + ' Очередь · отклонённая правка доступна автору', () => expect(result.retained).toBe(true))
      }
    })
  }
}
