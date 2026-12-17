import { describe, expect, it, vi } from 'vitest'
import type { Operation } from '@grafetto/shared'
import { checkStrokeUndoExpiry, selectStrokeUndoBases } from './strokeUndoExpiry.js'

const db = vi.hoisted(() => ({
  rooms: new Map(), operations: vi.fn(), snapshots: vi.fn(), raw: vi.fn(),
}))
vi.mock('./roomRegistry.js', () => ({ rooms: db.rooms, flushRoomWrites: vi.fn() }))
vi.mock('../db/prisma.js', () => ({ prisma: {
  operation: { findMany: db.operations }, roomLayerSnapshot: { findMany: db.snapshots }, $queryRaw: db.raw,
} }))

const stroke = (seq: number, layerId = 'paint'): Extract<Operation, { type: 'stroke' }> => ({
  id: 'stroke-' + seq, seq, layerId, type: 'stroke', userId: 'artist', timestamp: seq,
  tool: 'pencil', preset: 'HB', color: [0, 0, 0], dabs: [], strokeId: 'gesture',
})
const undo: Extract<Operation, { type: 'operation_undo' }> = {
  id: 'undo', type: 'operation_undo', targetOpId: 'stroke-150', userId: 'artist', timestamp: 221,
}
const bitmap = (seq: number, layerId = 'paint') => ({ layerId, seq, hash: 'sha-' + seq })

describe('stroke undo expiry', () => {
  const bases = [bitmap(100), bitmap(200)]

  it.each(['operation_undo', 'operation_redo'] as const)('uses the older bitmap for %s of a stroke baked into one bitmap', type => {
    const target = stroke(150)
    expect(selectStrokeUndoBases(bases, [target], [target], { ...undo, type }, 220, new Set(['paint']))).toEqual([bases[0]])
  })

  it('counts from the first chunk, including a chunk on another layer', () => {
    const target = stroke(150)
    const first = stroke(100, 'other')
    const snapshots = [...bases, bitmap(100, 'other'), bitmap(200, 'other')]
    expect(selectStrokeUndoBases(snapshots, [first, target], [first, target], undo, 220, new Set(['paint', 'other']))).toBeNull()
  })

  it('expires a stroke when even the previous bitmap would require more than 200 operations', () => {
    const target = stroke(150)
    expect(selectStrokeUndoBases(bases, [target], [target], undo, 301, new Set(['paint']))).toBeNull()
  })

  it('rejects a projected read that would require reconstructing an older source', () => {
    const target = stroke(150)
    const read = { ...stroke(160, 'projection'), strokeId: 'another', brushSource: { version: 1 as const, projection: [{ id: 'paint', opacity: 1 }] } }
    const snapshots = [...bases, bitmap(100, 'projection'), bitmap(200, 'projection')]
    expect(selectStrokeUndoBases(snapshots, [target, read], [target], undo, 220, new Set(['paint', 'projection']))).toBeNull()
  })
})

it('resolves an older undo without allowing replay from the bitmap it invalidated', async () => {
  const target = stroke(359)
  const old = { ...stroke(44), strokeId: 'old' }
  const recent = Array.from({ length: 200 }, (_, i) => {
    const seq = 160 + i
    if (seq === 201) return { ...undo, seq, targetOpId: old.id }
    if (seq === 359) return target
    return { type: 'paper_dry', seq, id: 'dry-' + seq }
  })
  db.rooms.set('room', {
    nextSeq: 360, layerStateSeq: 300, aliveIds: new Set(['paint']), coveredSeqByLayer: new Map([['paint', 300]]),
    operations: [target], operationsById: new Map([[target.id, target]]),
  })
  db.operations.mockImplementation(({ where }) => (where.id ? [old] : recent).map(data => ({ data })))
  db.raw.mockResolvedValue([])
  db.snapshots.mockResolvedValue([bitmap(300), bitmap(200)])
  const change = { ...undo, id: 'new-undo', targetOpId: target.id }
  expect(await checkStrokeUndoExpiry('room', change)).toEqual([bitmap(300)])
  db.snapshots.mockResolvedValue([bitmap(200)])
  expect(await checkStrokeUndoExpiry('room', change)).toBe('history_expired')
})
