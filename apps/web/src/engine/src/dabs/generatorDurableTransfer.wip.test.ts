import { expect, it } from 'vitest'
import type { StrokeOperation } from '../../../../../../packages/shared/src/stroke'
import { GeneratorAuthorCapture264 } from './generatorAuthorCapture.wip'
import { GeneratorDurableTransfer264 } from './generatorDurableTransfer.wip'

it('retains the batch and stable IDs after a partial multi-layer handoff', async () => {
  const capture = new GeneratorAuthorCapture264({ cameraAngle: 0, nibAngle: 0, initialDirection: 0, opacity: 1, initialSize: 1, nibAnchor: 'canvas', tiltResponse: 'linear' })
  capture.append({ kind: 'start', x: 0, y: 0, pressure: 1, tiltX: 0, tiltY: 0, baseSize: 1, speed: 0, time: 0 })
  expect(await capture.drainDurable(async () => { throw Error('partial batch transferred') })).toBe(false)
  capture.finishCancelled()
  const base = { id: 'base', type: 'stroke', userId: 'u', layerId: 'a', tool: 'digitalBrush', preset: 'p', color: [0, 0, 0], timestamp: 0, strokeId: 's' } as StrokeOperation
  let next = 0, fail = true
  const attempts: string[] = []
  const transfer = new GeneratorDurableTransfer264(capture, base, ['a', 'b'], () => `id${next++}`, async ops => {
    attempts.push(ops.map(op => `${op.layerId}:${op.id}`).join(','))
    if (fail) throw Error('disk')
  })
  await expect(transfer.drain()).rejects.toThrow('disk')
  expect(capture.snapshot()).toHaveLength(1)
  fail = false
  await transfer.drain()
  expect(attempts).toEqual(['a:id0,b:id1', 'a:id0,b:id1'])
  expect(capture.snapshot()).toEqual([])
})
