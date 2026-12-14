import { describe, expect, it, vi } from 'vitest'
import type { Operation } from '@grafetto/shared'
import { selectStrokeUndoBases } from './strokeUndoExpiry.js'

vi.mock('../db/prisma.js', () => ({ prisma: {} }))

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
