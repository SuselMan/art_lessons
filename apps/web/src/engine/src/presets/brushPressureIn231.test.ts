import {expect,it} from 'vitest'
import {packDabs,unpackDabs,type Dab} from '@grafetto/shared'
import {digitalBrushFromPreset} from './digitalBrushPresets'
import {beginBrushBehavior,behaviorStampsForDab,brushSourceSpacingAxes} from './brushBehavior'
const dab:Dab={x:1,y:1,size:20,pressure:.25,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0}
it('retains the maximum pressure per gesture across replay chunks and resets on a new stroke',()=>{
 const b=structuredClone(digitalBrushFromPreset('hard-round'));b.version=231;b.behavior={version:2,modulations:{size:[{control:'pressureIn',minimum:0,jitter:0}]}}
 const points=[dab,{...dab,x:2,pressure:1,t:1},{...dab,x:3,pressure:.25,t:2}]
 const run=(n:number)=>{let state=beginBrushBehavior(dab);const result:number[]=[];for(let i=0;i<points.length;i+=n){state=structuredClone(state);for(const p of unpackDabs(packDabs(points.slice(i,i+n))))result.push(behaviorStampsForDab(b,p,state,[1,0,0])[0].size)}return result}
 expect(run(1)).toEqual(run(3));expect(run(3)[1]).toBeCloseTo(20);expect(run(3)[2]).toBeCloseTo(20);expect(run(3)[0]).toBeCloseTo(5)
 const fresh=behaviorStampsForDab(b,dab,beginBrushBehavior(dab),[1,0,0])[0];expect(fresh.size).toBeCloseTo(5)
 const old=structuredClone(b);old.version=27;let state=beginBrushBehavior(dab);let sizes=points.map(p=>behaviorStampsForDab(old,p,state,[1,0,0])[0].size);expect(sizes[2]).toBeCloseTo(5)
})

it('retains pressure history for author spacing geometry',()=>{
 const b=structuredClone(digitalBrushFromPreset('hard-round'));b.version=231;b.behavior={version:2,modulations:{size:[{control:'pressureIn',minimum:0,jitter:0}]}}
 const state=beginBrushBehavior(dab),profile={mode:'diameter' as const,coefficient:.2}
 const a=brushSourceSpacingAxes(b,dab,state,profile,1,0);brushSourceSpacingAxes(b,{...dab,pressure:1,x:2},state,profile,1,0);const c=brushSourceSpacingAxes(b,{...dab,x:3},state,profile,1,0)
 expect(a.x).toBeCloseTo(1);expect(c.x).toBeCloseTo(4)
})

it('replays pressure history with a bitmap alpha tip',()=>{
 const b=structuredClone(digitalBrushFromPreset('hard-round'));b.version=231;b.tip={kind:'bitmap',mask:'asset:'+'a'.repeat(64),hardness:1,aspect:1,angle:0,rotation:'fixed'};b.behavior={version:2,modulations:{opacity:[{control:'pressureIn',minimum:0,jitter:0}]}}
 const inputs=unpackDabs(packDabs([{...dab,pressure:.25},{...dab,x:2,pressure:1},{...dab,x:3,pressure:.25}]))
 const state=beginBrushBehavior(inputs[0]),samples=inputs.map(p=>behaviorStampsForDab(b,p,state,[1,0,0])[0].opacityScale)
 expect(samples[0]).toBeCloseTo(.25,4);expect(samples[1]).toBe(1);expect(samples[2]).toBe(1);expect(b.tip.mask).toBe('asset:'+'a'.repeat(64))
})

it('replays the maximum pressure as texture depth across chunk boundaries',()=>{
 const b=structuredClone(digitalBrushFromPreset('hard-round'));b.version=231;b.behavior={version:2,modulations:{grainDepth:[{control:'pressureIn',minimum:0,jitter:0}]}}
 const inputs=[{...dab,pressure:.25},{...dab,x:2,pressure:1},{...dab,x:3,pressure:.25}]
 const run=(chunk:number)=>{let state=beginBrushBehavior(dab);const result:number[]=[];for(let i=0;i<inputs.length;i+=chunk){state=structuredClone(state);for(const p of unpackDabs(packDabs(inputs.slice(i,i+chunk))))result.push(behaviorStampsForDab(b,p,state,[1,0,0])[0].grainDepth)}return result}
 expect(run(1)).toEqual(run(3));expect(run(3)[0]).toBeCloseTo(.25,4);expect(run(3).slice(1)).toEqual([1,1])
})

it('uses the maximum recorded pressure as a Rotation scaling input',()=>{
 const brush=structuredClone(digitalBrushFromPreset('hard-round'))
 brush.version=231
 brush.tip.angle=0
 brush.behavior={version:2,rotation:{follow:0,random:'none',composition:{
  strength:.5,additive:[],scaling:[{control:'pressureIn',minimum:0,jitter:0}],
 }}}
 const inputs=unpackDabs(packDabs([dab,{...dab,x:2,pressure:1,t:1},{...dab,x:3,t:2}]))
 let state=beginBrushBehavior(inputs[0])
 const angles=inputs.map(input=>{
  state=structuredClone(state)
  return behaviorStampsForDab(brush,input,state,[1,0,0])[0].angle
 })
 expect(angles[0]).toBeCloseTo(-.75*Math.PI,4)
 expect(angles[1]).toBeCloseTo(-1.5*Math.PI,4)
 expect(angles[2]).toBeCloseTo(angles[1],4)
})
