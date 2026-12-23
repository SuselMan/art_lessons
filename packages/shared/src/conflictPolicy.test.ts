import { describe, expect, it } from 'vitest'

import { needsReview, advanceHistory, decideConflict, describeConflict, type LayerFacts } from './conflictPolicy.js'
import type { Operation } from './operations.js'

const author = { userId: 'A', timestamp: 0 }
const add = { ...author, type: 'layer_add', id: 'add', layerId: 'L', name: 'Sky', seq: 1 } as const
const del = { ...author, type: 'layer_delete', id: 'del', layerIds: ['L', 'M'], seq: 3 } satisfies Operation
const undo = { ...author, type: 'operation_undo', id: 'undo', targetOpId: 'add' } as const
const redo = { ...author, type: 'operation_redo', id: 'redo', targetOpId: 'del' } as const
const paint = { ...author, userId: 'B', type: 'stroke', id: 'cat', layerId: 'L',
  tool: 'pencil', preset: 'HB', color: [0, 0, 0], dabs: [] } satisfies Operation
const empty: LayerFacts = { status: 'alive', lastPeerEdit: 0, dependency: 'none' }
const layers = (facts: LayerFacts) => new Map([['L', facts], ['M', empty]])
const remove = describeConflict(undo, { op: add, state: 'done' })
const repeat = describeConflict(redo, { op: del, state: 'undone', restoredAt: 6 })

describe('layer conflicts in accepted server order', () => {
  it('A1: a local prediction is superseded by peer work', () => {
    expect(decideConflict(remove, layers(empty)).action).toBe('apply')
    expect(decideConflict(remove, layers({ ...empty, lastPeerEdit: 2 }))).toEqual({
      action: 'reject', reason: 'peer_work', layerId: 'L',
    })
  })
  it('A2: distinguish a missing predecessor from a known Undo or deletion', () => {
    const draw = describeConflict(paint)
    expect(decideConflict(draw, new Map()).action).toBe('wait')
    expect(decideConflict(draw, layers({ status: 'pending' })).action).toBe('wait')
    for (const status of ['undone', 'deleted'] as const) {
      expect(decideConflict(draw, layers({ status }))).toEqual({
        action: 'recover', reason: 'target_gone', layerId: 'L',
      })
    }
    expect(decideConflict(draw, layers(empty)).action).toBe('apply')
  })
  it('Redo protects edits since restoration across all targets, including cleared content', () => {
    expect(decideConflict(repeat, layers({ ...empty, lastPeerEdit: 2 })).action).toBe('apply')
    const facts = layers(empty)
    facts.set('M', { ...empty, lastPeerEdit: 7 })
    expect(decideConflict(repeat, facts)).toEqual({ action: 'reject', reason: 'peer_work', layerId: 'M' })
    expect(decideConflict(describeConflict(redo, { op: del, state: 'undone' }), facts).action).toBe('wait')
  })
  it('cannot erase a child, a dependent copy or a redoable peer stroke', () => {
    for (const dependency of ['child', 'copy', 'history'] as const) {
      expect(decideConflict(remove, layers({ ...empty, dependency })).action).toBe('reject')
    }
    expect(decideConflict(remove, new Map()).action).toBe('wait')
  })
  it('rejects foreign, mismatched and stale history requests', () => {
    for (const op of [{ ...undo, userId: 'B' }, { ...undo, targetOpId: 'another' }]) {
      expect(decideConflict(describeConflict(op, { op: add, state: 'done' }), layers(empty)).action).toBe('reject')
    }
    expect(decideConflict(describeConflict(undo, { op: add, state: 'gone' }), layers(empty)).action).toBe('reject')
  })
  it('requires every brush source, even if the destination exists', () => {
    const draw = describeConflict({ ...paint, brushSource: { version: 1, projection: [{ id: 'P', opacity: 1 }] } })
    const facts = layers(empty)
    expect(decideConflict(draw, facts)).toEqual({ action: 'wait', reason: 'missing_history', layerId: 'P' })
    facts.set('P', { status: 'deleted' })
    expect(decideConflict(draw, facts)).toEqual({ action: 'recover', reason: 'target_gone', layerId: 'P' })
  })
  it('never treats an unknown boundary or an unhandled effect as approval', () => {
    for (const seq of [undefined, NaN, -1]) {
      const effect = describeConflict(undo, { op: { ...add, seq }, state: 'done' })
      expect(decideConflict(effect, layers(empty)).action).toBe('wait')
    }
    expect(decideConflict(remove, layers({ ...empty, lastPeerEdit: NaN })).action).toBe('wait')
    const other = describeConflict({ ...undo, targetOpId: del.id }, { op: del, state: 'done' })
    expect(decideConflict(other, layers(empty)).action).toBe('unsupported')
  })
  it('A5: drying and foreign actions preserve Redo, a new own edit closes it', () => {
    const entry = { op: add, state: 'undone' } as const
    expect(advanceHistory(entry, { ...author, type: 'paper_dry', id: 'dry' })).toBe('undone')
    expect(advanceHistory(entry, paint)).toBe('undone')
    expect(advanceHistory(entry, { ...paint, userId: 'A' })).toBe('gone')
    expect(advanceHistory(entry, { ...redo, targetOpId: add.id })).toBe('done')
    expect(advanceHistory({ op: add, state: 'done' }, undo)).toBe('undone')
  })
})

