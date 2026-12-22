import {
  decideConflict, describeConflict, operationReadLayerIds, paintedLayerIds,
  type LayerFacts, type Operation, type RejectReason,
} from '@grafetto/shared'
import { prisma } from '../db/prisma.js'
import type { RoomRecord } from './roomRegistry.js'

type Undo = Extract<Operation, { type: 'operation_undo' }>
type Alive = Extract<LayerFacts, { status: 'alive' }>

// Snapshots can evict individual strokes. Read metadata for missing ranges
// without pulling brush dabs, images or paste buffers back into the room.
async function history(roomId: string, record: RoomRecord, since: number, head: number) {
  const ops = new Map<number, Operation>()
  for (let i = record.operations.length - 1; i >= 0; i--) {
    const op = record.operations[i]
    if (op.seq === undefined || op.seq > head) continue
    if (op.seq <= since) break
    ops.set(op.seq, op)
  }
  if (ops.size !== head - since) {
    const rows = await prisma.$queryRaw<Operation[]>`
      SELECT id, seq, type, "userId", "layerId", data->>'parentId' AS "parentId",
        data->>'sourceId' AS "sourceId", data->'sources' AS sources,
        data->'transforms' AS transforms,
        jsonb_build_object('projection', data#>'{brushSource,projection}') AS "brushSource"
      FROM "Operation" WHERE "roomId" = ${roomId} AND seq > ${since} AND seq <= ${head}
    `
    for (const row of rows) if (row.seq !== undefined && !ops.has(row.seq)) ops.set(row.seq, row)
  }
  return ops.size === head - since ? ops.values() : null
}

export async function checkCreationUndo(roomId: string, record: RoomRecord, change: Undo, head: number,
  target: Extract<Operation, { type: 'layer_add' | 'folder_add' | 'layer_duplicate' }>): Promise<RejectReason | null> {
  const entry = record.structuralLog.find(e => e.op.id === change.targetOpId)
  if (!entry) return 'invalid_operation'
  const effect = describeConflict(change, { op: target, state: entry.state })
  if (effect.kind !== 'remove') return effect.kind === 'incomplete' ? 'server_error' : 'invalid_operation'
  const id = target.layerId
  if (!record.aliveIds.has(id)) return 'target_gone'
  const tail = await history(roomId, record, effect.since, head)
  if (!tail) return 'server_error'
  const facts: Alive = { status: 'alive', lastPeerEdit: 0, dependency: 'none' }
  const undoneByAuthor = new Set(record.structuralLog
    .filter(e => e.op.userId === change.userId && e.state !== 'done').map(e => e.op.id))
  // The resident and SQL portions may arrive in different orders. A copy
  // made before any paint is independent. A populated copy needs its source
  // during replay, including pixels subsequently undone by the author.
  let firstPaint = target.type === 'layer_duplicate' ? effect.since : Infinity
  let lastCopy = -1
  for (const op of tail) {
    if (paintedLayerIds(op).includes(id)) firstPaint = Math.min(firstPaint, op.seq!)

    // Even an erased or undone stroke may be needed for the peer's Redo.
    if (op.userId !== change.userId && paintedLayerIds(op).includes(id)) {
      facts.lastPeerEdit = Math.max(facts.lastPeerEdit, op.seq!)
    }
    if (op.userId === change.userId && undoneByAuthor.has(op.id)) continue
    if (target.type === 'folder_add' && 'parentId' in op && op.parentId === id) facts.dependency = 'child'
    if (op.type === 'layer_duplicate' && op.sourceId === id) lastCopy = Math.max(lastCopy, op.seq!)
    else if (operationReadLayerIds(op).includes(id)) facts.dependency = 'copy'
  }
  if (lastCopy > firstPaint) facts.dependency = 'copy'
  const decision = decideConflict(effect, new Map([[id, facts]]))
  if (decision.action === 'apply') return null
  if (decision.action !== 'reject') return 'server_error'
  return decision.reason === 'peer_work' ? 'peer_work' : 'dependent_work'
}
