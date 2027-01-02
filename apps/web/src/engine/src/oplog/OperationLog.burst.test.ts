import { expect, it } from 'vitest'
import { SNAPSHOT_SEQ_INTERVAL, type Operation } from '@grafetto/shared'
import { OperationLog } from './OperationLog'
import { makeStroke } from '../../testing/engineTestUtils'

const ink = (id: string, user = 'a') => makeStroke(user, 'L', [], { id, strokeId: id })
const depth = SNAPSHOT_SEQ_INTERVAL

it.each([0, 37, 125])('accounts for the queued suffix with %i confirmed strokes', confirmed => {
  const log = new OperationLog()
  for (let i = 1; i <= 125; i++) log.append(ink(String(i)), i <= confirmed ? { serverSeq: i } : { pending: true })
  for (let i = 0; i <= depth; i++) {
    const target = log.undoTarget('a')!
    const entry = log.entries[target.seq!]
    const age = log.queuedAfter(entry) + (entry.serverSeq === undefined ? 0 : confirmed - entry.serverSeq)
    expect(age).toBe(2 * i)
    if (age >= depth * 2) break
    log.append({ type: 'operation_undo', id: 'u' + i, targetOpId: target.id, userId: 'a', timestamp: i }, { pending: true })
    log.applyUndo(target.id, 'a')
  }
  expect(log.layerPixelOps('L')).toHaveLength(125 - depth)
  for (let i = 0; i < depth; i++) {
    const target = log.redoTarget('a')!
    expect(target.id).toBe(String(126 - depth + i))
    log.append({ type: 'operation_redo', id: 'r' + i, targetOpId: target.id, userId: 'a', timestamp: i }, { pending: true })
    log.applyRedo(target.id, 'a')
  }
  expect(log.layerPixelOps('L')).toHaveLength(125)
})

// Compare against independent per-author stacks. Deliver peer operations
// ahead of unacknowledged edits, then reconstruct from the authoritative log.
it.each(Array.from({ length: 24 }, (_, i) => i + 1))('three interleaved histories, seed %i', seed => {
  let state = seed
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const users = ['a', 'b', 'c']
  const stacks = users.map(() => ({ done: [] as string[], undone: [] as string[] }))
  const log = new OperationLog(), journal: Operation[] = [], queue: Operation[] = []
  function settle() {
    const op = queue.shift()!
    journal.push({ ...op, seq: journal.length + 1 })
    log.confirm(op.id, journal.length)
  }
  for (let i = 0; i < 360; i++) {
    const index = Math.floor(random() * 3), userId = users[index], id = String(i)
    const { done, undone } = stacks[index]
    const x = random()
    let op: Operation
    if (x < .44 && done.length) {
      const targetOpId = done.pop()!
      undone.push(targetOpId)
      op = { id, type: 'operation_undo', userId, targetOpId, timestamp: i }
    } else if (x < .72 && undone.length) {
      const targetOpId = undone.pop()!
      done.push(targetOpId)
      op = { id, type: 'operation_redo', userId, targetOpId, timestamp: i }
    } else {
      done.push(id)
      undone.length = 0
      op = ink(id, userId)
    }
    if (index === 0) {
      log.append(op, { pending: true })
      queue.push(op)
    } else {
      journal.push({ ...op, seq: journal.length + 1 })
      log.append(op, { serverSeq: journal.length })
    }
    if (op.type === 'operation_undo') log.applyUndo(op.targetOpId, userId)
    if (op.type === 'operation_redo') log.applyRedo(op.targetOpId, userId)
    if (random() < .08) while (queue.length) settle()
    expect(log.undoTarget(userId)?.id).toBe(done.at(-1))
    expect(log.redoTarget(userId)?.id).toBe(undone.at(-1))
  }
  while (queue.length) settle()
  const restored = new OperationLog()
  restored.absorbHistorical(journal)
  const expected = stacks.flatMap(stack => stack.done).sort()
  for (const copy of [log, restored]) expect(copy.layerPixelOps('L').map(op => op.id).sort()).toEqual(expected)
})

it('renews only the redone gesture across chunks, pending confirmations and peer edits', () => {
  const log = new OperationLog()
  const first = ink('first')
  log.append(first, { serverSeq: 15 })
  log.append({ ...first, id: 'last' }, { serverSeq: 16 })
  log.append({ ...ink('peer', 'b'), strokeId: first.strokeId }, { serverSeq: 17 })
  const anchor = () => log.undoAnchor(log.entries[1])
  expect(anchor().serverSeq).toBe(15)
  for (let i = 0; i < 3; i++) {
    log.append({ type: 'operation_undo', id: 'u' + i, targetOpId: 'last', userId: 'a', timestamp: i }, { serverSeq: 215 + 2 * i })
    log.applyUndo('last', 'a')
    expect(log.redoTarget('a')?.id).toBe('first')
    log.append({ type: 'operation_redo', id: 'r' + i, targetOpId: 'first', userId: 'a', timestamp: i }, { pending: true })
    log.applyRedo('first', 'a')
    expect(log.redoTarget('a')).toBeNull()
    expect(anchor().pending).toBe(true)
    log.confirm('r' + i, 216 + 2 * i)
    expect(anchor().serverSeq).toBe(216 + 2 * i)
    expect(log.undoAnchor(log.entries[2]).serverSeq).toBe(17)
  }
  log.append(ink('another', 'b'), { serverSeq: 221 })
  expect(anchor().serverSeq).toBe(220)
  log.append(ink('branch'), { serverSeq: 222 })
  expect(anchor().serverSeq).toBe(15)
})

it('counts only surviving chunks towards the Undo deadline after a partial refusal', () => {
  const log = new OperationLog()
  const rejected = ink('rejected')
  const kept = { ...rejected, id: 'kept' }
  log.append(rejected, { pending: true })
  log.append(kept, { pending: true })
  log.rejectPending(rejected.id)
  const target = () => log.entryById(log.undoTarget('a')!.id)!
  expect(log.undoAnchor(target()).op.id).toBe(kept.id)
  expect(log.queuedAfter(log.undoAnchor(target()))).toBe(0)
  log.confirm(kept.id, 12)
  const restored = new OperationLog()
  restored.absorbHistorical([{ ...kept, seq: 12 }])
  expect(log.undoAnchor(target()).serverSeq).toBe(restored.undoAnchor(restored.entries[0]).serverSeq)
})
