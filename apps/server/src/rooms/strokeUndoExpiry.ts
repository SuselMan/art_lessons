import { paintedLayerIds, dependentReadOperations, operationReadLayerIds, SNAPSHOT_SEQ_INTERVAL, type Operation, type RejectReason, type StrokeHistoryBase } from '@grafetto/shared'

import { checkCreationUndo } from './creationUndo.js'
import { prisma } from '../db/prisma.js'
import { activeStrokeUndos } from './activeStrokeUndos.js'
import { flushRoomWrites, lessonRecordOf, rooms } from './roomRegistry.js'
import { historyTargetResolver } from './snapshotReplayLoader.js'
import { planSnapshotReplay, type SnapshotCandidate } from './snapshotReplayPlan.js'

type HistoryChange = Extract<Operation, { type: 'operation_undo' | 'operation_redo' }>
type Stroke = Extract<Operation, { type: 'stroke' }>
type StoredCandidate = SnapshotCandidate & { verification?: string }
export const MAX_STROKE_HISTORY_OPS = 2 * SNAPSHOT_SEQ_INTERVAL

// A delayed checkpoint can land after the stroke it was meant to protect.
// Keep two more intervals of pixels without admitting any older gestures.
export const MAX_STROKE_REPLAY_OPS = 2 * MAX_STROKE_HISTORY_OPS

function historyHeaders(roomId: string, oldestBase: number, head: number) {
  return prisma.$queryRaw<{ data: Operation }[]>`
    SELECT CASE WHEN type = 'stroke' THEN jsonb_build_object(
      'id', id, 'type', type, 'seq', seq, 'userId', "userId", 'layerId', "layerId",
      'strokeId', data->'strokeId', 'brushSource', data->'brushSource'
    ) ELSE data END AS data FROM "Operation"
    WHERE "roomId" = ${roomId} AND seq > ${oldestBase} AND seq <= ${head}
  `
}

export function selectStrokeUndoBases(
  snapshots: readonly StoredCandidate[], recent: readonly Operation[],
  gesture: readonly Stroke[], change: HistoryChange, head: number,
  liveLayers: ReadonlySet<string>, structuralSeq?: number,
  oldestBase = Math.max(0, head - MAX_STROKE_HISTORY_OPS),
): StrokeHistoryBase[] | null {
  const affected = new Map<string, number>()
  for (const op of [...gesture, ...dependentReadOperations(recent, gesture)]) {
    if (!('layerId' in op) || typeof op.layerId !== 'string') continue
    affected.set(op.layerId, Math.min(affected.get(op.layerId) ?? Infinity, op.seq!))
  }
  // Multiple repairs in the same interval do not consume additional history.
  if (gesture.some(chunk => (chunk.seq ?? 0) <= oldestBase)) return null

  const usable = snapshots.filter(snapshot => snapshot.verification !== 'disputed')
    .map(({ layerId, seq, hash }) => ({ layerId, seq, hash }))
  const current = planSnapshotReplay(usable, recent, liveLayers, structuralSeq)
  const next = planSnapshotReplay(usable, [...recent, { ...change, seq: head + 1 }], liveLayers, structuralSeq)
  if (next.unresolvedTargets.size || (next.replayStructure && !current.replayStructure)) return null
  const created = new Set(recent.flatMap(op =>
    op.type === 'layer_add' || op.type === 'layer_merge' || op.type === 'layer_duplicate' ? [op.layerId] : []))
  for (const layer of next.historyLayers) {
    if (!current.historyLayers.has(layer)) affected.set(layer, affected.get(layer) ?? Infinity)
  }
  // A replayed copy, merge or projection also needs its sources at the
  // historical read, even when another read already required that source.
  let discovered = true
  while (discovered) {
    discovered = false
    for (const op of recent) {
      if (!('layerId' in op) || typeof op.layerId !== 'string' || !affected.has(op.layerId)) continue
      if ((op.seq ?? 0) <= (next.coverage.get(op.layerId) ?? 0)) continue
      for (const source of operationReadLayerIds(op)) if (!affected.has(source)) {
        affected.set(source, Infinity)
        discovered = true
      }
    }
  }
  for (const [layer, first] of affected) {
    const base = next.coverage.get(layer)
    if (base !== undefined && oldestBase <= base && base < first) continue
    // A previous undo may already have forced this layer to replay its log.
    // A change wholly after every physical bitmap cannot invalidate another
    // pixel in that base. Do not waive the check for a historical read source
    // or a *new* replay requirement, or return an unusable bitmap to a client.
    if (base === undefined && Number.isFinite(first) && first > oldestBase
      && (!next.historyLayers.has(layer) || current.historyLayers.has(layer))
      && !snapshots.some(s => s.layerId === layer && s.seq >= first)) continue
    if (base === undefined && (oldestBase === 0 || created.has(layer))) continue
    return null
  }
  return next.snapshots.filter(snapshot => affected.has(snapshot.layerId))
}

