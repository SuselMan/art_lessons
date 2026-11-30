import { advanceGeneratorInput264, isGeneratorInputStrokeChunk264 } from '../../../../packages/shared/src/generatorInputOperations.wip.js'
import type { Operation, StrokeOperation } from '@grafetto/shared'

/** Derive unfinished gestures from the reloaded operation log.  An invalid
 * log is an error, never an excuse to manufacture an END and lose input. */
export function unfinishedGenerators264(log: readonly Operation[], userId: string): StrokeOperation[] {
  const groups = new Map<string, StrokeOperation[]>()
  for (const op of log) {
    if (op.type !== 'stroke' || op.userId !== userId || !op.generatorInput264) continue
    const key = JSON.stringify([op.layerId, op.strokeId])
    const group = groups.get(key) ?? []
    group.push(op)
    groups.set(key, group)
  }
  const result: StrokeOperation[] = []
  for (const group of groups.values()) {
    const last = group[group.length - 1]
    if (generatorOrder264(group.slice(0, -1), last) !== 'ok') throw Error('generator recovery: invalid durable gesture')
    if (!last.strokeEnd) result.push(last)
  }
  return result
}

/** Reconstruct from the room log, including after a cold load. The caller must
 * serialize admission with recording; this helper does not itself admit input. */
export function generatorOrder264(log: readonly Operation[], candidate: StrokeOperation): 'ok' | 'waiting' | 'invalid' {
  if (!isGeneratorInputStrokeChunk264(candidate) || !candidate.generatorInput264 || candidate.generatorInput264.sequence === undefined) return 'invalid'
  const previous = log.filter((op): op is StrokeOperation => op.type === 'stroke' && op.generatorInput264 !== undefined && op.userId === candidate.userId && op.layerId === candidate.layerId && op.strokeId === candidate.strokeId)
  let state: 'initial' | 'active' | 'ended' = 'initial'
  const identity = (op: StrokeOperation) => JSON.stringify([op.layerId, op.tool, op.preset, op.color, op.washId, op.brushRandom, op.brushSource, op.wet])
  try {
    for (let i = 0; i < previous.length; i++) {
      const batch = previous[i].generatorInput264!
      if (!isGeneratorInputStrokeChunk264(previous[i]) || batch.sequence !== i || identity(previous[i]) !== identity(candidate) || (i === 0) !== (batch.sampler !== undefined)) return 'invalid'
      state = advanceGeneratorInput264(state, batch)
    }
    const sequence = candidate.generatorInput264.sequence
    // An ended gesture cannot acquire more chunks, even if one or more
    // sequence numbers are missing from the proposed continuation.
    if (state === 'ended') return 'invalid'
    if (sequence > previous.length) return 'waiting'
    if (sequence !== previous.length) return 'invalid'
    if ((sequence === 0) !== (candidate.generatorInput264.sampler !== undefined)) return 'invalid'
    advanceGeneratorInput264(state, candidate.generatorInput264)
    return 'ok'
  } catch { return 'invalid' }
}
