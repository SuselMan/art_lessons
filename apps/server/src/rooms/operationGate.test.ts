import { buildStructuralLog, deriveLayerIds } from './structuralLog.js'
import { describe, expect, it } from 'vitest'

import { assignmentLayerId, createBrushRandomStrokeId, packDabs, type Operation, type StrokeOperation } from '@grafetto/shared'

import { generatorOrder264 } from './generatorOrder264.wip.js'
import { operationRejectReason, type GateBoard, type GateLesson } from './operationGate.js'

/** (#612) The operation gate on plain objects. The rules are covered through
 *  the room API in rooms.test.ts; what this file pins is their *order* — which
 *  gates bind the owner too and which the owner walks past — because that is
 *  the part a reordering would break silently. */

const OWNER = 'owner'
const STUDENT = 'student'

function board(patch: Partial<GateBoard> = {}): GateBoard {
  return {
    room: {}, structuralLog: [], operations: [], nextSeq: 1,
    lockedLayerIds: new Set(), sharedLockedLayerIds: new Set(),
    aliveIds: new Set(['layer-1', 'background']), deletedIds: new Set(),
    ...patch,
  }
}

function lesson(patch: Partial<GateLesson> = {}): GateLesson {
  return {
    room: { ownerId: OWNER },
    participants: new Map([[OWNER, { role: 'owner' }], [STUDENT, { role: 'member' }]]),
    targetFrozen: false, frozenUserIds: new Set(),
    ...patch,
  }
}

const base = (userId: string) => ({ id: 'x', userId, timestamp: 0 })
const stroke = (userId: string, layerId = 'layer-1'): StrokeOperation => ({
  ...base(userId), type: 'stroke', layerId, tool: 'pencil', preset: 'HB', color: [0, 0, 0], dabs: [],
})
const del = (userId: string, layerId: string): Operation => ({ ...base(userId), type: 'layer_delete', visibleSeq: 0, layerIds: [layerId] })
const clear = (userId: string): Operation => ({ ...base(userId), type: 'layer_clear', visibleSeq: 0, layerId: 'layer-1' })
const opacity = (userId: string): Operation => ({ ...base(userId), type: 'layer_opacity', layerIds: ['layer-1'], opacity: 0.5 })
const revoke = (userId: string): Operation => ({ ...base(userId), type: 'operation_revoke', targetOpId: 'y' })

const reason = (b: GateBoard, l: GateLesson, op: Operation) => operationRejectReason(b, l, op.userId, op)

it('rejects retired watercolor tools and revisions from old offline clients', () => {
  const wet = { ...stroke(OWNER), tool: 'digitalBrush' as const }
  expect(reason(board(), lesson(), { ...wet, tool: 'watercolor' } as unknown as Operation)).toBe('invalid_operation')
  for (const rev of [27, 28, 29, 30, 31]) {
    const preset = `brush:imported-0f6613dcb06e426cbc165a4b@${rev}:water-95`
    expect(reason(board(), lesson(), { ...wet, preset })).toBe(rev === 31 ? null : 'invalid_operation')
  }
  expect(reason(board(), lesson(), { ...wet, preset: 'brush:imported-7b6dfbc3f7cd44270cf59757@27' })).toBe('invalid_operation')
})

it('rejects incomplete marker258 geometry before owner permission bypass',()=>{
 const dab={x:1,y:2,size:.01,pressure:1,tiltX:0,tiltY:0,angle:0,aspectRatio:1,opacity:1,t:0}
 const complete={...dab,markerSourceSize:.01,markerSourceScale:1}
 const operation=(dabs:typeof dab[])=>({...stroke(OWNER),tool:'digitalBrush',preset:'brush:imported-aaaaaaaaaaaaaaaaaaaaaaaa@258',dabs} as Operation)
 expect(reason(board(),lesson(),operation([complete]))).toBeNull()
 expect(reason(board(),lesson(),operation([dab]))).toBe('invalid_operation')
 const packed={...operation([dab]),dabs:undefined,dabsPacked:packDabs([dab])} as Operation
 expect(reason(board(),lesson(),packed)).toBe('invalid_operation')
})

