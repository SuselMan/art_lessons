import { expect, it } from 'vitest'
import type { Dab } from '@grafetto/shared'
import { mirrorDabs, pageMirror, reflectDab } from './symmetry'

it('mirrors positions and tilt without duplicating an on-axis stamp or modifying originals', () => {
  const d = { x: 10, y: 30, tiltX: 2, tiltY: 3, angle: .5, t: 10 } as Dab
  expect(mirrorDabs([d], { vertical: true, position: 20 })[1]).toEqual({ ...d, x: 30, tiltX: -2, angle: Math.PI - .5 })
  expect(mirrorDabs([d], { vertical: false, position: 20 })[1]).toEqual({ ...d, y: 10, tiltY: -3, angle: -.5 })
  expect(mirrorDabs([d], { vertical: false, position: 30 })).toEqual([d])
  expect(mirrorDabs([d])).toEqual([d])
})

it('resolves an offset axis in document pixels, independent of the viewport', () => {
  expect(pageMirror({ axis: 'horizontal', percent: 25 }, 800, 600)).toEqual({ vertical: false, position: 150 })
  expect(pageMirror({ axis: 'vertical', percent: 75 }, 800, 600)).toEqual({ vertical: true, position: 600 })
  expect(pageMirror({ axis: 'off', percent: 50 }, 800, 600)).toBeUndefined()
})

it('preserves timing and pressure, and reverses the source direction twice losslessly', () => {
  const d = { x: 10, y: 30, tiltX: 2, tiltY: 3, angle: .5, sourceAngle: .25, pressure: .3, t: 10 } as Dab
  const axis = { vertical: false, position: 50 }
  const other = reflectDab(d, axis)
  expect(other).toEqual({ ...d, y: 70, tiltY: -3, angle: -.5, sourceAngle: -.25 })
  expect(reflectDab(other, axis)).toEqual(d)
})
