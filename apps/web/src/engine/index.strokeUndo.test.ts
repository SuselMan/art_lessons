import { expect, it, vi } from 'vitest'
import { createTestEngine } from './testing/engineTestUtils'

it.each(['finish', 'cancel', 'different'] as const)('waits for the final stroke chunk before Undo (%s)', outcome => {
  const { engine } = createTestEngine()
  try {
    const queue = engine['_authorInput']
    const resume = vi.fn()
    expect(engine.deferStrokeUndo(resume)).toBe(false)
    engine['_strokeLayerId'] = 'layer'
    engine['_strokeId'] = 'gesture'
    queue.park()
    queue.enqueue(function* () {
      engine['_strokeId'] = null
      engine['_strokeLayerId'] = null
    })
    vi.spyOn(engine, 'historyTarget').mockReturnValue({
      pending: true,
      op: {
        type: 'stroke', id: 'last', userId: 'author', layerId: 'layer', timestamp: 1,
        strokeId: outcome === 'different' ? 'earlier' : 'gesture',
        tool: 'pencil', preset: 'HB', color: [0, 0, 0], dabs: [],
      },
    })
    expect(engine.deferStrokeUndo(resume)).toBe(true)
    expect(resume).not.toHaveBeenCalled()
    if (outcome === 'cancel') queue.cancel()
    else queue.resume()
    expect(resume).toHaveBeenCalledTimes(outcome === 'finish' ? 1 : 0)
  } finally { engine.destroy() }
})
