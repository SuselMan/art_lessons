import {dependentReadOperations,operationReadLayerIds,type Operation} from '@grafetto/shared'

/** Stored pixels are immutable, but their usability changes when later history
 * mutations alter an operation baked into them. This is a per-join selection;
 * it never changes the stored coverage or discards a blob. */
export interface SnapshotCandidate {
  layerId: string
  seq: number
  hash: string
}

export interface SnapshotReplayPlan {
  snapshots: SnapshotCandidate[]
  coverage: Map<string, number>
  historyLayers: Set<string>
  unresolvedTargets: Set<string>
  /** The uploaded structural tree predates a changed historical structure. */
  replayStructure?: true
}

const isHistoryChange = (op: Operation): op is Extract<Operation, {
  type: 'operation_undo' | 'operation_redo' | 'operation_revoke'
}> => op.type === 'operation_undo' || op.type === 'operation_redo' || op.type === 'operation_revoke'

function pixelLayers(op: Operation): string[] {
  if (op.type === 'layer_transform') return op.transforms.map(t => t.layerId)
  if (op.type === 'layer_delete') return op.layerIds
  if ('layerId' in op && typeof op.layerId === 'string') return [op.layerId]
  return []
}

/** `operations` includes mutation targets, even when the resident window no
 * longer holds them. The async loader resolves those ids before calling this
 * pure rule; an unresolved target fails closed rather than guessing a layer. */
export function planSnapshotReplay(
  candidates: readonly SnapshotCandidate[], operations: readonly Operation[],
  liveLayers?: ReadonlySet<string>, structuralSeq?: number,
): SnapshotReplayPlan {
  const byId = new Map(operations.map(op => [op.id, op]))
  const firstCandidateSeq = candidates.reduce((seq, candidate) => Math.min(seq, candidate.seq), Infinity)
  // Index once. Each undo only needs its gesture and the operations that
  // can propagate a change by reading earlier layer pixels.
  const strokeGestures = new Map<string, Map<string, Operation[]>>()
  const readOperations = operations.filter(op => operationReadLayerIds(op).length > 0)
  for (const op of operations) {
    if (op.type !== 'stroke' || !op.strokeId) continue
    let gestures = strokeGestures.get(op.userId)
    if (!gestures) {
      gestures = new Map()
      strokeGestures.set(op.userId, gestures)
    }
    const chunks = gestures.get(op.strokeId)
    if (chunks) chunks.push(op)
    else gestures.set(op.strokeId, [op])
  }
  const cutoff = new Map<string, number>()
  const candidatesByLayer = new Map<string, SnapshotCandidate[]>()
  for (const candidate of candidates) {
    const layer = candidatesByLayer.get(candidate.layerId)
    if (layer) layer.push(candidate)
    else candidatesByLayer.set(candidate.layerId, [candidate])
  }
  const invalidCandidates = new Set<SnapshotCandidate>()
  const invalidLayers = new Set<string>()
  const invalidateBetween = (layerId: string, from: number, until: number) => {
    // At or after the mutation, the bitmap already includes its effect.
    for (const candidate of candidatesByLayer.get(layerId) ?? []) {
      if (from <= candidate.seq && candidate.seq < until) {
        invalidCandidates.add(candidate)
        invalidLayers.add(layerId)
      }
    }
  }
  const historyLayers = new Set<string>()
  const unresolvedTargets = new Set<string>()
  let replayStructure = false
  const before = (layerId: string, seq: number): boolean => {
    const old = cutoff.get(layerId)
    if (old !== undefined && old <= seq) return false
    cutoff.set(layerId, seq)
    return true
  }
  const resolve = (id: string, seen: Set<string>): Operation | undefined => {
    if (seen.has(id)) { unresolvedTargets.add(id); return }
    seen.add(id)
    const target = byId.get(id)
    if (!target) { unresolvedTargets.add(id); return }
    return isHistoryChange(target) ? resolve(target.targetOpId, seen) : target
  }
  for (const change of operations) {
    if (!isHistoryChange(change)) continue
    if (candidates.length && (change.seq ?? 0) <= firstCandidateSeq
      && (structuralSeq === undefined || (change.seq ?? 0) <= structuralSeq)) continue
    const target = resolve(change.targetOpId, new Set())
    if (!target) continue
    if (structuralSeq !== undefined && (target.seq ?? 0) <= structuralSeq
      && structuralSeq < (change.seq ?? 0)
      && (target.type.startsWith('layer_') || target.type === 'folder_add')
      && target.type !== 'layer_clear' && target.type !== 'layer_transform') {
      replayStructure = true
      // A deleted source may have no current snapshot candidate at all.
      // Restoring its structure still requires its original pixels.
      for (const id of pixelLayers(target)) before(id, target.seq ?? 0)
    }
    // Undo/redo apply to the author's whole gesture, including chunks baked
    // before the named tail chunk. Revoke intentionally names only one op.
    const targets = change.type !== 'operation_revoke' && target.type === 'stroke' && target.strokeId
      ? (strokeGestures.get(target.userId)?.get(target.strokeId) ?? [])
        .filter(op => (op.seq ?? 0) < (change.seq ?? Infinity))
      : [target]
    for (const read of dependentReadOperations(readOperations, targets)) {
      for (const layerId of pixelLayers(read)) invalidateBetween(layerId, read.seq ?? 0, change.seq ?? 0)
    }
    for (const materialTarget of targets) {
      for (const layerId of pixelLayers(materialTarget)) {
        invalidateBetween(layerId, materialTarget.seq ?? 0, change.seq ?? 0)
      }
    }
  }
  const select = (): SnapshotCandidate[] => {
    const selected = new Map<string, SnapshotCandidate>()
    for (const s of candidates) {
      if (historyLayers.has(s.layerId) || invalidCandidates.has(s)) continue
      if (s.seq >= (cutoff.get(s.layerId) ?? Infinity)) continue
      if (!selected.has(s.layerId) || selected.get(s.layerId)!.seq < s.seq) selected.set(s.layerId, s)
    }
    return [...selected.values()]
  }
  // Replaying a merge/copy requires its sources at the operation's historical
  // instant. Current source snapshots cannot stand in for that earlier state.
  // Load only those source histories, recursively, rather than all room layers.
  let changed = true
  while (changed) {
    changed = false
    const coverage = new Map(select().map(s => [s.layerId, s.seq]))
    for (const op of operations) {
      if (op.type !== 'layer_merge' && op.type !== 'layer_duplicate' && !(op.type==='stroke' && op.brushSource?.projection)) continue
      if (liveLayers && !liveLayers.has(op.layerId) && !historyLayers.has(op.layerId)) continue
      if ((op.seq ?? 0) <= (coverage.get(op.layerId) ?? 0)) continue
      const sources = operationReadLayerIds(op)
      for (const id of sources) if (!historyLayers.has(id)) {
        historyLayers.add(id)
        changed = true
      }
    }
  }
  const snapshots = select()
  const coverage = new Map(snapshots.map(s => [s.layerId, s.seq]))
  for (const layerId of [...cutoff.keys(), ...invalidLayers]) {
    if (!coverage.has(layerId)) historyLayers.add(layerId)
  }
  return { snapshots, coverage, historyLayers, unresolvedTargets, ...(replayStructure ? { replayStructure: true as const } : {}) }
}
