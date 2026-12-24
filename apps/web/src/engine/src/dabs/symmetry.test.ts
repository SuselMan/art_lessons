import { expect, it } from 'vitest'
import type { Dab } from '@grafetto/shared'
import { mirrorDabs } from './symmetry'

it('mirrors positions and tilt without duplicating an on-axis stamp or modifying originals', () => {
  const d = { x: 10, y: 30, tiltX: 2, tiltY: 3, angle: .5, t: 10 } as Dab
  expect(mirrorDabs([d], { vertical: true, position: 20 })[1]).toEqual({ ...d, x: 30, tiltX: -2, angle: Math.PI - .5 })
  expect(mirrorDabs([d], { vertical: false, position: 20 })[1]).toEqual({ ...d, y: 10, tiltY: -3, angle: -.5 })
  expect(mirrorDabs([d], { vertical: false, position: 30 })).toEqual([d])
  expect(mirrorDabs([d])).toEqual([d])
})
