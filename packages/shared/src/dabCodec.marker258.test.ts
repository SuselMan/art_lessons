import { expect, it } from 'vitest'
import { hasValidRecordedPenOperation, packDabs, strokeDabs, unpackDabs } from './dabCodec.js'
import { canonicalStrokeStorage, packStrokeEndSample, unpackStrokeEndSample } from './strokeEndSample.js'
import type { Dab, StrokeOperation } from './stroke.js'

const dab:Dab={x:0,y:0,pressure:1,tiltX:0,tiltY:0,size:.01,aspectRatio:1,angle:0,opacity:1,t:0}
it('retains marker qreal geometry in packed and endpoint paths',()=>{
 const marked={...dab,markerSourceSize:.01,markerSourceScale:1}
 const packed=packDabs([marked]);expect(packed.startsWith('7:')).toBe(true)
 const result=unpackDabs(packed)[0];expect(result.markerSourceSize).toBe(.01);expect(result.markerSourceScale).toBe(1)
 const end=unpackStrokeEndSample(packStrokeEndSample({...marked,baseSize:.01}));expect(end.markerSourceSize).toBe(.01)
 expect(packDabs([dab]).startsWith('1:')).toBe(true)
})
it('requires both marker inputs in raw, packed and endpoint operations',()=>{
 const marker={...dab,markerSourceSize:.01,markerSourceScale:1}
 const op={type:'stroke',preset:'brush:own@258'}
 expect(hasValidRecordedPenOperation({...op,dabs:[marker]})).toBe(true)
 expect(hasValidRecordedPenOperation({...op,dabsPacked:packDabs([marker])})).toBe(true)
 expect(hasValidRecordedPenOperation({...op,dabs:[dab]})).toBe(false)
 expect(hasValidRecordedPenOperation({...op,dabsPacked:packDabs([dab])})).toBe(false)
 expect(hasValidRecordedPenOperation({...op,dabs:[],strokeEndSample:{...marker,baseSize:.01}})).toBe(true)
 expect(hasValidRecordedPenOperation({...op,dabs:[],strokeEndSample:{...dab,baseSize:.01}})).toBe(false)
 const packedEnd=packStrokeEndSample({...marker,baseSize:.01})
 expect(hasValidRecordedPenOperation({...op,dabs:[],strokeEndSamplePacked:packedEnd})).toBe(true)
 expect(hasValidRecordedPenOperation({...op,dabs:[],strokeEndSamplePacked:packStrokeEndSample({...dab,baseSize:.01})})).toBe(false)
 expect(hasValidRecordedPenOperation({...op,preset:'brush:own@28',dabs:[dab]})).toBe(true)
})
it('canonicalizes a plain author packet without narrowing F64 source geometry',()=>{
 const marked={...dab,markerSourceSize:.01,markerSourceScale:1}
 const stored=canonicalStrokeStorage({type:'stroke',preset:'brush:own@258',dabs:[marked]} as never) as StrokeOperation
 expect(stored.dabs).toBeUndefined()
 expect(strokeDabs(stored)[0].markerSourceSize).toBe(.01)
})
it('rejects a truncated or incomplete marker v7 record',()=>{
 const packed=packDabs([{...dab,markerSourceSize:.01,markerSourceScale:1}])
 const raw=Uint8Array.from(atob(packed.slice(2)),c=>c.charCodeAt(0))
 const encode=(bytes:Uint8Array)=>'7:'+btoa(String.fromCharCode(...bytes))
 expect(()=>unpackDabs(encode(raw.subarray(0,raw.length-1)))).toThrow(/multiple/)
 new DataView(raw.buffer).setFloat64(raw.length-8,Infinity,true)
 expect(()=>unpackDabs(encode(raw))).toThrow(/marker source geometry/)
})
it('rejects missing and invalid marker geometry',()=>{
 for(const marker of [{markerSourceSize:.01},{markerSourceScale:1},{markerSourceSize:.01,markerSourceScale:Infinity}]){
  expect(()=>packDabs([{...dab,...marker}])).toThrow(/marker source/)
  expect(()=>strokeDabs({dabs:[{...dab,...marker}]} as StrokeOperation)).toThrow(/marker source/)
 }
})