describe('owner-only operations', () => {
  it('legacy revoke is refused even for owners', () => {
    expect(reason(board(), lesson(), revoke(STUDENT))).toBe('invalid_operation')
    expect(reason(board(), lesson(), revoke(OWNER))).toBe('invalid_operation')
  })
})

describe('gates that bind the owner too', () => {
  // Existence is not a privilege (#289 §8).
  it('a target that is gone', () => {
    expect(reason(board(), lesson(), del(OWNER, 'nope'))).toBe('target_gone')
  })

  // (#222) A closed lesson has stopped changing — the owner reopens it first.
  it('a closed lesson', () => {
    expect(reason(board(), lesson({ room: { ownerId: OWNER, closedAt: '2026-09-26T00:00:00Z' } }), stroke(OWNER))).toBe('room_closed')
  })

  // (#518) Not a privilege but a claim anyone may make and take back.
  it('a shared lock on the layer being painted', () => {
    const locked = board({ sharedLockedLayerIds: new Set(['layer-1']) })
    expect(reason(locked, lesson(), stroke(OWNER))).toBe('layer_locked')
  })

  it('a personal board that is someone else’s — but never the teacher', () => {
    const personal = board({ room: { boardOwnerId: 'another-student' } })
    expect(reason(personal, lesson(), stroke(STUDENT))).toBe('board_not_yours')
    expect(reason(personal, lesson(), stroke(OWNER))).toBeNull()
  })
})

describe('gates the owner walks past', () => {
  it('a frozen room and a frozen participant', () => {
    expect(reason(board(), lesson({ targetFrozen: true }), stroke(STUDENT))).toBe('room_frozen')
    expect(reason(board(), lesson({ targetFrozen: true }), stroke(OWNER))).toBeNull()
    expect(reason(board(), lesson({ frozenUserIds: new Set([STUDENT]) }), stroke(STUDENT))).toBe('participant_frozen')
  })

  it('an owner lock — including on the plural forms (#412)', () => {
    const locked = board({ lockedLayerIds: new Set(['layer-1']) })
    expect(reason(locked, lesson(), stroke(STUDENT))).toBe('layer_owner_locked')
    expect(reason(locked, lesson(), opacity(STUDENT))).toBe('layer_owner_locked')
    expect(reason(locked, lesson(), stroke(OWNER))).toBeNull()
  })
})

describe('what the shared lock does not stop', () => {
  // Emptying a layer from its own row menu is exempt (LOCK_EXEMPT_OP_TYPES).
  it('clearing the layer, and structure — a locked layer can still be deleted', () => {
    const locked = board({ sharedLockedLayerIds: new Set(['layer-1']) })
    expect(reason(locked, lesson(), clear(STUDENT))).toBeNull()
    expect(reason(locked, lesson(), del(STUDENT, 'layer-1'))).toBeNull()
  })
})

describe('content on a destroyed layer (#311)', () => {
  it('recovers confirmed removals and retries missing creations', () => {
    expect(reason(board({ deletedIds: new Set(['layer-9']) }), lesson(), stroke(STUDENT, 'layer-9'))).toBe('target_gone')
    expect(reason(board(), lesson(), stroke(STUDENT, 'layer-new'))).toBe('server_error')
  })
})

it('rejects malformed endpoint metadata permanently, but accepts final endpoint-only chunks',()=>{
 const sample={x:10,y:4,pressure:1,tiltX:0,tiltY:0,size:1,aspectRatio:1,angle:0,opacity:1,t:20,baseSize:1}
 const op:Operation={...base(OWNER),type:'stroke',layerId:'layer-1',tool:'digitalBrush',preset:'qa',color:[0,0,0],dabs:[],strokeId:'gesture',strokeEnd:true,strokeEndSample:sample}
 expect(reason(board(),lesson(),op)).toBeNull()
 expect(reason(board(),lesson(),{...op,strokeEndSample:{...sample,x:NaN}})).toBe('invalid_operation')
 expect(reason(board(),lesson(),{...op,strokeEnd:undefined})).toBe('invalid_operation')
})

