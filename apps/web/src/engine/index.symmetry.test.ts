import { expect, it, vi } from 'vitest'
import { createTestEngine, dab, makeStroke } from './testing/engineTestUtils'

for (const [tool, preset] of [
  ['marker', 'bullet:8'], ['brushPen', 'normal'], ['smudge', 'normal'], ['digitalBrush', 'brush:hard-round@1'], ['digitalBrush', 'brush:wet-wash@2'],
] as const) {
  it(`${tool} replays a mirrored gesture as two separate paths from one operation`, () => {
    const { engine } = createTestEngine({ userId: 'local' }, { width: 64, height: 64 })
    engine.setBaseLayers(['L'])
    engine.setActiveLayer('L')
    const paint = vi.spyOn(engine as any, '_paintDabs')
    const ribbon = vi.spyOn(engine as any, '_ribbonStrokeWork')
    const op = makeStroke('peer', 'L', [dab(5, 6), dab(14, 8), dab(32, 10)], {
      tool, preset, strokeId: 'gesture', strokeEnd: true, mirror: { vertical: true, position: 32 },
    })
    engine.appendOperation(op, 'remote')
    if (tool === 'marker' || tool === 'brushPen') {
      expect(ribbon.mock.calls.map(call => [call[1][0].x, call[7]?.x])).toEqual([
        [5, undefined], [59, undefined], [14, 5], [50, 59], [32, 14],
      ])
      expect(new Set(ribbon.mock.calls.map(call => call[6])).size).toBe(1)
    } else if (tool === 'digitalBrush') {
      expect(paint).toHaveBeenCalledTimes(1)
      expect(ribbon.mock.calls[0][6].stampMirror).toEqual(op.mirror)
    } else {
      expect(paint.mock.calls.map(call => call[1])).toEqual([
        [dab(5, 6), dab(14, 8), dab(32, 10)],
        [dab(59, 6, { angle: Math.PI, tiltX: -0 }), dab(50, 8, { angle: Math.PI, tiltX: -0 })],
      ])
      expect(paint.mock.calls.map(call => call[8])).toEqual(['gesture', 'gesture:mirror'])
    }
    expect(engine.getOperations()).toHaveLength(1)
  })
}
