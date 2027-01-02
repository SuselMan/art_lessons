import { describe, expect, it, vi } from 'vitest'
import type { Operation } from '@grafetto/shared'
import { snapshotDemand } from './snapshotDemand.js'
import { planSnapshotReplay } from './snapshotReplayPlan.js'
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
  expect(await checkStrokeUndoExpiry('room', change)).toEqual([])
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
  const reserve = (expired = false) => {
    db.raw.mockResolvedValueOnce(expired ? [{ seq: 1785 }] : [])
    if (type !== 'operation_redo' || expired) return
    const accepted = { ...undo, seq: 1986, targetOpId: target.id }
    db.rooms.get('solo').nextSeq = 1987
    db.raw.mockResolvedValueOnce([{ seq: 1986, data: accepted }])
      .mockResolvedValueOnce([...recent, accepted].map(data => ({ data })))
  }
  if (type === 'operation_redo') expect(await checkStrokeUndoExpiry('solo', change)).toBe('history_expired')
  reserve()
  expect(await checkStrokeUndoExpiry('solo', change)).toEqual([])
  db.raw.mockResolvedValue([])
  reserve(true)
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

it.each(['operation_undo', 'operation_redo'] as const)('keeps fresh %s after the old fallback falls out of the window', type => {
  const prior = { ...stroke(16), strokeId: 'earlier' }
  const action = { ...undo, seq: 101, targetOpId: prior.id }
  const chunks = [stroke(200), stroke(201)]
  const change = { ...undo, type, id: 'later', targetOpId: chunks[1].id }
  const history = [prior, action, ...chunks]
  expect(selectStrokeUndoBases([bitmap(100)], history, chunks, change, 207, new Set(['paint']))).toEqual([])
  expect(selectStrokeUndoBases([bitmap(100)], history, chunks, change, 400, new Set(['paint']))).toBeNull()
})

it('keeps the independent base when a repair and a boundary both cover the gesture', () => {
  const target = stroke(175)
  const snapshots = [bitmap(201), bitmap(200), bitmap(100)]
  expect(selectStrokeUndoBases(snapshots, [target], [target], { ...undo, targetOpId: target.id },
    220, new Set(['paint']))).toEqual([bitmap(100)])
})

it('keeps an independent base through repeated boundary undo, repair and redo', () => {
  const versions = [bitmap(25)]
  const ops: Operation[] = []
  const live = new Set(['paint'])
  for (let seq = 26; seq <= 502; seq++) {
    const target = { ...stroke(seq), strokeId: 'gesture-' + seq }
    ops.push(target)
    const plan = planSnapshotReplay(versions, ops, live)
    const due = snapshotDemand(seq, new Map([['paint', versions.at(-1)!.seq]]), plan, versions)
    if (due.has('paint')) versions.push(bitmap(seq))
    if (seq % 100 !== 0) continue
    expect(versions.at(-1)?.seq).toBe(seq)
    for (const type of ['operation_undo', 'operation_redo'] as const) {
      const change = { ...undo, id: 'control-' + seq, type, targetOpId: target.id, seq: seq + 1 }
      // The production resolver includes targets of controls in the window,
      // even when a target is just outside the replay limit.
      const recent = ops.filter(o => o.seq! > seq - 200)
      const ids = new Set(recent.flatMap(o => 'targetOpId' in o ? [o.targetOpId] : []))
      const resolved = ops.filter(o => o.seq! > seq - 200 || ids.has(o.id))
      const bases = selectStrokeUndoBases(versions.filter(v => v.seq >= seq - 200),
        resolved, [target], change, seq, live)
      expect(bases, type + ' at ' + seq).not.toBeNull()
      ops.push(change)
      seq++
      const after = planSnapshotReplay(versions, ops, live)
      if (snapshotDemand(seq, new Map([['paint', versions.at(-1)!.seq]]), after, versions).has('paint')) {
        versions.push(bitmap(seq))
      }
    }
  }
  expect(versions.map(v => v.seq)).toEqual([25, 100, 101, 150, 200, 201, 250, 300, 301, 350, 400, 401, 450, 500, 501])
})

