import { useCallback, type RefObject } from 'react'
import type { Operation } from '@grafetto/shared'
import type { PencilEngineAPI } from '../../../engine'
import type { Outbox } from './outbox'
import type { RoomSocket } from './roomSocket'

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

const failedRecoveryEngines = new WeakSet<PencilEngineAPI>()

/** Reconcile against the snapshot actually installed in this engine. Never
 * release the persisted source events if replay has not been installed. */
export async function recoverGenerator264(
  engine: PencilEngineAPI, outbox: Outbox, socket: RoomSocket | null,
  signal: AbortSignal, historyComplete: boolean, isCurrent: () => boolean,
  markInstalled: (ids: readonly string[]) => void,
): Promise<void> {
  if (failedRecoveryEngines.has(engine)) throw Error('generator recovery: engine must be rebuilt after failed replay')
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
  // IndexedDB order is by operation ID, not gesture order. Distinct gestures
  // on a layer must retain their creation order; sorting by random stroke ID
  // can change the image. Equal timestamps cannot establish that order.
  const gestureTimes = new Map<string, Map<number, string>>()
  const gestureTimestamp = new Map<string, number>()
  for (const op of plan.replay) {
    if (op.type !== 'stroke' || !op.strokeId || !Number.isSafeInteger(op.timestamp)) throw Error('generator recovery: invalid gesture timestamp')
    const gesture = JSON.stringify([op.userId, op.layerId, op.strokeId])
    const previous = gestureTimestamp.get(gesture)
    if (previous !== undefined && previous !== op.timestamp) throw Error('generator recovery: inconsistent gesture timestamp')
    gestureTimestamp.set(gesture, op.timestamp)
    let times = gestureTimes.get(op.layerId)
    if (!times) { times = new Map(); gestureTimes.set(op.layerId, times) }
    const other = times.get(op.timestamp)
    if (other !== undefined && other !== gesture) throw Error('generator recovery: ambiguous gesture order')
    times.set(op.timestamp, gesture)
  }
  // A failure may have touched pixels or the log; that engine must be rebuilt
  // before retrying. Durable entries remain staged until all are installed.
  const replay = [...plan.replay].sort((a, b) => {
    if (a.type !== 'stroke' || b.type !== 'stroke') throw Error('generator recovery: invalid replay')
    const ka = JSON.stringify([a.userId, a.layerId, a.strokeId])
    const kb = JSON.stringify([b.userId, b.layerId, b.strokeId])
    return a.timestamp - b.timestamp || ka.localeCompare(kb) || (a.generatorInput264!.sequence! - b.generatorInput264!.sequence!)
  })
  try {
    for (const op of replay) {
      if (signal.aborted || !isCurrent()) throw Error('generator recovery: room changed')
      if (op.type !== 'stroke') throw Error('generator recovery: invalid replay')
      engine.appendRecoveredGenerator264(op)
    }
  } catch (error) {
    failedRecoveryEngines.add(engine)
    throw error
  }
  if (signal.aborted || !isCurrent()) throw Error('generator recovery: room changed')
  const ids = staged.map(op => op.id)
  markInstalled(ids)
  await outbox.releaseGeneratorBatch(ids)
  // This must run after room admission: the outbox cannot send while recovery
  // holds the join gate. A stalled queue is not proof of delivery, so ask the
  // server for every exact ID before finalizing any recovered prefix.
  void (async () => {
    await outbox.whenIdle(30_000)
    if (signal.aborted || !isCurrent() || !socket.connected) return
    const confirmed = new Set<string>()
    for (let i = 0; i < ids.length; i += 256) {
      const page = ids.slice(i, i + 256)
      const result = await new Promise<{ok: true; found: Confirmation[]} | {ok: false}>(resolve => {
        const timer = setTimeout(() => resolve({ ok: false }), 10_000)
        socket.emit('reconcile_generator264', page, result => { clearTimeout(timer); resolve(result) })
      })
      if (!result.ok || signal.aborted || !isCurrent()) return
      for (const item of result.found) if (page.includes(item.id)) confirmed.add(item.id)
    }
    const gestures = new Map<string, typeof staged>()
    for (const op of staged) {
      if (op.type !== 'stroke' || !op.strokeId || !op.generatorInput264) return
      const key = JSON.stringify([op.userId, op.layerId, op.strokeId])
      gestures.set(key, [...(gestures.get(key) ?? []), op])
    }
    for (const ops of gestures.values()) {
      if (!ops.every(op => confirmed.has(op.id))) continue
      const last = [...ops].sort((a, b) => (a.type === 'stroke' ? a.generatorInput264!.sequence! : 0) - (b.type === 'stroke' ? b.generatorInput264!.sequence! : 0)).at(-1)
      if (!last || last.type !== 'stroke' || !last.strokeId || last.strokeEnd) continue
      socket.emit('finalize_generator264', { layerId: last.layerId, strokeId: last.strokeId, expectedLastId: last.id }, () => {})
    }
  })().catch(() => { /* persisted entries remain available on reconnect */ })
}

export function useGeneratorRecovery264(
  outboxRef: RefObject<Outbox>,
  socketRef: RefObject<RoomSocket | null>,
  appliedOpIdsRef: RefObject<Set<string>>,
) {
  return useCallback((engine: PencilEngineAPI, signal: AbortSignal, historyComplete: boolean) => {
    const outbox = outboxRef.current
    const socket = socketRef.current
    return recoverGenerator264(engine, outbox, socket, signal, historyComplete,
      () => outboxRef.current === outbox && socketRef.current === socket,
      ids => { for (const id of ids) appliedOpIdsRef.current.add(id) })
  }, [outboxRef, socketRef, appliedOpIdsRef])
}
