import {expect,it} from 'vitest'
import {digitalBrushFromPreset} from './digitalBrushPresets'
import {beginBrushBehavior,behaviorStampsForDab} from './brushBehavior'
import {packDabs,unpackDabs,type Dab} from '@grafetto/shared'
const dab:Dab={x:10,y:10,size:20,pressure:0,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0}
it('applies single pressure Darken to actual Pixel stamp colors with stored strength',()=>{
 const brush=structuredClone(digitalBrushFromPreset('hard-round'));brush.version=230;brush.behavior={version:2,dynamics:{brightness:{control:'pressure',minimum:0,jitter:0,strength:-.5}}}
 const draw=(pressure:number)=>behaviorStampsForDab(brush,{...dab,pressure},beginBrushBehavior(dab),[.8,.4,.2])[0].color
 for(const [v,expected] of draw(0).map((v,i)=>[v,[.8,.4,.2][i]]))expect(v).toBeCloseTo(expected);for(const [v,expected] of draw(1).map((v,i)=>[v,[.4,.2,.1][i]]))expect(v).toBeCloseTo(expected)
 const before=JSON.stringify(brush);brush.version=27;expect(draw(1)[0]).toBeCloseTo(.4);brush.version=230;expect(JSON.stringify(brush)).toBe(before)
})

it('replays recorded pressures with identical Darken colors across chunks',()=>{
 const brush=structuredClone(digitalBrushFromPreset('hard-round'));brush.version=230;brush.behavior={version:2,dynamics:{brightness:{control:'pressure',minimum:0,jitter:0,strength:-1}}}
 const points=[dab,{...dab,x:12,pressure:.5,t:1},{...dab,x:14,pressure:1,t:2}]
 const run=(chunk:number)=>{let state=beginBrushBehavior(dab),result:number[][]=[];for(let i=0;i<points.length;i+=chunk){state=structuredClone(state);for(const point of unpackDabs(packDabs(points.slice(i,i+chunk))))result.push(behaviorStampsForDab(brush,point,state,[.8,.4,.2])[0].color)}return result}
 expect(run(1)).toEqual(run(3));expect(run(3)[2][0]).toBe(0)
})

it('applies checked static Darken independent of pressure',()=>{
 const b=structuredClone(digitalBrushFromPreset('hard-round'));b.version=230;b.behavior={version:2,dynamics:{brightness:{control:'off',minimum:0,jitter:0,strength:-.5}}}
 for(const pressure of [0,.5,1]){const stamp=behaviorStampsForDab(b,{...dab,pressure},beginBrushBehavior(dab),[.8,.4,.2])[0];expect(stamp.color[0]).toBeCloseTo(.4);expect(stamp.color[1]).toBeCloseTo(.2)}
})

it('carries alpha mask unchanged while applying Darken and replaying old bitmap inputs',()=>{
 const b=structuredClone(digitalBrushFromPreset('hard-round'));b.version=230;b.tip={kind:'bitmap',mask:'asset:'+'a'.repeat(64),hardness:1,aspect:1,angle:0,rotation:'fixed'};b.behavior={version:2,dynamics:{brightness:{control:'pressure',minimum:0,jitter:0,strength:-.5}}}
 const input=unpackDabs(packDabs([{...dab,pressure:1}]))[0],stamp=behaviorStampsForDab(b,input,beginBrushBehavior(input),[.8,.4,.2])[0];expect(b.tip.mask).toBe('asset:'+'a'.repeat(64));expect(stamp.color[0]).toBeCloseTo(.4)
 const old=structuredClone(b);old.version=27;expect(behaviorStampsForDab(old,input,beginBrushBehavior(input),[.8,.4,.2])[0]).toEqual(stamp)
})

it('applies captured normalized speed to Darken with stable recorded replay',()=>{
 const b=structuredClone(digitalBrushFromPreset('hard-round'));b.version=230;b.behavior={version:2,speedInput:{version:1,space:'view',maximum:30,estimator:'grafettoEMA30ms'},dynamics:{brightness:{control:'speed',minimum:0,jitter:0,strength:-.5}}}
 const run=(speed:number)=>{const p=unpackDabs(packDabs([{...dab,normalizedSpeed:speed}]))[0];return behaviorStampsForDab(b,p,beginBrushBehavior(p),[.8,.4,.2])[0].color}
 expect(run(0)[0]).toBeCloseTo(.8);expect(run(1)[0]).toBeCloseTo(.4)
})

it('uses world distance for Darken consistently across recorded chunks',()=>{
 const b=structuredClone(digitalBrushFromPreset('hard-round'));b.version=230;b.behavior={version:2,dynamics:{brightness:{control:'distance',minimum:0,jitter:0,strength:-.5,period:10,periodic:false}}}
 const points=[dab,{...dab,x:15,t:1},{...dab,x:20,t:2}]
 const run=(n:number)=>{let state=beginBrushBehavior(dab),colors:number[]=[];for(let i=0;i<points.length;i+=n){state=structuredClone(state);for(const p of unpackDabs(packDabs(points.slice(i,i+n))))colors.push(behaviorStampsForDab(b,p,state,[.8,.4,.2])[0].color[0])}return colors}
 expect(run(1)).toEqual(run(3));expect(run(3)[0]).toBeCloseTo(.8);expect(run(3)[1]).toBeCloseTo(.6);expect(run(3)[2]).toBeCloseTo(.4)
})
