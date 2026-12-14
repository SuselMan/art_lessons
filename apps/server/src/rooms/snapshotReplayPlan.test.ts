import { describe, expect, it } from 'vitest'
import type { Operation } from '@grafetto/shared'
import { planSnapshotReplay } from './snapshotReplayPlan.js'

const stroke = (id: string, seq: number, layerId = 'L'): Operation => ({
  id, seq, layerId, type: 'stroke', userId: 'A', timestamp: seq, tool: 'pencil',
  preset: 'HB', color: [0, 0, 0], dabs: [],
})
const change = (id: string, seq: number, targetOpId: string, type: 'operation_undo' | 'operation_redo' | 'operation_revoke' = 'operation_undo'): Operation => ({ id, seq, targetOpId, type, userId: 'A', timestamp: seq })
const snapshot = (seq: number, layerId = 'L') => ({ layerId, seq, hash: 'hash-' + seq })

describe('snapshot history dependency selection', () => {
  it('keeps normal room snapshots and does not request unrelated history', () => {
    const p = planSnapshotReplay([snapshot(5), snapshot(4, 'other')], [stroke('s', 3)])
    expect(p.coverage).toEqual(new Map([['L', 5], ['other', 4]]))
    expect(p.historyLayers.size).toBe(0)
  })
  it('rejects actual undo5 snapshot after redo6 of stroke3, without changing other layer', () => {
    const p = planSnapshotReplay([snapshot(5), snapshot(10, 'other')], [stroke('s', 3), change('u', 5, 's'), change('r', 6, 's', 'operation_redo')])
    expect(p.snapshots).toEqual([snapshot(10, 'other')])
    expect(p.historyLayers).toEqual(new Set(['L']))
  })
  it('includes the boundary mutation in snapshot state and uses it until a later change', () => {
    expect(planSnapshotReplay([snapshot(5)], [stroke('s', 3), change('u', 5, 's')]).coverage.get('L')).toBe(5)
  })
  it('keeps the newest snapshot if a superseded snapshot predates the undo', () => {
    const p = planSnapshotReplay([snapshot(8), snapshot(5), snapshot(2)], [
      stroke('s', 3), change('u', 6, 's'),
    ])
    expect(p.snapshots).toEqual([snapshot(8)])
    expect(p.historyLayers.size).toBe(0)
  })
  it('keeps the bitmap of a projected reader baked after its source undo', () => {
    const read: Operation = {
      ...stroke('read', 4, 'T'), type: 'stroke',
      brushSource: { version: 1, projection: [{ id: 'L', opacity: 1 }] },
    }
    const p = planSnapshotReplay([snapshot(5), snapshot(5, 'T'), snapshot(8), snapshot(8, 'T')], [
      stroke('s', 3), read, change('u', 6, 's'),
    ])
    expect(p.coverage).toEqual(new Map([['L', 8], ['T', 8]]))
    expect(p.historyLayers.size).toBe(0)
  })
  it('selects a retained snapshot before target instead of discarding all acceleration', () => {
    const p = planSnapshotReplay([snapshot(5), snapshot(2)], [stroke('s', 3), change('u', 6, 's')])
    expect(p.coverage.get('L')).toBe(2)
    expect(p.historyLayers.size).toBe(0)
  })
  it('rejects equality target watermark and takes earliest target for multiple changes', () => {
    const p = planSnapshotReplay([snapshot(5), snapshot(2)], [stroke('s', 5), stroke('early', 2), change('u', 6, 's'), change('r', 7, 'early', 'operation_revoke')])
    expect(p.coverage.has('L')).toBe(false)
  })
  it('conservatively invalidates undo/redo net-done and recursive meta targets', () => {
    const p = planSnapshotReplay([snapshot(5)], [stroke('s', 3), change('u', 6, 's'), change('r', 7, 'u', 'operation_redo')])
    expect(p.historyLayers.has('L')).toBe(true)
  })
  it('fails closed when a cold-load target has not been resolved', () => {
    expect(planSnapshotReplay([snapshot(5)], [change('u', 6, 'missing')]).unresolvedTargets).toEqual(new Set(['missing']))
  })
  it('loads duplicate source and nested merge sources when result must replay', () => {
    const merge: Operation = { id: 'm', seq: 4, timestamp: 4, userId: 'A', type: 'layer_merge', layerId: 'M', name: 'M', sources: [{ id: 'S', opacity: 1 }], parentId: null, index: 0 }
    const copy: Operation = { id: 'd', seq: 5, timestamp: 5, userId: 'A', type: 'layer_duplicate', layerId: 'D', sourceId: 'M', name: 'D', sourceOpacity: 1, sourceVisible: true, parentId: null, index: 0 }
    const p = planSnapshotReplay([snapshot(6, 'D'), snapshot(4, 'M'), snapshot(3, 'S')], [merge, copy, change('u', 7, 'd')])
    expect(p.historyLayers).toEqual(new Set(['M', 'S', 'D']))
    expect(p.snapshots).toEqual([])
  })
})


