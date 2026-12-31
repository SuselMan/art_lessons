import { describe, expect, it, vi } from 'vitest'

import type { LayerAddOperation, StrokeOperation } from '@grafetto/shared'

import { createOutboxVerdicts } from './outboxVerdict'

/** (#493) What this client does with the outbox's answers. Each rule here
 *  is about a consequence the person can see — a held gizmo preview, a layer
 *  that stops counting as private, work that comes back on a new layer — and
 *  none of them was reachable without a server until they left Room. */

function stroke(id: string): StrokeOperation {
  return {
    id, type: 'stroke', userId: 'me', timestamp: 0, layerId: 'layer-1',
    tool: 'pencil', preset: 'HB', color: [0, 0, 0], dabs: [],
  }
}

function layerAdd(id: string, layerId: string): LayerAddOperation {
  return { id, type: 'layer_add', userId: 'me', timestamp: 0, layerId, name: 'Layer' }
}

function setup() {
  const deps = {
    pendingIdsRef: { current: new Set<string>(['L-new']) },
    latestKnownSeqRef: { current: 5 },
    onHistoryExpired: vi.fn(),
    confirmOperation: vi.fn(),
    discardOperation: vi.fn(),
    checkSnapshotBoundary: vi.fn(),
    resolveTransformCommit: vi.fn(),
    onReviewRejected: vi.fn(),
    setLostWork: vi.fn(), onSourceRejected: vi.fn(), onProtectedUndo: vi.fn(), onClearRejected: vi.fn(), onDeleteRejected: vi.fn(), onProtectedRedo: vi.fn(),
  }
  return { deps, ...createOutboxVerdicts(deps) }
}

vi.spyOn(console, 'error').mockImplementation(() => {})

describe('a confirmed operation', () => {
  it('advances the watermark, never backwards', () => {
    const { deps, onSettled } = setup()
    onSettled(stroke('s1'), { ok: true, seq: 9 })
    expect(deps.latestKnownSeqRef.current).toBe(9)
    onSettled(stroke('s2'), { ok: true, seq: 3 })
    expect(deps.latestKnownSeqRef.current).toBe(9)
  })

  // (#537) The ack carries the same seq the broadcast does; whichever gets
  // there first puts the operation in its place in the room's order.
  it('confirms the operation at its seq and checks the snapshot boundary', () => {
    const { deps, onSettled } = setup()
    const op = stroke('s1')
    onSettled(op, { ok: true, seq: 9 })
    expect(deps.confirmOperation).toHaveBeenCalledWith(op, 9)
    expect(deps.discardOperation).not.toHaveBeenCalled()
    expect(deps.checkSnapshotBoundary).toHaveBeenCalledOnce()
  })

  // Confirmed means a peer may reference it now: no longer this client's
  // private island, so a later delete of it waits for the server.
  it('takes a confirmed new layer out of the local island', () => {
    const { deps, onSettled } = setup()
    onSettled(layerAdd('a1', 'L-new'), { ok: true, seq: 6 })
    expect(deps.pendingIdsRef.current.has('L-new')).toBe(false)
  })
})

describe('a rejected operation', () => {
  it('reports the exact expired undo so a later stroke stays available', () => {
    const { deps, onSettled } = setup()
    const op = { id: 'u', userId: 'me', timestamp: 1, type: 'operation_undo' as const, targetOpId: 'old' }
    onSettled(op, { ok: false, reason: 'history_expired' })
    expect(deps.onHistoryExpired).toHaveBeenCalledWith(op)
    expect(deps.discardOperation).toHaveBeenCalledExactlyOnceWith(op)
    expect(deps.setLostWork).not.toHaveBeenCalled()
  })

  it('lets go of a held gizmo preview and leaves the watermark alone', () => {
    const { deps, onSettled } = setup()
    onSettled(stroke('s1'), { ok: false, reason: 'room_frozen' })
    expect(deps.resolveTransformCommit).toHaveBeenCalledWith('s1')
    expect(deps.latestKnownSeqRef.current).toBe(5)
    expect(deps.checkSnapshotBoundary).not.toHaveBeenCalled()
  })

  // (#537) Nobody else will ever see it, so neither may its author.
  it('is taken back off this client’s canvas', () => {
    const { deps, onSettled } = setup()
    const op = stroke('s1')
    onSettled(op, { ok: false, reason: 'room_frozen' })
    expect(deps.discardOperation).toHaveBeenCalledWith(op)
    expect(deps.confirmOperation).not.toHaveBeenCalled()
  })

  it('drops a rejected new layer out of the local island too', () => {
    const { deps, onSettled } = setup()
    onSettled(layerAdd('a1', 'L-new'), { ok: false, reason: 'room_frozen' })
    expect(deps.pendingIdsRef.current.has('L-new')).toBe(false)
  })

  // (#312) Drawn onto a layer someone deleted meanwhile: the server hands
  // it back, and it is recovered onto a fresh layer rather than lost.
  it('whose layer is gone waits for recovery before showing success', () => {
    const { deps, onSettled } = setup()
    const op = stroke('s1')
    onSettled(op, { ok: false, reason: 'target_gone' })
    expect(deps.setLostWork).not.toHaveBeenCalled()
  })

  it('whose target is gone and carries nothing to recover is still reported', () => {
    const { deps, onSettled } = setup()
    onSettled(layerAdd('a1', 'L-x'), { ok: false, reason: 'target_gone' })
    expect(deps.setLostWork).toHaveBeenCalledWith({ layerNames: [], restoredLayerIds: [] })
  })

  it('for any other reason is neither recovered nor reported as lost work', () => {
    const { deps, onSettled } = setup()
    onSettled(stroke('s1'), { ok: false, reason: 'not_owner' })
    expect(deps.setLostWork).not.toHaveBeenCalled()
  })
})

