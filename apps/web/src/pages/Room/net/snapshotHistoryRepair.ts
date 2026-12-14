import type { Operation } from '@grafetto/shared'
import type { PencilEngineAPI } from '../../../engine'
import { fetchStrokeHistorySnapshot, walkHistoryBackward } from './snapshotRestore'

/** Continue the ordinary backfill only for an actually blocked baked base.
 *  A page belongs to the captured engine; navigation cannot repair its successor. */
export async function continueSnapshotHistoryRepair(
  roomId: string,
  engine: Pick<PencilEngineAPI, 'pendingSnapshotHistoryRepairs' | 'absorbHistoricalOperations' | 'installStrokeHistoryBase'>,
  deps: {
    ordinary?: Promise<void>
    current: () => boolean
    onPage: (page: Operation[]) => void
    walk?: typeof walkHistoryBackward
  },
): Promise<boolean> {
  await deps.ordinary
  if (!deps.current()) return false
  for (;;) {
    const needed = engine.pendingSnapshotHistoryRepairs()
    const pending = needed.flatMap(repair => repair.stroke ? [repair.stroke] : [])
    if (!pending.length) break
    // Combine layers of one confirmation. Combining unrelated confirmations
    // could widen the download beyond either accepted window.
    const throughSeq = pending[0].throughSeq
    const bounded = pending.filter(repair => repair.throughSeq === throughSeq)
    const floor = Math.min(...bounded.map(repair => repair.seq))
    const seen = new Set<number>()
    await (deps.walk ?? walkHistoryBackward)(roomId, throughSeq, throughSeq - floor - 1, page => {
      if (!deps.current()) return
      for (const op of page) if (op.seq !== undefined) seen.add(op.seq)
      engine.absorbHistoricalOperations(page)
      deps.onPage(page)
    })
    if (!deps.current()) return false
    if (seen.size !== throughSeq - floor - 1) throw new Error('Incomplete stroke history window')
    for (const repair of bounded) {
      if (!engine.pendingSnapshotHistoryRepairs().some(item => item.stroke === repair)) continue
      const tiles = await fetchStrokeHistorySnapshot(roomId, repair)
      if (!deps.current()) return false
      engine.installStrokeHistoryBase(repair, tiles)
    }
  }
  const needed = engine.pendingSnapshotHistoryRepairs()
  if (!needed.length) return true
  let beforeSeq = Math.max(...needed.map(r => r.beforeSeq))
  for (;;) {
    let pages = 0
    await (deps.walk ?? walkHistoryBackward)(roomId, beforeSeq, beforeSeq, page => {
      if (!deps.current()) return
      pages++
      engine.absorbHistoricalOperations(page)
      deps.onPage(page)
    })
    if (!deps.current()) return false
    const remaining = engine.pendingSnapshotHistoryRepairs()
    if (!pages) throw new Error('Incomplete snapshot history repair')
    if (!remaining.length) return true
    const next = Math.max(...remaining.map(r => r.beforeSeq))
    // A higher prefix requested while this walk was busy belongs to this
    // SAME work. An unchanged/older missing range is a failure, not a retry.
    if (next <= beforeSeq) throw new Error('Incomplete snapshot history repair')
    beforeSeq = next
  }
}
