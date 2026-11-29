import {describe,expect,it} from 'vitest'
import {hatchingNativeBackgroundRect,hatchingNativeImageSize,hatchingPredefinedScale} from './hatchingNativeGeometry'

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
 it('rescales predefined images when user size changes',()=>{
  const size=(sourceSize:number)=>hatchingNativeBackgroundRect(12,7,hatchingPredefinedScale(12,7,sourceSize,1),1,0,30,30)
  expect(size(12)).toEqual({x:24,y:26,width:11,height:7})
  expect(size(24)).toEqual({x:18,y:23,width:23,height:13})
 })
 it('excludes the native last row and column, including negative placement',()=>{
  expect(hatchingNativeBackgroundRect(8,4,1,1,0,10,10)).toEqual({x:6,y:8,width:7,height:3})
  expect(hatchingNativeBackgroundRect(8,4,1,1,0,-.2,-.3)).toEqual({x:-5,y:-3,width:8,height:4})
  expect(hatchingNativeBackgroundRect(1,1,0,1,0,0,0)).toEqual({x:-1,y:-1,width:0,height:0})
 })
})