describe('recorded brush random metadata', () => {
  const seeds = { version: 1 as const, sequentialSeed: 0, strokeSeed: 0xffffffff }
  const operation = (extra: Record<string, unknown> = {}): Operation => ({
    ...stroke(OWNER), tool: 'digitalBrush', strokeId: createBrushRandomStrokeId('seed-gesture', seeds), brushRandom: seeds, ...extra,
  } as Operation)
  it('permits uint32 endpoints, legacy absence, and a valid empty pen-up operation', () => {
    expect(reason(board(), lesson(), operation())).toBeNull()
    expect(reason(board(), lesson(), stroke(OWNER))).toBeNull()
    expect(reason(board(), lesson(), operation({ strokeEnd: true, dabsPacked: '', strokeEndSample: {
      x: 1, y: 2, size: 3, opacity: 1, pressure: 0, tiltX: 0, tiltY: 0, angle: 0, aspectRatio: 1, baseSize: 4, t: 0,
    } }))).toBeNull()
  })
  it('rejects malformed original metadata before owner and permission shortcuts', () => {
    for (const extra of [
      { brushRandom: undefined }, { brushRandom: { ...seeds, sequentialSeed: 1 } },
      { brushRandom: null }, { brushRandom: { ...seeds, sequentialSeed: -1 } },
      { brushRandom: { ...seeds, strokeSeed: 0x100000000 } }, { brushRandom: { ...seeds, strokeSeed: 1.5 } },
      { brushRandom: { ...seeds, sequentialSeed: NaN } }, { brushRandom: { ...seeds, extra: 1 } },
      { strokeId: '' }, { strokeId: undefined }, { tool: 'pencil' }, { type: 'layer_clear' },
    ]) {
      expect(reason(board(), lesson({ targetFrozen: true }), operation(extra))).toBe('invalid_operation')
    }
  })
})

it('rejects malformed generator input at the generator ordering boundary',()=>{
 const op={...stroke(OWNER),generatorInput264:{version:1 as const,operations:[]}}
 expect(generatorOrder264([],op)).toBe('invalid')
})


describe('assignment folder operation scope', () => {
  const localLayer = assignmentLayerId('alice', 'layer-1')
  const otherLayer = assignmentLayerId('bob', 'layer-1')
  const folder = board({
    aliveIds: new Set([localLayer]),
    assignmentFolder: {
      id: 'alice',
      findOperation: id => id === 'student-stroke' ? { userId: STUDENT } : undefined,
    },
  })

  it('only accepts strokes on layers in the selected folder', () => {
    expect(reason(folder, lesson(), stroke(STUDENT, localLayer))).toBeNull()
    expect(reason(folder, lesson(), stroke(OWNER, otherLayer))).toBe('invalid_operation')
  })

  it('rejects a merge with a source in another folder', () => {
    const merge: Operation = {
      ...base(OWNER), type: 'layer_merge', layerId: assignmentLayerId('alice', 'merged'),
      name: 'Merged', parentId: assignmentLayerId('alice', ''), index: 0,
      sources: [{ id: otherLayer, opacity: 1 }],
    }
    expect(reason(folder, lesson(), merge)).toBe('invalid_operation')
  })

  it('rejects moving an authorized layer into another folder', () => {
    const move: Operation = {
      ...base(OWNER), type: 'layer_move', layerIds: [localLayer],
      parentId: assignmentLayerId('bob', ''), index: 0,
    }
    expect(reason(folder, lesson(), move)).toBe('invalid_operation')
  })

  it('keeps the wrapper outside ordinary layer operations', () => {
    expect(reason(folder, lesson(), del(OWNER, assignmentLayerId('alice', '')))).toBe('invalid_operation')
  })

  it('requires undo to target the participant’s own operation in this folder', () => {
    const undo = (userId: string, targetOpId: string): Operation => ({
      ...base(userId), type: 'operation_undo', targetOpId,
    })
    expect(reason(folder, lesson(), undo(STUDENT, 'student-stroke'))).toBeNull()
    expect(reason(folder, lesson(), undo(OWNER, 'student-stroke'))).toBe('invalid_operation')
    expect(reason(folder, lesson(), undo(STUDENT, 'unknown'))).toBe('invalid_operation')
  })
})