describe('structural coverage independently from pixel candidates', () => {
  it('requires original structure and deleted source history even with no source blob', () => {
    const target: Operation = { id: 'delete3', seq: 3, timestamp: 3, userId: 'A', type: 'layer_delete', layerIds: ['S'] }
    const plan = planSnapshotReplay([snapshot(5, 'unrelated')], [target, change('undo6', 6, target.id)], undefined, 5)
    expect(plan.replayStructure).toBe(true)
    expect(plan.historyLayers).toContain('S')
    expect(plan.snapshots).toEqual([snapshot(5, 'unrelated')])
  })
  it('does not rebuild an uploaded tree for a mutation already included at its boundary', () => {
    const target: Operation = { id: 'delete3', seq: 3, timestamp: 3, userId: 'A', type: 'layer_delete', layerIds: ['S'] }
    expect(planSnapshotReplay([snapshot(5)], [target, change('undo5', 5, target.id)], undefined, 5).replayStructure).toBeUndefined()
  })
  it('does not substitute structural replay for ordinary covered pigment undo', () => {
    expect(planSnapshotReplay([snapshot(5)], [stroke('s', 3), change('undo6', 6, 's')], undefined, 5).replayStructure).toBeUndefined()
  })
})


it('loads projected source history when a source snapshot is newer than its reader',()=>{
 const read:Operation={...stroke('read',5,'T'),type:'stroke',layerId:'T',tool:'digitalBrush',preset:'brush:imported-0123456789abcdef@38',color:[0,0,0],dabs:[],brushSource:{version:1,projection:[{id:'S',opacity:1},{id:'T',opacity:1}]}}
 const plan=planSnapshotReplay([snapshot(7,'S')],[stroke('s',3,'S'),read],new Set(['S','T']))
 expect(plan.historyLayers).toContain('S');expect(plan.coverage.has('S')).toBe(false)
})
it('invalidates a snapshot of a projected reader when an earlier source stroke is undone later',()=>{
 const source=stroke('source',2,'S'),read:Operation={...stroke('read',4,'T'),type:'stroke',layerId:'T',tool:'digitalBrush',preset:'test',color:[0,0,0],dabs:[],brushSource:{version:1,projection:[{id:'S',opacity:1}]}}
 const plan=planSnapshotReplay([snapshot(5,'T'),snapshot(5,'S')],[source,read,change('undo',6,'source')],new Set(['S','T']))
 expect(plan.coverage.has('T')).toBe(false);expect(plan.historyLayers).toContain('T');expect(plan.historyLayers).toContain('S')
})
it('invalidates a snapshot containing an earlier chunk when undo targets a later chunk of the same gesture',()=>{
 const a={...stroke('first',1),strokeId:'long-gesture'} as Operation
 const b={...stroke('last',3),strokeId:'long-gesture'} as Operation
 const dry:Operation={id:'dry',type:'paper_dry',userId:'A',timestamp:2,seq:2}
 const p=planSnapshotReplay([snapshot(2),snapshot(2,'safe')],[a,dry,b,change('undo',4,'last')])
 expect(p.coverage.has('L')).toBe(false)
 expect(p.historyLayers.has('L')).toBe(true)
 expect(p.coverage.get('safe')).toBe(2)
})

it('expands cross-layer chunks but excludes another author and future chunks',()=>{
 const chunks=[{...stroke('first',1,'L'),strokeId:'G'},{...stroke('last',3,'tail'),strokeId:'G'},
 {...stroke('stranger',1,'other'),strokeId:'G',userId:'B'},{...stroke('future',5,'future'),strokeId:'G'}] as Operation[]
 const p=planSnapshotReplay([snapshot(2,'L'),snapshot(2,'other'),snapshot(5,'future')],[...chunks,change('u',4,'last')])
 expect(p.coverage.has('L')).toBe(false)
 expect(p.coverage.get('other')).toBe(2)
 expect(p.coverage.get('future')).toBe(5)
})
it('a revoke removes just its named chunk, matching the client state machine',()=>{
 const chunks=[{...stroke('first',1),strokeId:'G'},{...stroke('last',3),strokeId:'G'}] as Operation[]
 const p=planSnapshotReplay([snapshot(2)],[...chunks,change('revoke',4,'last','operation_revoke')])
 expect(p.coverage.get('L')).toBe(2)
})
it('retains a snapshot before the earliest affected sibling, including on redo',()=>{
 const chunks=[{...stroke('first',2),strokeId:'G'},{...stroke('last',4),strokeId:'G'}] as Operation[]
 const p=planSnapshotReplay([snapshot(3),snapshot(1)],[...chunks,change('undo',5,'last'),change('redo',6,'last','operation_redo')])
 expect(p.coverage.get('L')).toBe(1)
})
