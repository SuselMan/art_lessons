import {describe,it,expect} from 'vitest'
import {packDabs,unpackDabs,strokeDabs,strokeMayHaveGeneratorDiameter} from './dabCodec'
import type {Dab,StrokeOperation} from './stroke'
import {packStrokeEndSample,unpackStrokeEndSample} from './strokeEndSample'
import {isBrushLibrary,brushRequiresSourceInputs,hasBrushSourceInputs,type BrushDescriptor} from './brushes'
const dab:Dab={x:1,y:2,pressure:1,tiltX:0,tiltY:0,size:1,aspectRatio:1,angle:0,opacity:1,t:0}
describe('WIP generator diameter wire capture',()=>{
 it('preserves zero independently from a positive resized diameter and old encoding',()=>{
  expect(packDabs([dab]).startsWith('1:')).toBe(true)
  const precise=packDabs([{...dab,generatorDiameter:0,generatorSourceScale:.01}])
  expect(precise.startsWith('9:')).toBe(true)
  expect(unpackDabs(precise)[0].generatorSourceScale).toBe(.01)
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
 it('keeps the unfinished independent option closed to public library admission',()=>{
  const d={id:'imported-aaaaaaaaaaaaaaaaaaaaaaaa',version:264,model:'stamp',category:'paint',flow:1,flowPer:'stamp',paperInteraction:0,opacity:1,pressureSmoothingPx:0,spacing:.1,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],tip:{kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed'},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
  expect(isBrushLibrary({schemaVersion:1,assets:[],skipped:[],brushes:[{name:'zero',source:'test',warnings:[],descriptor:{...d,version:27,tip:{...d.tip,generatorSize:{version:1,authoredDiameter:0}}}}]})).toBe(false)
  const wip={...d,version:27,tip:{...d.tip,generatorSize:{version:1,authoredDiameter:0}}} as unknown as BrushDescriptor
  expect(brushRequiresSourceInputs(wip)).toBe(true)
  expect(hasBrushSourceInputs(wip,[dab])).toBe(false)
  expect(hasBrushSourceInputs(wip,[{...dab,generatorDiameter:0}])).toBe(false)
  expect(hasBrushSourceInputs(wip,[{...dab,generatorDiameter:0,sourceScale:1,generatorSourceScale:1}])).toBe(true)
  expect(hasBrushSourceInputs(wip,[],{...dab,generatorDiameter:0})).toBe(false)
  const old={...wip,tip:{...wip.tip,generatorSize:undefined}}
  expect(hasBrushSourceInputs(old,[dab])).toBe(true)
  expect(hasBrushSourceInputs(old,[{...dab,generatorDiameter:0}])).toBe(false)
  expect(hasBrushSourceInputs(old,[],{...dab,generatorDiameter:0})).toBe(false)
  for(const packet of [{dabs:[{...dab,generatorDiameter:0}]},{dabsPacked:packDabs([{...dab,generatorDiameter:0}])},{strokeEndSample:{...dab,baseSize:0,generatorDiameter:0}},{strokeEndSamplePacked:packStrokeEndSample({...dab,baseSize:0,generatorDiameter:0})}])expect(strokeMayHaveGeneratorDiameter(packet as StrokeOperation)).toBe(true)
  expect(strokeMayHaveGeneratorDiameter({dabsPacked:packDabs([dab])} as StrokeOperation)).toBe(false)
 })
})
