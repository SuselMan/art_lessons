import { beforeAll, describe, expect, it } from 'vitest'
import type { Operation, OperationDraft } from '@grafetto/shared'
import { board, pixels, stamp } from '../server/src/rooms/conflict.testFixture'
import { doneOperationsFromHistory } from './src/engine'
import { reconnectPair } from './conflict-queue.testFixture'
import { gate } from './conflict-historyGate.testFixture'
import { add, annotations, background, checkEffects, dry, folder, gap, layerId,
  locks, note, notes, request, rule, times, tree } from './conflict-cases.testFixture'

const undo = 'operation_undo'
const redo = 'operation_redo'
const remove = { type: 'layer_delete', layerIds: [layerId], visibleSeq: 0 } satisfies OperationDraft
const merge: OperationDraft = { type: 'layer_merge', layerId: 'merged', name: 'Merged',
  parentId: null, index: 0, visibleSeq: 0, sources: [{ id: 'lower', opacity: 1 }, { id: layerId, opacity: 1 }] }
const otherLayer: OperationDraft = { ...add, layerId: 'other' }

function scenario(type: typeof undo | typeof redo, peer: OperationDraft) {
  const base: Operation[] = []
  const put = (op: OperationDraft) => {
    const event = stamp(op, 'B', base.length + 1)
    base.push(event)
    return event
  }
  put({ ...add, layerId: 'lower' })
  const created = put(add)
  let target = created
  if (notes.includes(peer)) {
    target = put(note)
    if (type === redo) target = put({ type: 'annotation_delete', annotationIds: ['n'] })
  } else if (peer === merge || peer === remove) {
    if (type === redo) target = put({ ...remove, visibleSeq: base.length })
  } else if (peer !== dry) {
    target = put(request(pixels[0], 'B', base.length, 'stroke'))
  }
  if (type === redo) put({ type: undo, targetOpId: target.id })
  const change = request({ type, targetOpId: target.id }, 'B', base.length, 'change')
  const other = request(peer, 'A', base.length, 'other')
  return { base, change, other, target }
}

for (const type of [undo, redo] as const) {
  for (const peer of [merge, remove, background, dry, ...locks, ...notes, ...(type === redo ? [otherLayer, folder] : [])]) {
    const { base, change, other, target } = scenario(type, peer)
    for (const early of [false, true]) for (const [mode, elapsed] of times) {
      const [a, b] = early ? [change, other] : [other, change]
      const key = `[${mode} ${a.type} ${b.type}]`
      describe(key, () => {
        let result: Awaited<ReturnType<typeof reconnectPair>>
        const decision = rule(a, b, elapsed)
        const stop = decision === 2 || decision === 3
        beforeAll(async () => {
          expect([0, 1, 2, 3]).toContain(decision)
          expect(target.userId).toBe(change.userId)
          if (notes.includes(peer)) expect(annotations(base).n).toMatchObject({ text: 'initial' })
          if (target.type === 'stroke') {
            expect(doneOperationsFromHistory(base).some(o => o.id === target.id)).toBe(type === undo)
          }
          result = await reconnectPair(gate, base, a, b, elapsed)
        })
        const test = stop && (notes.includes(peer) || peer === locks[1]) ? gap : it
        test(key + ' История · допуск и эффект команды с указанной целью', () => {
          const { log, reason } = result
          expect(log.slice(base.length).map(op => op.id)).toEqual(stop ? [a.id] : [a.id, b.id])
          if (!stop) expect(reason).toBeNull()
          else if (peer === locks[1]) expect(reason).toBe('layer_owner_locked')
          else if (peer === merge || peer === remove) expect(reason).toBe('target_gone')
          else expect(reason).not.toBeNull()
          const done = doneOperationsFromHistory(log)
          if (notes.includes(peer)) {
            const items = annotations(log)
            if (peer === notes[0]) expect(items.new).toBeDefined()
            if (peer === notes[1] && !early) expect(items.n).toMatchObject({ text: 'edit' })
            else expect(items.n).toBeUndefined()
          } else if (target.type === 'stroke') {
            expect(done.some(o => o.id === target.id)).toBe(stop ? type === undo : type === redo)
            checkEffects(done, [other])
          } else {
            const present = peer === dry && type === redo
            expect(board(log).aliveIds.has(layerId)).toBe(present)
            expect(!!tree(done).items.sky).toBe(present)
            expect(!!tree(done).items.merged).toBe(peer === merge && !early)
            expect(!!tree(done).items.lower).toBe(peer !== merge || early)
            if (peer === dry) expect(log.some(o => o.id === other.id)).toBe(true)
          }
        })
      })
    }
  }
}

// Repeated controls have distinct IDs. Both target the same stroke.
// The first control may be a prerequisite for the second one.
for (const a of [undo, redo] as const) for (const b of [undo, redo] as const) {
  const { base, change, target } = scenario(a, background)
  const second = request({ type: b, targetOpId: target.id }, 'B', base.length, 'next')
  for (const [mode, elapsed] of times) {
    it(`[${mode} ${a} ${b}] Очередь и история · состояние одной записи после двух команд`, async () => {
      const result = await reconnectPair(gate, base, change, second, elapsed)
      const state = (log: Operation[]) => doneOperationsFromHistory(log).filter(o => o.id === target.id).length
      expect(state(base)).toBe(a === undo ? 1 : 0)
      expect(state(result.log.slice(0, base.length + 1))).toBe(a === undo ? 0 : 1)
      if (a !== b) expect(result.reason).toBeNull()
      expect(state(result.log)).toBe(b === undo ? 0 : 1)
    })
  }
}