it('retains a usable undo base across 100 snapshot boundaries in a 10k operation log', () => {
  const versions = [bitmap(25)]
  const ops: Operation[] = []
  const live = new Set(['paint'])
  for (let seq = 26; seq <= 10002; seq++) {
    const target = { ...stroke(seq), strokeId: 'gesture-' + seq }
    ops.push(target)
    if (seq % 50 !== 0) continue
    const capture = () => {
      const plan = planSnapshotReplay(versions, ops, live)
      if (snapshotDemand(seq, new Map([['paint', versions.at(-1)!.seq]]), plan, versions).has('paint')) {
        versions.push(bitmap(seq))
      }
    }
    capture()
    if (seq % 100 !== 0) continue
    expect(versions.at(-1)?.seq).toBe(seq)
    for (const type of ['operation_undo', 'operation_redo'] as const) {
      const change = { ...undo, id: 'control-' + seq, type, targetOpId: target.id, seq: seq + 1 }
      const recent = ops.slice(-200)
      const ids = new Set(recent.flatMap(o => 'targetOpId' in o ? [o.targetOpId] : []))
      const resolved = ops.filter(o => o.seq! > seq - 200 || ids.has(o.id))
      const bases = selectStrokeUndoBases(versions.filter(v => v.seq >= seq - 200), resolved, [target], change, seq, live)
      expect(bases, type + ' at ' + seq).not.toBeNull()
      ops.push(change)
      seq++
      capture()
    }
  }
  expect(ops.filter(o => o.type === 'operation_redo')).toHaveLength(100)
  expect(versions.at(-1)?.seq).toBe(10001)
}, 30000)

