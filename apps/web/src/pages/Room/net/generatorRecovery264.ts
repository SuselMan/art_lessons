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

import type { PencilEngineAPI } from '../../../engine'
import type { Outbox } from './outbox'
import type { RoomSocket } from './roomSocket'

/** Reconcile against the snapshot actually installed in this engine. Never
 * release the persisted source events if replay has not been installed. */
export async function recoverGenerator264(
  engine: PencilEngineAPI, outbox: Outbox, socket: RoomSocket | null,
  signal: AbortSignal, historyComplete: boolean, isCurrent: () => boolean,
): Promise<void> {
  await outbox.hydrate(true)
  if (signal.aborted || !isCurrent()) throw Error('generator recovery: room changed')
  const staged = outbox.stagedGeneratorOperations()
  if (!staged.length) return
  if (!historyComplete || !socket?.connected) throw Error('generator recovery: history or connection unavailable')
  const found: Confirmation[] = []
  for (let i = 0; i < staged.length; i += 256) {
    const ids = staged.slice(i, i + 256).map(op => op.id)
    const result = await new Promise<{ok: true; found: Confirmation[]} | {ok: false}>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('generator recovery: reconciliation timed out')), 10000)
      socket.emit('reconcile_generator264', ids, result => { clearTimeout(timer); resolve(result) })
    })
    if (signal.aborted || !isCurrent()) throw Error('generator recovery: room changed')
    if (!result.ok || result.found.some(item => !ids.includes(item.id))) throw Error('generator recovery: invalid reconciliation')
    found.push(...result.found)
  }
  const plan = planGeneratorRecovery264(staged, found, engine.getOperations(),
    (layerId, seq) => engine.isOperationCoveredByLoadedSnapshot(layerId, seq))
  // Installing an unconfirmed suffix needs an engine operation which can
  // report failed tile reads without retaining a partial log or paint. Until
  // then, leave every source event durable and keep the room in restore.
  if (plan.replay.length) throw Error('generator recovery: staged suffix requires safe replay')
  if (signal.aborted || !isCurrent()) throw Error('generator recovery: room changed')
  await outbox.releaseGeneratorBatch(staged.map(op => op.id))
}
