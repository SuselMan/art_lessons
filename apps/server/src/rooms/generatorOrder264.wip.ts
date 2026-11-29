import { advanceGeneratorInput264, isGeneratorInputStrokeChunk264 } from '../../../../packages/shared/src/generatorInputOperations.wip.js'
import type { Operation, StrokeOperation } from '@grafetto/shared'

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
