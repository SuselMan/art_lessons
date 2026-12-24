import { expect, it } from 'vitest'
import { fitShape } from './holdShape'

it('rejects taps and corners but projects a shallow wobble onto a line', () => {
  expect(fitShape([{x:1,y:1}])).toBeUndefined()
  expect(fitShape([{x:0,y:0},{x:0,y:50},{x:50,y:50},{x:50,y:0}])).toBeUndefined()
  expect(fitShape([{x:0,y:0},{x:10,y:2},{x:40,y:-2},{x:50,y:0}])?.map(p=>p.y)).toEqual([0,0,0,0])
})
it('closes a roughly elliptical loop', () => {
  const shape = fitShape(Array.from({ length: 60 }, (_,i) => ({x:60*Math.cos(i*Math.PI/30),y:40*Math.sin(i*Math.PI/30)})))
  expect(shape).toHaveLength(60)
  expect(shape?.[0]).toEqual(shape?.[59])
})