describe('A4: consent belongs to the reviewed layer', () => {
  const change = { ...stroke(STUDENT), seq: 1 }
  const after = board({ operations: [change], nextSeq: 2 })
  const request = (visibleSeq?: number, userId = OWNER): Operation => ({
    ...base(userId), type: 'layer_clear', layerId: 'layer-1', visibleSeq,
  })
  it('requires fresh consent for every edit, including another edit during review', () => {
    expect(reason(after, lesson(), request(0))).toBe('stale_clear')
    expect(reason(after, lesson(), request(1))).toBeNull()
    const again = board({ nextSeq: 3, operations: [change, { ...change, seq: 2, id: 'again' }] })
    expect(reason(again, lesson(), request(1))).toBe('stale_clear')
    expect(reason(again, lesson(), request(2))).toBeNull()
    expect(reason(again, lesson({ targetFrozen: true }), request(2, STUDENT))).toBe('room_frozen')
    expect(reason(board({ lockedLayerIds: new Set(['layer-1']) }), lesson(), request(0, STUDENT))).toBe('layer_owner_locked')
  })
  it('allows independent marks and metadata, but never a gap or an invalid cursor', () => {
    const other = { ...change, layerId: 'other' }
    expect(reason(board({ operations: [other, { ...opacity(OWNER), seq: 2 }], nextSeq: 3 }), lesson(), request(0))).toBeNull()
    for (const seq of [undefined, -1, NaN, 0.5, 2]) expect(reason(after, lesson(), request(seq))).toBe('stale_clear')
    const evicted = board({ nextSeq: 3, operations: [{ ...other, seq: 2 }] })
    expect(reason(evicted, lesson(), request(0))).toBe('stale_clear')
    expect(reason(evicted, lesson(), request(2))).toBeNull()
    expect(reason(board({ aliveIds: new Set() }), lesson(), request(0))).toBe('server_error')
    expect(reason(board({ aliveIds: new Set(), deletedIds: new Set(['layer-1']) }), lesson(), request(0))).toBe('target_gone')
  })
  it('checks multi-layer transforms and history changes too', () => {
    const transform: Operation = { ...base(OWNER), type: 'layer_transform', seq: 1,
      transforms: [{ layerId: 'layer-1', matrix: [1, 0, 0, 1, 3, 5] }] }
    expect(reason(board({ operations: [transform], nextSeq: 2 }), lesson(), request(0))).toBe('stale_clear')
    for (const type of ['operation_undo', 'operation_redo'] as const) {
      const control = { ...base(STUDENT), type, seq: 2, targetOpId: change.id }
      expect(reason(board({ operations: [change, control], nextSeq: 3 }), lesson(), request(1))).toBe('stale_clear')
    }
  })
})

