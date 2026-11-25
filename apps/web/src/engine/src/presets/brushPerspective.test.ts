import {expect,it} from 'vitest'
import {packDabs,unpackDabs,type Dab} from '@grafetto/shared'
import {digitalBrushFromPreset} from './digitalBrushPresets'
import {beginBrushBehavior,behaviorStampsForDab} from './brushBehavior'
const dab:Dab={x:1,y:1,size:20,pressure:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0}
it('applies the authored Perspective curve at native no-assistant input 1 to size and flow',()=>{
 const brush=structuredClone(digitalBrushFromPreset('hard-round'));brush.behavior={version:2,modulations:{size:[{control:'perspective',minimum:0,jitter:0,curve:[[0,0],[1,.4]]}],flow:[{control:'perspective',minimum:0,jitter:0,curve:[[0,0],[1,.6]]}]}}
 const sample=(point:Dab)=>behaviorStampsForDab(brush,point,beginBrushBehavior(point),[.8,.4,.2])[0]
 const a=sample(dab),b=sample(unpackDabs(packDabs([dab]))[0]);expect(a.size).toBeCloseTo(8);expect(a.flowScale).toBeCloseTo(.6);expect(b.size).toBeCloseTo(a.size);expect(b.flowScale).toBeCloseTo(a.flowScale)
})

it('applies the perspective response to sharpness without an assistant',()=>{
 const brush=structuredClone(digitalBrushFromPreset('hard-round'));brush.behavior={version:2,modulations:{sharpness:[{control:'perspective',minimum:0,jitter:0,curve:[[0,0],[1,.4]]}]}}
 const sample=(point:Dab)=>behaviorStampsForDab(brush,point,beginBrushBehavior(point),[.8,.4,.2])[0]
 expect(sample(dab).sharpnessScale).toBeCloseTo(.4)
 expect(sample(unpackDabs(packDabs([dab]))[0]).sharpnessScale).toBeCloseTo(.4)
})

it('retains the no-assistant perspective response in texture depth on replay',()=>{
 const brush=structuredClone(digitalBrushFromPreset('hard-round'));brush.behavior={version:2,modulations:{grainDepth:[{control:'perspective',minimum:0,jitter:0,curve:[[0,0],[1,.4]]}]}}
 const sample=(point:Dab)=>behaviorStampsForDab(brush,point,beginBrushBehavior(point),[.8,.4,.2])[0].grainDepth
 expect(sample(dab)).toBeCloseTo(.4);expect(sample(unpackDabs(packDabs([dab]))[0])).toBeCloseTo(.4)
})
