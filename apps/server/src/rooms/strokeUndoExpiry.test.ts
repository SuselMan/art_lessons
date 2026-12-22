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

  it('accepts a tail stroke on an idle layer independently of other layers, but never a covered or expired one', () => {
    const target = stroke(150)
    const layers = new Set(['paint', 'other'])
    const other = bitmap(300, 'other')
    expect(selectStrokeUndoBases([other], [target], [target], undo, 349, layers)).toEqual([])
    expect(selectStrokeUndoBases([other], [target], [target], undo, 350, layers)).toBeNull()
    expect(selectStrokeUndoBases([other, bitmap(200)], [target], [target], undo, 349, layers)).toBeNull()
    expect(selectStrokeUndoBases([other, { ...bitmap(200), verification: 'disputed' }], [target], [target], undo, 349, layers)).toBeNull()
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

it.each(['operation_undo', 'operation_redo'] as const)('accepts fresh %s when both layers have stale snapshot coverage', async type => {
  const target = { ...stroke(1985), tool: 'eraser' as const }
  const recent = Array.from({ length: 200 }, (_, i) => {
    const seq = 1786 + i
    if (seq === 1985) return target
    return { ...stroke(seq, seq === 1984 ? 'paint' : 'other'), strokeId: 'gesture-' + seq }
  })
  db.rooms.set('solo', {
    nextSeq: 1986, layerStateSeq: 1900, aliveIds: new Set(['paint', 'other']),
    coveredSeqByLayer: new Map([['paint', 1500], ['other', 1700]]),
    operations: recent, operationsById: new Map(recent.map(op => [op.id, op])),
  })
  db.operations.mockResolvedValue(recent.map(data => ({ data })))
  db.raw.mockResolvedValue([])
  db.snapshots.mockResolvedValue([])
  const change = { ...undo, type, targetOpId: target.id }
  expect(await checkStrokeUndoExpiry('solo', change)).toEqual([])
  db.raw.mockResolvedValue([{ seq: 1785 }])
  expect(await checkStrokeUndoExpiry('solo', change)).toBe('history_expired')
})

describe('A1: undoing creation on a shared board', () => {
  const author = { userId: 'owner', timestamp: 1 }
  const add = { ...author, type: 'layer_add', id: 'create', layerId: 'paint', name: 'Sky', seq: 1 } as const
  const change = { ...author, type: 'operation_undo', id: 'undo', targetOpId: add.id } as const
  function mount(tail: Operation[], target: Operation = add, head = tail.length + 1) {
    const operations = [target, ...tail]
    const record = {
      operations, operationsById: new Map(operations.map(op => [op.id, op])),
      nextSeq: head + 1, coveredSeqByLayer: new Map(), aliveIds: new Set(['paint']),
      structuralLog: [{ op: target, state: 'done' }],
    }
    db.rooms.set('A1', record)
    return record
  }
  it('refuses Redo if the deletion lost its structural history', async () => {
    const room = mount([], { ...author, type: 'layer_delete', id: 'delete', layerIds: ['paint'], seq: 1 })
    room.structuralLog = []
    expect(await checkStrokeUndoExpiry('A1', { ...change, type: 'operation_redo', targetOpId: 'delete' })).toBe('history_expired')
  })
  it('allows empty, renamed and unrelated layers, and checks authorship', async () => {
    mount([])
    expect(await checkStrokeUndoExpiry('A1', change)).toEqual([])
    mount([{ ...author, type: 'layer_rename', id: 'label', seq: 2, userId: 'artist', layerId: 'paint', name: 'mist' },
      stroke(3, 'elsewhere'), { ...stroke(4), userId: author.userId }])
    expect(await checkStrokeUndoExpiry('A1', change)).toEqual([])
    expect(await checkStrokeUndoExpiry('A1', { ...change, userId: 'artist' })).toBe('invalid_operation')
  })
  it('preserves peer content through clearing, Undo and work on a duplicate', async () => {
    mount([stroke(2), { ...change, seq: 3, userId: 'artist', targetOpId: 'stroke-2' }])
    expect(await checkStrokeUndoExpiry('A1', change)).toBe('peer_work')
    mount([{ ...author, type: 'layer_clear', id: 'clear', seq: 2, userId: 'artist', layerId: 'paint' }],
      { ...add, type: 'layer_duplicate', sourceId: 'old', sourceOpacity: 1, sourceVisible: true, parentId: null, index: 0 })
    expect(await checkStrokeUndoExpiry('A1', change)).toBe('peer_work')
  })
  it('protects images, transforms and children but permits independent copies', async () => {
    const peer = { id: 'image', seq: 2, userId: 'artist', timestamp: 2, layerId: 'paint' }
    mount([{ ...peer, type: 'image_import', image: 'data:', width: 1, height: 1 }])
    expect(await checkStrokeUndoExpiry('A1', change)).toBe('peer_work')
    mount([{ ...peer, type: 'layer_transform', transforms: [{ layerId: 'paint', matrix: [1, 0, 0, 1, 0, 0] }] }])
    expect(await checkStrokeUndoExpiry('A1', change)).toBe('peer_work')
    mount([{ ...add, ...peer, parentId: 'paint', layerId: 'child' }], { ...add, type: 'folder_add' })
    expect(await checkStrokeUndoExpiry('A1', change)).toBe('dependent_work')
    mount([{ ...add, ...peer, type: 'layer_duplicate', sourceId: 'paint', layerId: 'copy', sourceOpacity: 1, sourceVisible: true, parentId: null, index: 0 }])
    expect(await checkStrokeUndoExpiry('A1', change)).toEqual([])
  })
  it('keeps the replay source of a populated copy even after undoing its paint', async () => {
    mount([{ ...stroke(2), userId: author.userId },
      { ...add, id: 'copy', seq: 3, userId: 'artist', type: 'layer_duplicate', sourceId: 'paint',
        layerId: 'copy', sourceOpacity: 1, sourceVisible: true, parentId: null, index: 0 },
      { ...change, seq: 4, targetOpId: 'stroke-2' }])
    expect(await checkStrokeUndoExpiry('A1', change)).toBe('dependent_work')
  })
  it('allows undoing an empty folder after undoing its own child', async () => {
    const child = { ...add, id: 'child', seq: 2, parentId: 'paint', layerId: 'nested' }
    const room = mount([child, { ...change, seq: 3, targetOpId: child.id }], { ...add, type: 'folder_add' })
    room.structuralLog.push({ op: child, state: 'undone' })
    expect(await checkStrokeUndoExpiry('A1', change)).toEqual([])
  })
  it('loads evicted strokes, fails closed on gaps and retries if the head moved', async () => {
    const room = mount([], add, 2)
    db.raw.mockResolvedValueOnce([stroke(2)]).mockResolvedValueOnce([]).mockImplementationOnce(() => {
      room.nextSeq++
      return [stroke(2, 'other')]
    })
    expect(await checkStrokeUndoExpiry('A1', change)).toBe('peer_work')
    expect(await checkStrokeUndoExpiry('A1', change)).toBe('server_error')
    expect(await checkStrokeUndoExpiry('A1', change)).toBe('server_error')
  })
})