describe('reviewed deletion and protected Redo', () => {
  const remove = { ...base(STUDENT), id: 'delete', type: 'layer_delete', layerIds: ['layer-1'], visibleSeq: 0, seq: 1 } satisfies Operation
  const undo = { ...base(STUDENT), id: 'restore', type: 'operation_undo', targetOpId: remove.id, seq: 2 } satisfies Operation
  const redo = { ...base(STUDENT), id: 'repeat', type: 'operation_redo', targetOpId: remove.id } satisfies Operation
  const after = (operations: Operation[], patch: Partial<GateBoard> = {}) => board({
    structuralLog: buildStructuralLog(operations), operations, nextSeq: operations.length + 1, ...patch,
  })
  it('requires a new review for content, missing versions or gaps but ignores a neighbouring stroke', () => {
    const paint = { ...stroke(OWNER), seq: 1 }
    expect(reason(after([paint]), lesson(), remove)).toBe('stale_delete')
    expect(reason(after([paint]), lesson(), { ...remove, visibleSeq: 1 })).toBeNull()
    expect(reason(after([]), lesson(), { ...remove, visibleSeq: undefined })).toBe('stale_delete')
    expect(reason(after([], { nextSeq: 2 }), lesson(), remove)).toBe('stale_delete')
    expect(reason(after([{ ...paint, layerId: 'other' }]), lesson(), remove)).toBeNull()
  })
  it('protects the entire selection, including moved children outside the resident window', () => {
    const folder = { ...base(OWNER), id: 'f', type: 'folder_add', layerId: 'folder', name: 'F', seq: 1 } satisfies Operation
    const move = { ...base(OWNER), id: 'm', type: 'layer_move', layerIds: ['layer-1'], parentId: 'folder', index: 0, seq: 2 } satisfies Operation
    const tree = after([folder, move], { aliveIds: new Set(['folder', 'layer-1']) })
    const group = { ...remove, layerIds: ['folder', 'layer-1'], visibleSeq: 2 }
    expect(reason(tree, lesson(), { ...group, visibleSeq: 1 })).toBe('stale_delete')
    expect(reason({ ...tree, operations: [] }, lesson(), { ...group, layerIds: ['folder'] })).toBe('stale_delete')
    expect(reason(tree, lesson(), group)).toBeNull()
    expect(reason({ ...tree, lockedLayerIds: new Set(['layer-1']) }, lesson(), group)).toBe('layer_owner_locked')
  })
  it('protects an older peer stroke brought back after the layer was restored', () => {
    const old = { ...stroke(OWNER), id: 'old', seq: 1 }
    const hide = { ...base(OWNER), id: 'hide', type: 'operation_undo', targetOpId: old.id, seq: 2 } satisfies Operation
    const show = { ...hide, id: 'show', type: 'operation_redo', seq: 5 } satisfies Operation
    const restored = after([old, hide, { ...remove, seq: 3, visibleSeq: 2 }, { ...undo, seq: 4 }, show])
    expect(reason(restored, lesson(), redo)).toBe('peer_work')
  })
  it('counts from the latest restoration and checks authorship, locks and missing evidence', () => {
    const restored = after([remove, undo])
    expect(reason(restored, lesson(), redo)).toBeNull()
    expect(reason(restored, lesson(), { ...redo, userId: OWNER })).toBe('invalid_operation')
    expect(reason({ ...restored, lockedLayerIds: new Set(['layer-1']) }, lesson(), redo)).toBe('layer_owner_locked')
    expect(reason({ ...restored, nextSeq: 4 }, lesson(), redo)).toBe('history_expired')
    const paint = { ...stroke(OWNER), seq: 3 }
    expect(reason(after([remove, undo, paint]), lesson(), redo)).toBe('peer_work')
    expect(reason(after([remove, undo, { ...clear(OWNER), seq: 3 }]), lesson(), redo)).toBe('peer_work')
    expect(reason(after([remove, undo, { ...opacity(OWNER), seq: 3 }]), lesson(), redo)).toBeNull()
    expect(reason(after([remove, undo, paint, { ...redo, seq: 4 }, { ...undo, id: 'again', seq: 5 }]), lesson(), redo)).toBeNull()
  })
})