export async function checkStrokeUndoExpiry(roomId: string, change: HistoryChange): Promise<RejectReason | StrokeHistoryBase[]> {
  const record = rooms.get(roomId)
  if (!record) return 'not_joined'
  const head = record.nextSeq - 1
  const coverage = [...record.coveredSeqByLayer]
  const structuralSeq = record.layerStateSeq ?? undefined
  await flushRoomWrites(roomId)
  const resident = record.operationsById.get(change.targetOpId)
  const stored = resident ? null : await prisma.operation.findFirst({
    where: { id: change.targetOpId, roomId }, select: { data: true },
  })
  const target = resident ?? (stored?.data as Operation | undefined)
  if (!target) return 'server_error' // Creation can still be in flight on another connection.
  if (target.userId !== change.userId) return 'invalid_operation'
  if (!resident && record.lockedLayerIds?.size && paintedLayerIds(target).some(id => record.lockedLayerIds.has(id)) &&
      change.userId !== lessonRecordOf(record).room.ownerId) return 'layer_owner_locked'
  // A stored deletion without its structural entry has no trusted restoration boundary.
  if (((change.type === 'operation_redo' && target.type === 'layer_delete') || target.type === 'layer_merge' || target.type === 'layer_move') &&
      !record.structuralLog.some(entry => entry.op.id === target.id)) return 'history_expired'
  if (change.type === 'operation_undo' && (target.type === 'layer_add' || target.type === 'folder_add' || target.type === 'layer_duplicate')) {
    const reason = await checkCreationUndo(roomId, record, change, head, target)
    if (rooms.get(roomId) !== record || record.nextSeq !== head + 1) return 'server_error'
    return reason ?? []
  }
  if (target.type !== 'stroke') return []

  // A confirmed undo reserves the replay window it was admitted with.
  // Still plan against today's head, including any intervening peer reads.
  const [reservation] = change.type === 'operation_redo'
    ? await activeStrokeUndos(roomId, head, target) : []
  if (change.type === 'operation_redo' && !reservation) return 'history_expired'
  const windowHead = reservation ? reservation.seq - 1 : head
  const oldestBase = Math.max(0, windowHead - MAX_STROKE_HISTORY_OPS)
  if ((target.seq ?? 0) <= oldestBase) return 'history_expired'
  const [rows, snapshots, earlier] = await Promise.all([
    reservation && head - oldestBase > MAX_STROKE_HISTORY_OPS
      ? historyHeaders(roomId, oldestBase, head)
      : prisma.operation.findMany({
        where: { roomId, seq: { gt: oldestBase, lte: head } }, select: { data: true },
      }),
    prisma.roomLayerSnapshot.findMany({
      where: { roomId, seq: { gte: oldestBase, lte: head } },
      orderBy: { seq: 'desc' },
      select: { layerId: true, seq: true, hash: true, verification: true },
    }),
    oldestBase > 0 && target.strokeId ? prisma.$queryRaw<{ seq: number }[]>`
      SELECT seq FROM "Operation"
      WHERE "roomId" = ${roomId} AND "userId" = ${target.userId} AND type = 'stroke'
        AND seq <= ${oldestBase} AND data #> '{strokeId}' = to_jsonb(${target.strokeId}::text)
      LIMIT 1
    ` : [],
  ])
  if (earlier.length) return 'history_expired'
  const recentById = new Map(rows.map(({ data }) => [(data as Operation).id, data as Operation]))
  // Include accepted operations if a queued database write failed.
  for (let i = record.operations.length - 1; i >= 0; i--) {
    const op = record.operations[i]
    if ((op.seq ?? 0) <= oldestBase) break
    recentById.set(op.id, op)
  }
  const recent = [...recentById.values()]
  const gesture = target.strokeId ? recent.filter((op): op is Stroke =>
    op.type === 'stroke' && op.userId === target.userId && op.strokeId === target.strokeId) : [target]
  if (!gesture.length || recent.length !== head - oldestBase) return 'server_error'
  const eligible = snapshots
  // Check the window and the requested gesture before enriching the plan.
  // References outside it can invalidate an older bitmap, but never extend
  // the allowed replay depth or make an expired gesture eligible.
  if (oldestBase > 0) {
    const usable = eligible.filter(snapshot => snapshot.verification !== 'disputed')
    const floor = usable.length ? Math.min(structuralSeq ?? Infinity, ...usable.map(s => s.seq)) : 0
    await historyTargetResolver(roomId, recentById, head, floor).resolveHistoryTargets()
  }
  let bases = selectStrokeUndoBases(eligible, [...recentById.values()], gesture, change, head, record.aliveIds, structuralSeq, oldestBase)
  if (bases === null && oldestBase > 0) {
    // Only the replay prefix grows. The age and whole-gesture checks above
    // have already run against the original admission window.
    const replayFloor = Math.max(0, windowHead - MAX_STROKE_REPLAY_OPS)
    const older = await prisma.roomLayerSnapshot.findMany({
      where: { roomId, seq: { gte: replayFloor, lt: oldestBase } },
      select: { layerId: true, seq: true, hash: true, verification: true },
    })
    const candidates = [...eligible, ...older]
    const first = Math.min(...gesture.map(op => op.seq!))
    const hasAnchor = older.some(s => s.layerId === target.layerId && s.seq < first && s.verification !== 'disputed')
    // Old releases could already have deleted every pre-stroke bitmap.
    // Permit a bounded cold repair only for a complete, small, independent
    // ink log. Never extend this to projections, structural reads or gaps.
    const cold = !hasAnchor && windowHead <= 2 * MAX_STROKE_REPLAY_OPS
      && candidates.some(s => s.layerId === target.layerId && s.seq >= first)
      && !candidates.some(s => s.verification === 'disputed')
    if (hasAnchor || cold) {
      // Redo inherits the admitted prefix even when peers have advanced the head.
      if (cold) {
        const [size] = await prisma.$queryRaw<{ fits: boolean }[]>`
          SELECT SUM(pg_column_size(data)) <= 16777216 AS fits FROM "Operation"
          WHERE "roomId" = ${roomId} AND seq <= ${windowHead}
        `
        if (!size?.fits) return 'history_expired'
      }
      const floor = hasAnchor ? Math.min(...older.map(s => s.seq)) : 0
      const prefix = await historyHeaders(roomId, floor, oldestBase)
      if (prefix.length !== oldestBase - floor) return 'server_error'
      const complete = new Map(recent.map(op => [op.id, op]))
      for (const { data } of prefix) complete.set(data.id, data)
      if (complete.size !== head - floor) return 'server_error'
      const independent = !cold || [...complete.values()].every(op =>
        op.type === 'operation_undo' || op.type === 'operation_redo' ||
        (op.type === 'stroke' && op.layerId === target.layerId && !operationReadLayerIds(op).length))
      if (independent) {
        if (floor > 0) await historyTargetResolver(roomId, complete, head, floor).resolveHistoryTargets()
        bases = selectStrokeUndoBases(candidates, [...complete.values()], gesture, change, head, record.aliveIds, structuralSeq, floor)
      }
    }
  }
  if (rooms.get(roomId) !== record || record.nextSeq !== head + 1
    || (record.layerStateSeq ?? undefined) !== structuralSeq
    || coverage.length !== record.coveredSeqByLayer.size
    || coverage.some(([layer, seq]) => record.coveredSeqByLayer.get(layer) !== seq)) return 'server_error'
  return bases ?? 'history_expired'
}
