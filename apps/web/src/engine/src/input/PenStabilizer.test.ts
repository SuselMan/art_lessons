import { expect, it } from 'vitest'
import type { PointerData } from './PointerInput'
import { PenStabilizer } from './PenStabilizer'

it('smooths positions by elapsed time and keeps the final pressed sample', () => {
  const start = { x: 0, y: 0, timeStamp: 0 } as PointerData
  const filter = new PenStabilizer(start, 100)
  expect(filter.endpoint()).toBeUndefined()
  const end = { x: 20, y: -4, pressure: .72, tiltX: 45, timeStamp: 8 } as PointerData
  const moved = filter.move(end)
  expect(moved.x).toBeGreaterThan(0)
  expect(moved.x).toBeLessThan(new PenStabilizer(start, 10).move(end).x)
  expect(moved).toMatchObject({ pressure: .72, tiltX: 45, timeStamp: 8 })
  expect(filter.endpoint()).toEqual(end)
  const half = new PenStabilizer(start, 100)
  half.move({ ...end, timeStamp: 4 })
  expect(half.move(end).x).toBeCloseTo(moved.x)
})
