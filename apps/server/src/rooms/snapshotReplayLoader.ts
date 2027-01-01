import { SnapshotHistoryBusy } from './snapshotHistoryBusy.js'
import { IMPLICIT_LAYER_IDS, type Operation } from '@grafetto/shared'

import { snapshotDemand } from './snapshotDemand.js'
import { prisma } from '../db/prisma.js'
import { flushRoomWrites, rooms } from './roomRegistry.js'
import { layerStateIdsOf } from './snapshotCoverage.js'
import { planSnapshotReplay, type SnapshotReplayPlan, type SnapshotCandidate } from './snapshotReplayPlan.js'

const HISTORY_TYPES = ['operation_undo', 'operation_redo', 'operation_revoke']
const STRUCTURE_TYPES = ['layer_add', 'folder_add', 'layer_delete', 'layer_merge', 'layer_duplicate', 'layer_transform', 'layer_move', 'layer_style', 'layer_opacity', 'layer_visibility', 'layer_background_color', 'layer_rename', 'layer_owner_lock', 'layer_lock']

export interface PreparedSnapshotReplay extends SnapshotReplayPlan {
  index: { seq: number; layerState: unknown; layers: SnapshotCandidate[]; refreshLayerIds?: string[]; storedCoverage?: Array<{ layerId: string; seq: number }>; replayStructure?: true; historyLayers?: string[] } | null
  operations: Operation[]
  historicalIds: Set<string>
  watermark: number
}

/** Resolve only references that can invalidate a candidate. A bounded log
 * may still name older strokes, including earlier chunks of a gesture. */
export function historyTargetResolver(
  roomId: string, byId: Map<string, Operation>, watermark: number, floor: number,
) {
  const queried = new Set<string>()
  const queriedGestures = new Set<string>()
  // Only history controls that can change a candidate need covered strokes.
  // Normal joins keep their fast path without loading the room's history.
  const resolveHistoryTargets = async (): Promise<void> => {
    while (true) {
      const changes = [...byId.values()].filter(op => HISTORY_TYPES.includes(op.type)
        && ((op.seq ?? 0) > floor))
      const missing = changes.flatMap(op => 'targetOpId' in op && !byId.has(op.targetOpId)
        && !queried.has(op.targetOpId) ? [op.targetOpId] : [])
      if (missing.length) {
        for (const id of missing) queried.add(id)
        const targets = await prisma.operation.findMany({ where: { roomId, id: { in: missing } }, select: { data: true } })
        for (const { data } of targets) { const op = data as Operation; byId.set(op.id, op) }
        continue
      }
      const gestures: { userId: string; strokeId: string }[] = []
      for (const change of changes) {
        if (change.type === 'operation_revoke' || !('targetOpId' in change)) continue
        let target = byId.get(change.targetOpId)
        const seen = new Set<string>()
        while (target && HISTORY_TYPES.includes(target.type) && 'targetOpId' in target && !seen.has(target.id)) {
          seen.add(target.id)
          target = byId.get(target.targetOpId)
        }
        if (target?.type !== 'stroke' || !target.strokeId) continue
        const key = JSON.stringify([target.userId, target.strokeId])
        if (queriedGestures.has(key)) continue
        queriedGestures.add(key)
        gestures.push({ userId: target.userId, strokeId: target.strokeId })
      }
      if (!gestures.length) break
      // One indexed lookup per gesture: a large OR over JSON fields makes
      // Postgres repeatedly decompress every stroke and can time out joins.
      // OFFSET 0 preserves the lateral lookup instead of flattening it into
      // a scan over all strokes for every gesture.
      const siblings = await prisma.$queryRaw<{ data: unknown }[]>`
        SELECT sibling.data
        FROM jsonb_to_recordset(${JSON.stringify(gestures)}::jsonb) AS gesture("userId" text, "strokeId" text)
        CROSS JOIN LATERAL (
          SELECT data FROM "Operation"
          WHERE "roomId" = ${roomId} AND type = 'stroke' AND seq <= ${watermark}
            AND "userId" = gesture."userId"
            AND data #> '{strokeId}' = to_jsonb(gesture."strokeId")
          OFFSET 0
        ) AS sibling
      `
      for (const { data } of siblings) { const op = data as Operation; byId.set(op.id, op) }
    }
  }
  return { queried, resolveHistoryTargets }
}