describe('reviewed sources and merge history', () => {
  const sources = ['layer-1', 'upper']
  const result = { ...base(STUDENT), name: 'Result', layerId: 'result', parentId: null, index: 0, visibleSeq: 0 }
  const merge = { ...result, type: 'layer_merge', sources: sources.map(id => ({ id, opacity: 1 })), seq: 1 } satisfies Operation
  const copy = { ...result, type: 'layer_duplicate', sourceId: 'layer-1', sourceOpacity: 1, sourceVisible: true } satisfies Operation
  const undo = { ...base(STUDENT), type: 'operation_undo', id: 'undo', targetOpId: merge.id, seq: 2 } satisfies Operation
  const redo = { ...base(STUDENT), type: 'operation_redo', id: 'redo', targetOpId: merge.id } satisfies Operation
  function state(operations: Operation[], alive = sources) {
    return board({ operations, nextSeq: operations.length + 1, aliveIds: new Set(alive), structuralLog: buildStructuralLog(operations) })
  }

  it.each([merge, copy])('checks the reviewed version for $type', op => {
    expect(reason(state([]), lesson(), op)).toBeNull()
    expect(reason(state([]), lesson(), { ...op, visibleSeq: undefined })).toBe('stale_source')
    expect(reason(state([{ ...stroke(OWNER), seq: 1 }]), lesson(), op)).toBe('stale_source')
    expect(reason(state([{ ...opacity(OWNER), seq: 1 }]), lesson(), op)).toBe('stale_source')
    expect(reason(state([{ ...stroke(OWNER, 'other'), seq: 1 }]), lesson(), op)).toBeNull()
    expect(reason({ ...state([]), nextSeq: 2 }, lesson(), op)).toBe('stale_source')
    expect(reason({ ...state([]), nextSeq: 2 }, lesson(), { ...op, visibleSeq: 1 })).toBeNull()
  })

  it('checks every source, including owner locks, but permits a read-only copy', () => {
    expect(reason(state([{ ...stroke(OWNER, 'upper'), seq: 1 }]), lesson(), merge)).toBe('stale_source')
    const locked = { ...state([]), lockedLayerIds: new Set(sources) }
    expect(reason(locked, lesson(), merge)).toBe('layer_owner_locked')
    expect(reason(locked, lesson(), copy)).toBeNull()
    expect(reason(state([]), lesson(), { ...merge, sources: [merge.sources[0], merge.sources[0]] })).toBe('invalid_operation')
  })

  it('tracks the source folder appearance, ignoring unrelated layers', () => {
    const folder = { ...base(OWNER), id: 'f', type: 'folder_add', layerId: 'folder', name: 'F', seq: 1 } satisfies Operation
    const move = { ...base(OWNER), id: 'm', type: 'layer_move', layerIds: ['upper'], parentId: 'folder', index: 0, seq: 2 } satisfies Operation
    const change = { ...base(OWNER), id: 'a', type: 'layer_opacity', layerIds: ['folder'], opacity: 0.3, seq: 3 } satisfies Operation
    const reviewed = { ...merge, visibleSeq: 2 }
    expect(reason(state([folder, move, change]), lesson(), reviewed)).toBe('stale_source')
    expect(reason(state([folder, move, { ...change, layerIds: ['other'] }]), lesson(), reviewed)).toBeNull()
  })

  it('protects the result against Undo after peer paint or a dependent copy', () => {
    expect(reason(state([merge], ['result']), lesson(), undo)).toBeNull()
    const peer = { ...stroke(OWNER, 'result'), id: 'peer', seq: 2 }
    expect(reason(state([merge, peer], ['result']), lesson(), undo)).toBe('peer_work')
    const dependent = { ...copy, id: 'copy', sourceId: 'result', layerId: 'new', seq: 2, userId: OWNER }
    expect(reason(state([merge, dependent], ['result', 'new']), lesson(), undo)).toBe('dependent_work')
    expect(reason(state([merge], ['result']), lesson(), { ...undo, userId: OWNER })).toBe('invalid_operation')
  })

  it('checks restored sources from the latest Undo and refuses missing evidence', () => {
    expect(reason(state([merge, undo]), lesson(), redo)).toBeNull()
    const peer = { ...stroke(OWNER, 'upper'), id: 'peer', seq: 3 }
    expect(reason(state([merge, undo, peer]), lesson(), redo)).toBe('peer_work')
    expect(reason(state([merge, undo, { ...peer, layerId: 'other' }]), lesson(), redo)).toBeNull()
    expect(reason({ ...state([merge, undo]), nextSeq: 4 }, lesson(), redo)).toBe('history_expired')
    expect(reason({ ...state([merge, undo]), lockedLayerIds: new Set(['upper']) }, lesson(), redo)).toBe('layer_owner_locked')
  })
})