describe('a stalled operation', () => {
  it('lets go of a held gizmo preview; the entry stays queued', () => {
    const { deps, onStalled } = setup()
    onStalled(stroke('s1'))
    expect(deps.resolveTransformCommit).toHaveBeenCalledWith('s1')
  })
})

it('requests a fresh review only for a stale Clear, with no optimistic rollback', () => {
  const { deps, onSettled } = setup()
  const clear = { id: 'clear', type: 'layer_clear', layerId: 'ink', userId: 'me', timestamp: 0 } as const
  onSettled(clear, { ok: false, reason: 'stale_clear' })
  onSettled(clear, { ok: false, reason: 'layer_owner_locked' })
  expect(deps.onClearRejected.mock.calls).toEqual([[true], [false]])
  expect(deps.discardOperation).not.toHaveBeenCalled()
  expect(deps.setLostWork).not.toHaveBeenCalled()
})

it('keeps the reviewed layer in place on rejected deletion and protected Redo', () => {
  const { deps, onSettled } = setup()
  const common = { userId: 'me', timestamp: 0 }
  onSettled({ ...common, id: 'remove', type: 'layer_delete', layerIds: ['ink'] }, { ok: false, reason: 'stale_delete' })
  deps.onProtectedRedo.mockReturnValue(true)
  onSettled({ ...common, id: 'redo', type: 'operation_redo', targetOpId: 'remove' }, { ok: false, reason: 'peer_work' })
  expect(deps.onDeleteRejected).toHaveBeenCalledWith(true)
  expect(deps.onProtectedRedo).toHaveBeenCalledWith('remove', 'peer_work')
  expect(deps.discardOperation).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'redo' }))
  expect(deps.setLostWork).not.toHaveBeenCalled()
})

it('keeps the original pixels for refused source reads and merge Undo', () => {
  const { deps, onSettled } = setup()
  const common = { userId: 'me', timestamp: 0, layerId: 'new', name: 'New', parentId: null, index: 0 }
  onSettled({ ...common, id: 'copy', type: 'layer_duplicate', sourceId: 'ink', sourceVisible: true, sourceOpacity: 1 },
    { ok: false, reason: 'stale_source' })
  onSettled({ ...common, id: 'merge', type: 'layer_merge', sources: ['ink', 'other'].map(id => ({ id, opacity: 1 })) },
    { ok: false, reason: 'layer_owner_locked' })
  deps.onProtectedUndo.mockReturnValue(true)
  onSettled({ id: 'undo', type: 'operation_undo', userId: 'me', timestamp: 0, targetOpId: 'merge' }, { ok: false, reason: 'peer_work' })
  expect(deps.onSourceRejected.mock.calls).toEqual([['layer_duplicate', 'stale_source'], ['layer_merge', 'layer_owner_locked']])
  expect(deps.onProtectedUndo).toHaveBeenCalledWith('merge', 'peer_work')
  expect(deps.discardOperation).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'undo' }))
  expect(deps.discardOperation).toHaveBeenCalledBefore(deps.onProtectedUndo)
  expect(deps.setLostWork).not.toHaveBeenCalled()
})

it('reports a refused move without starting pixel recovery or rolling back another operation', () => {
  const { deps, onSettled } = setup()
  onSettled({ id: 'm', userId: 'me', timestamp: 0, type: 'layer_move', layerIds: ['a'],
    parentId: null, index: 0, beforeId: null, visibleSeq: 2 }, { ok: false, reason: 'stale_move' })
  expect(deps.onSourceRejected).toHaveBeenCalledWith('layer_move', 'stale_move')
  expect(deps.discardOperation).not.toHaveBeenCalled()
  expect(deps.setLostWork).not.toHaveBeenCalled()
})

it('explains skipped drying and note deletion without claiming drawing loss', () => {
  const { deps, onSettled } = setup()
  const base = { userId: 'me', timestamp: 0 }
  onSettled({ ...base, id: 'dry', type: 'paper_dry' }, { ok: false, reason: 'stale_source' })
  onSettled({ ...base, id: 'del', type: 'annotation_delete', annotationIds: ['n'] }, { ok: false, reason: 'target_gone' })
  expect(deps.onReviewRejected.mock.calls).toEqual([['paper_dry'], ['annotation_delete']])
  expect(deps.discardOperation).toHaveBeenCalledTimes(2)
  expect(deps.setLostWork).not.toHaveBeenCalled()
})