/** One computed selection serves both Socket.io tail and HTTP index. It does
 * not mutate stored coverage. Async queries finish before the socket joins
 * the content channel; the caller still joins+emits with no intervening await. */
export async function prepareSnapshotReplay(roomId: string): Promise<PreparedSnapshotReplay> {
  for (let attempt = 0; attempt < 3; attempt++) {
    await flushRoomWrites(roomId)
    const record = rooms.get(roomId)
    let watermark = (record?.nextSeq ?? 1) - 1
    const [stored, rows] = await Promise.all([
      prisma.roomLayerState.findUnique({ where: { roomId }, select: { seq: true, state: true } }),
      prisma.roomLayerSnapshot.findMany({ where: { roomId }, orderBy: { seq: 'desc' }, select: { layerId: true, seq: true, hash: true, verification: true } }),
    ])
    // The resident tail is copied below, after the metadata reads. A burst
    // of ink/history may have advanced the head meanwhile. Include it only
    // when the entire suffix is still resident and no structure changed.
    // The final head check still guards every asynchronous dependency read.
    if (rooms.get(roomId) !== record) continue
    if (record && record.nextSeq - 1 !== watermark) {
      const count = record.nextSeq - 1 - watermark
      if (count <= 0 || count > record.operations.length) continue
      const suffix = record.operations.slice(-count)
      if (!suffix.every((op, i) => op.seq === watermark + i + 1 &&
        (op.type === 'stroke' || op.type === 'operation_undo' || op.type === 'operation_redo'))) continue
      watermark += count
    }
    // Physical rows are a different authority from safe replay selection.
    // First nonboundary upload admission uses physical coverage even when
    // history/source dependencies force restoring an earlier/no bitmap.
    const latestStored = new Map<string, number>()
    for (const row of rows) latestStored.set(row.layerId, Math.max(latestStored.get(row.layerId) ?? 0, row.seq))
    const storedCoverage = [...latestStored].map(([layerId, seq]) => ({ layerId, seq }))
      .sort((a, b) => a.layerId.localeCompare(b.layerId))
    const live = stored ? layerStateIdsOf(stored.state) : null
    const candidates = rows.filter(row => row.verification !== 'disputed' && (live === null || live.has(row.layerId)))
      .map(({ layerId, seq, hash }) => ({ layerId, seq, hash }))
    const firstCandidateSeq = candidates.reduce((seq, candidate) => Math.min(seq, candidate.seq), Infinity)
    const byId = new Map((record?.operations ?? []).map(op => [op.id, op]))
    if (!stored) {
      if (record && ((rooms.get(roomId)?.nextSeq ?? 1) - 1 !== watermark)) continue
      return { snapshots: [], coverage: new Map(), historyLayers: new Set(), unresolvedTargets: new Set(), index: null, operations: [...byId.values()], historicalIds: new Set(), watermark }
    }
    const { queried, resolveHistoryTargets } = historyTargetResolver(roomId, byId, watermark,
      candidates.length ? Math.min(stored.seq, firstCandidateSeq) : 0)
    await resolveHistoryTargets()
    let plan = planSnapshotReplay(candidates, [...byId.values()], record?.aliveIds, stored.seq)
    const loadedLayers = new Map<string, number>()
    let loadedControlsAfter = Infinity
    const historicalIds = new Set<string>()
    let loadedStructure = false
    while (true) {
      // A layer-prefix read also returns room history mutations. Their targets
      // can belong to a different covered layer and were not visible in the
      // resident-tail pass above. Resolve to a fixed point before publishing.
      const missing=[...plan.unresolvedTargets].filter(id=>!queried.has(id)&&!byId.has(id))
      if(missing.length){
        for(const id of missing)queried.add(id)
        const targets=await prisma.operation.findMany({where:{roomId,id:{in:missing}},select:{data:true}})
        for(const {data} of targets){const op=data as Operation;byId.set(op.id,op);if((op.seq??0)<=stored.seq)historicalIds.add(op.id)}
        await resolveHistoryTargets()
        plan=planSnapshotReplay(candidates,[...byId.values()],record?.aliveIds,stored.seq)
        continue
      }
      if (plan.replayStructure && !loadedStructure) {
        loadedStructure = true
        const prefix = await prisma.operation.findMany({
          where: { roomId, type: { in: [...HISTORY_TYPES, ...STRUCTURE_TYPES] }, seq: { lte: watermark } },
          orderBy: { seq: 'asc' }, select: { data: true },
        })
        for (const { data } of prefix) { const op = data as Operation; byId.set(op.id, op) }
        await resolveHistoryTargets()
        // Legacy snapshot-only roots have no recoverable original structural
        // base. Never guess that base from currently alive layers.
        const created = new Set(IMPLICIT_LAYER_IDS)
        for (const op of [...byId.values()].filter(op => (op.seq ?? 0) <= stored.seq)) if (op.type === 'layer_add' || op.type === 'layer_merge' || op.type === 'layer_duplicate') created.add(op.layerId)
        else if (op.type === 'folder_add') created.add(op.layerId)
        if ([...(live ?? []), ...plan.historyLayers].some(id => !created.has(id))) {
          throw new Error('Snapshot structural base cannot be reconstructed')
        }
        for (const op of byId.values()) if ((op.seq ?? 0) <= stored.seq) historicalIds.add(op.id)
        plan = planSnapshotReplay(candidates, [...byId.values()], record?.aliveIds, stored.seq)
      }

      const needed = new Set(plan.historyLayers)
      for (const [id, seq] of latestStored) if ((!live || live.has(id)) && plan.coverage.get(id) !== seq) needed.add(id)
      const next = [...needed].flatMap(layerId => {
        const after = plan.coverage.get(layerId) ?? 0
        return after < (loadedLayers.get(layerId) ?? Infinity) ? [{ layerId, after }] : []
      })
      if (!next.length) break
      const controlsAfter = Math.min(...next.map(layer => layer.after))
      // A selected bitmap is the lower bound for its pixel history. If a
      // newly discovered dependency changes that selection, widen the read.
      const byFloor = new Map<number, string[]>()
      for (const { layerId, after } of next) {
        const ids = byFloor.get(after) ?? []
        ids.push(layerId)
        byFloor.set(after, ids)
        loadedLayers.set(layerId, after)
      }
      const reads = [...byFloor].map(([after, ids]) => ({
        layerId: { in: ids }, ...(after > 0 ? { seq: { gt: after } } : {}),
      }))
      const controls = controlsAfter < loadedControlsAfter
        ? [{ type: { in: [...HISTORY_TYPES, ...STRUCTURE_TYPES, 'paper_dry'] },
            ...(controlsAfter > 0 ? { seq: { gt: controlsAfter } } : {}) }]
        : []
      loadedControlsAfter = Math.min(controlsAfter, loadedControlsAfter)
      const history = await prisma.operation.findMany({
        where: { roomId, OR: [...reads, ...controls] },
        orderBy: { seq: 'asc' }, select: { data: true },
      })
      for (const { data } of history) {
        const op = data as Operation
        byId.set(op.id, op)
        if ((op.seq ?? 0) <= (stored?.seq ?? 0)) historicalIds.add(op.id)
      }
      await resolveHistoryTargets()
      plan = planSnapshotReplay(candidates, [...byId.values()], record?.aliveIds, stored.seq)
    }
    if (plan.unresolvedTargets.size) throw new Error('Unresolved snapshot history dependency')
    if (record && ((rooms.get(roomId)?.nextSeq ?? 1) - 1 !== watermark)) continue
    return { ...plan, index: stored ? { seq: stored.seq, layerState: stored.state, layers: plan.snapshots, storedCoverage, refreshLayerIds: [...snapshotDemand(watermark, latestStored, plan, rows)], ...(plan.replayStructure ? { replayStructure: true as const, historyLayers: [...plan.historyLayers] } : {}) } : null,
      operations: [...byId.values()].sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)), historicalIds, watermark }
  }
  throw new SnapshotHistoryBusy()
}
