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

export function historyHeaders(roomId: string, oldestBase: number, head: number) {
  return prisma.$queryRaw<{ data: Operation }[]>`
    SELECT CASE WHEN type = 'stroke' THEN jsonb_build_object(
      'id', id, 'type', type, 'seq', seq, 'userId', "userId", 'layerId', "layerId",
      'strokeId', data->'strokeId', 'brushSource', data->'brushSource'
    ) ELSE data END AS data FROM "Operation"
    WHERE "roomId" = ${roomId} AND seq > ${oldestBase} AND seq <= ${head}
  `
}

// Only cache complete immutable ranges of the append-only operation log.
// Snapshot validity, peer reads and the current head are checked on every Undo.
// Keep at most one bounded prefix per live room, never the stroke payloads.
const prefixes = new WeakMap<object, { after: number; end: number; bytes: number; rows: { data: Operation }[] }>()

async function replayHeaders(record: object, roomId: string, after: number, end: number) {
  const prior = prefixes.get(record)
  const cached = prior && prior.after === after && prior.end <= end ? prior : undefined
  if (cached?.end === end) return cached.rows
  const delta = await historyHeaders(roomId, cached?.end ?? after, end)
  const rows = cached ? cached.rows.concat(delta) : delta
  if (rows.length === end - after && rows.length <= 25000) {
    const bytes = (cached?.bytes ?? 0) + Buffer.byteLength(JSON.stringify(delta))
    if (bytes <= 8_000_000) prefixes.set(record, { after, end, rows, bytes })
  }
  return rows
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

  // A Redo renews only its own gesture. Repeated flips must replay from
  // the admitted Undo window, never from a bitmap containing that stroke.
  const floor = Math.max(0, head - MAX_STROKE_HISTORY_OPS)
  const [earlier] = floor > 0 && target.strokeId ? await prisma.$queryRaw<{ seq: number }[]>`
    SELECT seq FROM "Operation"
    WHERE "roomId" = ${roomId} AND "userId" = ${target.userId} AND type = 'stroke'
      AND seq <= ${floor} AND data #> '{strokeId}' = to_jsonb(${target.strokeId}::text)
    ORDER BY seq LIMIT 1
  ` : []
  const firstSeq = Math.min(target.seq ?? 0, earlier?.seq ?? Infinity)
  const redo = change.type === 'operation_redo'
  const needsReservation = redo || firstSeq <= floor
  const [reservation] = needsReservation
    ? await activeStrokeUndos(roomId, head, target, redo ? 'operation_undo' : 'operation_redo') : []
  if (needsReservation && (!reservation || (!redo && reservation.seq <= floor))) return 'history_expired'
  const windowHead = reservation ? (reservation.firstUndo ?? reservation.seq) - 1 : head
  const oldestBase = Math.max(0, windowHead - MAX_STROKE_HISTORY_OPS)
  if (firstSeq <= oldestBase) return 'history_expired'
  const tail = record.operations.slice(-(head - oldestBase))
  const completeTail = tail.length === head - oldestBase && tail.every((op, i) => op.seq === oldestBase + i + 1)
  const [rows, snapshots] = await Promise.all([
    completeTail ? [] : reservation && head - oldestBase > MAX_STROKE_HISTORY_OPS
      ? historyHeaders(roomId, oldestBase, head)
      : prisma.operation.findMany({
        where: { roomId, seq: { gt: oldestBase, lte: head } }, select: { data: true },
      }),
    prisma.roomLayerSnapshot.findMany({
      where: { roomId, seq: { gte: oldestBase, lte: head } },
      orderBy: { seq: 'desc' },
      select: { layerId: true, seq: true, hash: true, verification: true },
    }),
  ])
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
  // Resolving older references never makes an expired gesture eligible.
  if (oldestBase > 0) {
    const usable = eligible.filter(snapshot => snapshot.verification !== 'disputed')
    const floor = usable.length ? Math.min(structuralSeq ?? Infinity, ...usable.map(s => s.seq)) : 0
    // The full interval above oldestBase is already present, including all gesture chunks.
    await historyTargetResolver(roomId, recentById, oldestBase, floor).resolveHistoryTargets()
  }
  let bases = selectStrokeUndoBases(eligible, [...recentById.values()], gesture, change, head, record.aliveIds, structuralSeq, oldestBase)
  if (bases === null && oldestBase > 0) {
    // Admission above is based on the whole gesture. Its replay base may
    // predate the window by any amount when checkpoints were delayed.
    const older = await prisma.roomLayerSnapshot.findMany({
      where: { roomId, seq: { lt: oldestBase }, verification: { not: 'disputed' } },
      select: { layerId: true, seq: true, hash: true, verification: true },
    })
    const candidates = [...eligible, ...older]
    const complete = new Map(recent.map(op => [op.id, op]))
    let after = oldestBase
    if (older.some(s => s.layerId === target.layerId)) {
      after = Math.min(...older.map(s => s.seq))
      for (const { data } of await replayHeaders(record, roomId, after, oldestBase)) complete.set(data.id, data)
      if (complete.size !== head - after) return 'server_error'
      const resolved = new Map(complete)
      await historyTargetResolver(roomId, resolved, after, after).resolveHistoryTargets()
      bases = selectStrokeUndoBases(candidates, [...resolved.values()], gesture, change, head, record.aliveIds, structuralSeq, after)
    }
    // A legacy room can have no surviving usable anchor. Only a complete
    // independent ink log can safely start from an empty layer here.
    if (bases === null && !candidates.some(s => s.verification === 'disputed')) {
      // Other layers can have their own history. Require isolation in both
      // directions, including merges, projections and multi-layer transforms.
      const independent = (op: Operation) => {
        if (operationReadLayerIds(op).includes(target.layerId)) return false
        if (op.type === 'layer_delete') return !op.layerIds.includes(target.layerId)
        if (op.type === 'layer_transform') return !paintedLayerIds(op).includes(target.layerId)
        if (!('layerId' in op) || op.layerId !== target.layerId) return true
        return op.type === 'layer_add' || (op.type === 'stroke' && !operationReadLayerIds(op).length)
      }
      if ([...complete.values()].every(independent)) {
        const prefix = await replayHeaders(record, roomId, 0, after)
        if (prefix.length !== after) return 'server_error'
        if (prefix.every(({ data }) => independent(data))) {
          bases = selectStrokeUndoBases(candidates, [...prefix.map(row => row.data), ...complete.values()],
            gesture, change, head, record.aliveIds, structuralSeq, 0)
        }
      }
    }
  }
  if (rooms.get(roomId) !== record || record.nextSeq !== head + 1
    || (record.layerStateSeq ?? undefined) !== structuralSeq
    || coverage.length !== record.coveredSeqByLayer.size
    || coverage.some(([layer, seq]) => record.coveredSeqByLayer.get(layer) !== seq)) return 'server_error'
  return bases ?? 'history_expired'
}