describe('delayed checkpoint recovery', () => {
  function mount(head: number, anchor?: number) {
    const ops = Array.from({ length: head }, (_, i) => ({ ...stroke(i + 1), strokeId: 'ink-' + i }))
    const target = ops[head - 3]
    const recent = ops.slice(-200)
    db.rooms.set('delayed', {
      nextSeq: head + 1, layerStateSeq: head, aliveIds: new Set(['paint']),
      coveredSeqByLayer: new Map([['paint', head]]), operations: recent,
      operationsById: new Map(recent.map(op => [op.id, op])),
    })
    db.operations.mockResolvedValue(recent.map(data => ({ data })))
    db.snapshots.mockResolvedValueOnce([bitmap(head), bitmap(head - 1)])
      .mockResolvedValueOnce(anchor ? [bitmap(anchor)] : [])
    db.raw.mockReset().mockResolvedValue([])
    const prefix = ops.slice(anchor ?? 0, head - 200).map(data => ({ data }))
    return { prefix, change: { ...undo, targetOpId: target.id } }
  }

  it('reuses only the complete older prefix while rechecking the live window', async () => {
    const { prefix, change } = mount(1629, 105)
    db.operations.mockClear()
    db.raw.mockResolvedValueOnce([]).mockResolvedValueOnce(prefix)
    expect(await checkStrokeUndoExpiry('delayed', change)).toEqual([bitmap(105)])
    const record = db.rooms.get('delayed')
    record.operations.push({ ...change, seq: record.nextSeq++ })
    db.snapshots.mockResolvedValueOnce([bitmap(1629), bitmap(1628)]).mockResolvedValueOnce([bitmap(105)])
    db.raw.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ data: record.operations[0] }])
    const next = { ...change, id: 'next', targetOpId: record.operations[196].id }
    expect(await checkStrokeUndoExpiry('delayed', next)).toEqual([bitmap(105)])
    expect(db.operations).not.toHaveBeenCalled()
    expect(db.raw.mock.calls[4].slice(1)).toEqual(['delayed', 1429, 1430])
  })

  it('uses the pre-burst bitmap without extending gesture eligibility', async () => {
    const { prefix, change } = mount(1629, 105)
    db.raw.mockResolvedValueOnce([]).mockResolvedValueOnce(prefix)
    expect(await checkStrokeUndoExpiry('delayed', change)).toEqual([bitmap(105)])
    const split = mount(1629, 105)
    db.raw.mockResolvedValueOnce([{ seq: 1429 }])
    expect(await checkStrokeUndoExpiry('delayed', split.change)).toBe('history_expired')
    db.snapshots.mockReset()
  })

  it('repairs an independent log but fails closed on a missing row or a cross-layer read', async () => {
    for (const kind of ['complete', 'gap', 'projection'] as const) {
      const { prefix, change } = mount(629)
      if (kind === 'gap') prefix.pop()
      if (kind === 'projection') prefix[0].data.brushSource = { version: 1, projection: [{ id: 'foreign', opacity: 1 }] }
      db.raw.mockResolvedValueOnce([]).mockResolvedValueOnce(prefix)
      expect(await checkStrokeUndoExpiry('delayed', change)).toEqual(
        kind === 'gap' ? 'server_error' : kind === 'complete' ? [] : 'history_expired')
    }
  })

  it('can replay an isolated pencil layer beside unrelated edits, but never across a read edge', async () => {
    for (const readsPaint of [false, true]) {
      const { prefix, change } = mount(629)
      const other = stroke(1, 'other')
      if (readsPaint) other.brushSource = { version: 1, projection: [{ id: 'paint', opacity: 1 }] }
      prefix[0].data = other
      const record = db.rooms.get('delayed')
      record.operations[0] = { ...stroke(430, 'other'), strokeId: 'peer' }
      db.raw.mockResolvedValueOnce([]).mockResolvedValueOnce(prefix)
      expect(await checkStrokeUndoExpiry('delayed', change)).toEqual(readsPaint ? 'history_expired' : [])
    }
  })

  it('does not mistake the last physical snapshot for a usable one', async () => {
    const { change, prefix } = mount(629, 105)
    const old = Array.from({ length: 105 }, (_, i) => ({ data: { ...stroke(i + 1), strokeId: 'ink-' + i } }))
    const control = { ...undo, seq: 106, targetOpId: old[99].data.id }
    db.operations.mockResolvedValueOnce([old[99]])
    db.raw.mockResolvedValueOnce([]).mockResolvedValueOnce([{ data: control }, ...prefix.slice(1)])
      .mockResolvedValueOnce([old[99]]).mockResolvedValueOnce(old)
    expect(await checkStrokeUndoExpiry('delayed', change)).toEqual([])
  })

  it('can recover a complete ink log even after many missed checkpoints', async () => {
    const { change, prefix } = mount(12000)
    db.raw.mockResolvedValueOnce([]).mockResolvedValueOnce(prefix)
    expect(await checkStrokeUndoExpiry('delayed', change)).toEqual([])
  })
})

it('reserves the original replay window for repeated Undo after a boundary Redo', async () => {
  const target = stroke(1)
  const operations: Operation[] = [target]
  for (let seq = 2; seq <= 200; seq++) operations.push({ ...stroke(seq), userId: 'peer', strokeId: String(seq) })
  const record = { nextSeq: 201, aliveIds: new Set(['paint']), coveredSeqByLayer: new Map(),
    operations, operationsById: new Map([[target.id, target]]) }
  db.rooms.set('edge', record)
  db.snapshots.mockResolvedValue([])
  db.raw.mockReset().mockResolvedValue([])
  for (let seq = 201; seq <= 206; seq++) {
    const change = { ...undo, id: 'control-' + seq, seq, targetOpId: target.id,
      type: seq % 2 ? 'operation_undo' as const : 'operation_redo' as const }
    if (seq > 201) {
      db.raw.mockResolvedValueOnce([{ seq: 1 }]).mockResolvedValueOnce([{ seq: seq - 1, firstUndo: 201, data: operations.at(-1) }])
    }
    expect(await checkStrokeUndoExpiry('edge', change)).toEqual([])
    operations.push(change)
    record.nextSeq++
  }
  const again = { ...undo, targetOpId: target.id }
  expect(await checkStrokeUndoExpiry('edge', again)).toBe('history_expired')
  record.nextSeq += 200
  db.raw.mockResolvedValueOnce([{ seq: 1 }]).mockResolvedValueOnce([{ seq: 206, firstUndo: 201 }])
  expect(await checkStrokeUndoExpiry('edge', again)).toBe('history_expired')
})