describe('reviewed moves', () => {
  const folder = (id: string, parentId: string | null = null) =>
    ({ ...base(OWNER), id, type: 'folder_add', layerId: id, name: id, parentId } satisfies Operation)
  const move = (id: string, parentId: string | null, visibleSeq: number, user = OWNER) =>
    ({ ...base(user), id: 'm' + id, type: 'layer_move', layerIds: [id], parentId, index: 0, visibleSeq, beforeId: null } satisfies Operation)
  const room = (...ops: Operation[]) => {
    const operations = ops.map((op, i) => ({ ...op, seq: i + 1 }))
    const structuralLog = buildStructuralLog(operations)
    return board({ operations, structuralLog, nextSeq: operations.length + 1, ...deriveLayerIds(structuralLog) })
  }
  const a = folder('a'), b = folder('b'), ab = move('a', 'b', 2)
  const undo = { ...base(OWNER), type: 'operation_undo', targetOpId: ab.id } satisfies Operation
  const redo = { ...undo, type: 'operation_redo' } satisfies Operation
  it('refuses cycles even at the current head and stale reorders without a cycle', () => {
    const current = room(a, b, ab)
    expect(reason(current, lesson(), move('b', 'a', 3, STUDENT))).toBe('stale_move')
    expect(reason(current, lesson(), move('a', null, 2, STUDENT))).toBe('stale_move')
    expect(reason(current, lesson(), move('a', null, 3, STUDENT))).toBeNull()
    expect(reason(current, lesson(), { ...ab, layerIds: ['a', 'b'], parentId: null, visibleSeq: 3 })).toBe('stale_move')
  })
  it('keeps independent insertions and paint, but requires a complete review and a live sibling', () => {
    const current = room(a, b, folder('c'), stroke(STUDENT))
    const reorder = { ...move('a', null, 2), beforeId: 'b' }
    expect(reason(current, lesson(), reorder)).toBeNull()
    expect(reason({ ...current, operations: [] }, lesson(), reorder)).toBe('stale_move')
    expect(reason(current, lesson(), { ...reorder, visibleSeq: 5 })).toBe('stale_move')
    expect(reason(current, lesson(), { ...reorder, beforeId: undefined })).toBe('stale_move')
    expect(reason(current, lesson(), { ...reorder, beforeId: 'missing' })).toBe('stale_move')
    expect(reason(room(a, b, move('b', null, 2)), lesson(), reorder)).toBe('stale_move')
    expect(reason(current, lesson(), { ...ab, parentId: 'layer-1' })).toBe('target_gone')
    expect(reason(current, lesson(), { ...ab, layerIds: ['a', 'missing'] })).toBe('target_gone')
    expect(reason(current, lesson(), { ...ab, layerIds: ['a', 'a'] })).toBe('invalid_operation')
    expect(reason(current, lesson(), { ...ab, layerIds: ['background'] })).toBe('invalid_operation')
    expect(reason(current, lesson(), { ...ab, index: -1 })).toBe('invalid_operation')
  })
  it('protects later moves on Undo and Redo, permits drawing and checks authorship and locks', () => {
    const peer = { ...move('a', null, 3, STUDENT), id: 'peer' }
    expect(reason(room(a, b, ab, peer), lesson(), undo)).toBe('dependent_work')
    expect(reason(room(a, b, ab, undo, peer), lesson(), redo)).toBe('dependent_work')
    expect(reason(room(a, b, ab, stroke(STUDENT)), lesson(), undo)).toBeNull()
    expect(reason(room(a, b, ab, undo), lesson(), redo)).toBeNull()
    expect(reason(room(a, b, ab), lesson(), { ...undo, userId: STUDENT })).toBe('invalid_operation')
    expect(reason({ ...room(a, b), lockedLayerIds: new Set(['b']) }, lesson(), { ...ab, userId: STUDENT })).toBe('layer_owner_locked')
  })
  it('does not orphan a subtree or invalidate a later move by restoring the old parent', () => {
    const nested = folder('a', 'b'), out = move('a', null, 2)
    expect(reason(room(b, nested, out, del(STUDENT, 'b')), lesson(), undo)).toBe('target_gone')
    expect(reason(room(b, nested, out, move('b', 'a', 3, STUDENT)), lesson(), undo)).toBe('dependent_work')
    expect(reason(room(a, b, ab, move('b', 'a', 3, STUDENT)), lesson(), undo)).toBe('dependent_work')
  })
})
