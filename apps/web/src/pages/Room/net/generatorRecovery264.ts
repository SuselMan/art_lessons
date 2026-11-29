import type { Operation } from '@grafetto/shared'

type Confirmation = { id: string; seq: number; layerId: string; coveredSeq: number }

/** Plan only: no staged entry is released until the caller has installed the
 * complete pending suffix. Server coverage is advisory; only the snapshot
 * actually installed in the engine can account for pixels. */
export function planGeneratorRecovery264(
  staged: readonly Operation[], confirmed: readonly Confirmation[], history: readonly Operation[],
  snapshotCovers: (layerId: string, seq: number) => boolean,
): { settled: string[]; replay: Operation[] } {
  const server = new Map(confirmed.map(item => [item.id, item]))
  if (server.size !== confirmed.length) throw Error('generator recovery: duplicate confirmation')
  const known = new Set(history.map(op => op.id))
  const settled: string[] = [], replay: Operation[] = []
  const coveredGestures = new Set<string>()
  for (const op of staged) {
    if (op.type !== 'stroke' || !op.generatorInput264 || !op.strokeId) throw Error('generator recovery: invalid staged operation')
    const entry = server.get(op.id)
    if (entry && entry.layerId === op.layerId && snapshotCovers(op.layerId, entry.seq)) coveredGestures.add(JSON.stringify([op.userId, op.layerId, op.strokeId]))
  }
  for (const op of staged) {
    if (op.type !== 'stroke' || !op.generatorInput264 || !op.strokeId) throw Error('generator recovery: invalid staged operation')
    const key = JSON.stringify([op.userId, op.layerId, op.strokeId])
    const entry = server.get(op.id)
    if (entry && (entry.layerId !== op.layerId || !Number.isSafeInteger(entry.seq) || entry.seq <= 0)) throw Error('generator recovery: invalid confirmation')
    if (entry && snapshotCovers(op.layerId, entry.seq)) { settled.push(op.id); continue }
    if (entry && !known.has(op.id)) throw Error('generator recovery: confirmed operation absent from loaded history')
    if (entry) { settled.push(op.id); continue }
    if (coveredGestures.has(key)) throw Error('generator recovery: pending suffix crosses snapshot')
    if (!known.has(op.id)) replay.push(op)
  }
  return { settled, replay }
}
