import {describe,expect,it} from 'vitest'
import {hatchingNativeImageSize} from './hatchingNativeGeometry'

describe('native Hatching transformed image allocation',()=>{
 it('matches Qt QTransform bounds for shifted, rotated and anisotropic images',()=>{
  // Expected rectangles were independently obtained from Qt5 QTransform.
  expect(hatchingNativeImageSize(8,4,1,1,0,.2,.7)).toEqual({width:9,height:5})
  expect(hatchingNativeImageSize(8,4,.75,.5,Math.PI/2,.25,.5)).toEqual({width:2,height:7})
  expect(hatchingNativeImageSize(7,3,1.2,.6,.4,.123,.456)).toEqual({width:9,height:6})
 })
 it('keeps the native one pixel fallback and rejects invalid inputs',()=>{
  expect(hatchingNativeImageSize(8,4,0,1,0,0,0)).toEqual({width:1,height:1})
  expect(()=>hatchingNativeImageSize(8,4,1,1,0,1,0)).toThrow(RangeError)
 })
})
