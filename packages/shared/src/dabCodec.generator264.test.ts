import {describe,it,expect} from 'vitest'
import {packDabs,unpackDabs,strokeDabs,hasValidRecordedPenOperation} from './dabCodec'
import type {Dab,StrokeOperation} from './stroke'
import {packStrokeEndSample,unpackStrokeEndSample} from './strokeEndSample'
const dab:Dab={x:1,y:2,pressure:1,tiltX:0,tiltY:0,size:1,aspectRatio:1,angle:0,opacity:1,t:0}
describe('WIP generator diameter wire capture',()=>{
 it('preserves zero independently from a positive resized diameter and old encoding',()=>{
  expect(packDabs([dab]).startsWith('1:')).toBe(true)
  const packed=packDabs([{...dab,generatorDiameter:0},{...dab,generatorDiameter:.01}])
  expect(packed.startsWith('8:')).toBe(true)
  expect(unpackDabs(packed).map(d=>d.generatorDiameter)).toEqual([0,.01])
  expect(unpackStrokeEndSample(packStrokeEndSample({...dab,baseSize:1,generatorDiameter:0})).generatorDiameter).toBe(0)
 })
 it('rejects invalid values in plain and packed input',()=>{
  for(const value of [-1,Infinity,NaN,100001]){
   expect(()=>packDabs([{...dab,generatorDiameter:value}])).toThrow('generator diameter')
   expect(()=>strokeDabs({dabs:[{...dab,generatorDiameter:value}]} as StrokeOperation)).toThrow('generator diameter')
  }
 })
 it('requires captured size at the operation boundary for 264',()=>{
  const base={type:'stroke',preset:'brush:test@264'}
  expect(hasValidRecordedPenOperation({...base,dabs:[dab]})).toBe(false)
  expect(hasValidRecordedPenOperation({...base,dabs:[{...dab,generatorDiameter:0}]})).toBe(true)
  expect(hasValidRecordedPenOperation({...base,dabsPacked:packDabs([{...dab,generatorDiameter:0}])})).toBe(true)
  expect(hasValidRecordedPenOperation({...base,dabs:[dab],strokeEndSample:{...dab,baseSize:1}})).toBe(false)
 })
})
