import { describe, expect, it } from 'vitest'
import type { StrokeOperation } from '@grafetto/shared'
import { generatorOrder264 } from './generatorOrder264.wip.js'

const point = { x: 0, y: 0, pressure: 1, tiltX: 0, tiltY: 0, baseSize: 1, speed: 0, time: 0 }
function chunk(sequence: number, kind: 'start' | 'move' | 'end'): StrokeOperation {
  return { id: `id${sequence}`, type: 'stroke', userId: 'u', timestamp: 0, layerId: 'l', tool: 'digitalBrush', preset: 'p', color: [0, 0, 0], strokeId: 's', ...(kind === 'end' ? { strokeEnd: true } : {}), generatorInput264: { version: 1, sequence, ...(sequence === 0 ? { sampler: { cameraAngle: 0, nibAngle: 0, initialDirection: 0, opacity: 1, initialSize: 1, nibAnchor: 'canvas', tiltResponse: 'smooth' } } : {}), operations: [{ ...point, kind }] } } as StrokeOperation
}
describe('experimental generator server order', () => {
  it('reconstructs accepted prefix and parks out-of-order chunks', () => {
    const start = chunk(0, 'start'), move = chunk(1, 'move'), end = chunk(2, 'end')
    expect(generatorOrder264([], start)).toBe('ok')
    expect(generatorOrder264([], move)).toBe('waiting')
    expect(generatorOrder264([start], move)).toBe('ok')
    expect(generatorOrder264([start, move], end)).toBe('ok')
    expect(generatorOrder264([start, move, end], chunk(3, 'move'))).toBe('invalid')
    expect(generatorOrder264([start, move, end], chunk(4, 'move'))).toBe('invalid')
    expect(generatorOrder264([start], chunk(0, 'start'))).toBe('invalid')
    expect(generatorOrder264([start], { ...move, preset: 'changed' })).toBe('invalid')
  })
})