describe('reviewing a wet board after reconnect', () => {
  const wet = { ...paint, seq: 1, tool: 'digitalBrush', washId: 'wash',
    preset: 'brush:imported-0f6613dcb06e426cbc165a4b@31:water-95:pigment-100' } satisfies Operation
  const dry = { ...author, id: 'dry', type: 'paper_dry', reviewedSeq: 0 } satisfies Operation

  it('does not silently dry a peer wash on another layer', () => {
    expect(needsReview(dry, 2, [wet])).toBe(true)
    expect(needsReview({ ...dry, reviewedSeq: 1 }, 2, [wet])).toBe(false)
    expect(needsReview(dry, 2, [{ ...wet, userId: author.userId }])).toBe(false)
    expect(needsReview(dry, 2, [{ ...paint, seq: 1 }])).toBe(false)
  })

  it.each(['operation_undo', 'operation_redo', 'operation_revoke'] as const)('checks the wash behind %s', type => {
    const event = { type, userId: wet.userId, id: 'control', targetOpId: wet.id, seq: 2, timestamp: 1 }
    expect(needsReview({ ...dry, reviewedSeq: 1 }, 3, [wet, event])).toBe(true)
  })

  it('reviews chunks before pen-up and distinguishes dry pigment and other versions', () => {
    const chunk = { ...wet, washId: undefined }
    expect(needsReview(dry, 2, [chunk])).toBe(true)
    expect(needsReview(dry, 2, [{ ...chunk, preset: wet.preset.replace('water-95', 'water-0') }])).toBe(false)
    expect(needsReview(dry, 2, [{ ...chunk, preset: wet.preset + ':water-0:water-42' }])).toBe(true)
    expect(needsReview(dry, 2, [{ ...chunk, preset: wet.preset + ':water-00:water-101' }])).toBe(false)
    expect(needsReview(dry, 2, [{ ...chunk, preset: wet.preset.replace('@31', '@310') }])).toBe(false)
  })

  it('reviews a queued wash after a remote dry without blocking ordinary brushes', () => {
    const history = [{ ...dry, seq: 1 }]
    expect(needsReview({ ...wet, longReconnect: true }, 2, history)).toBe(true)
    expect(needsReview({ ...paint, longReconnect: true }, 2, history)).toBe(false)
    expect(needsReview(wet, 2, history)).toBe(false)
  })
})
