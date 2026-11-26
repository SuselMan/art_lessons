import { expect, it } from 'vitest'
import { myPaintTiltInput } from './MyPaintStrokePainter'
it('preserves old replay tilt while native Krita passes axis values to libmypaint',()=>{
 expect([-30,-.5,0,.5,30].map(x=>myPaintTiltInput(x,244))).toEqual([-1,-.5,0,.5,1])
 expect([-30,0,30].map(x=>myPaintTiltInput(x,55))).toEqual([-.5,0,.5])
})
