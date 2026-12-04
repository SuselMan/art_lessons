import{expect,it}from'vitest'
import type{BrushParticle,Dab}from'@grafetto/shared'
import{particleStamps,type ParticleState}from'./brushParticle'
import{isBrushParticle}from'../../../../../../packages/shared/src/brushParticle'
const p:BrushParticle={version:1,count:1,iterations:1,gravity:1,weight:.2,scaleX:1,scaleY:1},dab:Dab={x:0,y:0,size:100,angle:0,aspectRatio:1,pressure:1,tiltX:0,tiltY:0,opacity:1,t:0},state=():ParticleState=>({values:new Float64Array(),ordinal:0})
it('follows fixed native acceleration/velocity/time step',()=>{const s=state();particleStamps(p,dab,s,[1,0,0]);const a=particleStamps(p,{...dab,x:10},s,[1,0,0]);expect(s.values[2]).toBe(5);expect(s.values[0]).toBeCloseTo(.00015,12);expect(a[0].x).toBeCloseTo(.50015,12);expect(a[0].flowScale).toBe(.2)})
it('retains native absolute next-position initialization and gravity',()=>{const s=state();particleStamps({...p,gravity:.5},{...dab,x:10,y:20},s,[1,0,0]);expect(s.values[0]).toBeCloseTo(10.00015,12);expect(s.values[1]).toBeCloseTo(20.0003,12)})
it('uses per-particle acceleration and iteration-major ordered deposits',()=>{const s=state(),a=particleStamps({...p,count:2,iterations:2},{...dab,x:0},s,[1,0,0]);expect(a).toHaveLength(4);const b=particleStamps({...p,count:2,iterations:2},{...dab,x:10},s,[1,0,0]);expect(b[1].x).toBeGreaterThan(b[0].x);expect(b[2].x).toBeGreaterThan(b[0].x);expect(b.every(x=>x.group===1)).toBe(true)})
it('replays identical continuations from structured cloned solver state',()=>{const s=state();for(let x=0;x<5;x++)particleStamps(p,{...dab,x},s,[.2,.4,.8]);const copy=structuredClone(s);expect(particleStamps(p,{...dab,x:10},s,[.2,.4,.8])).toEqual(particleStamps(p,{...dab,x:10},copy,[.2,.4,.8]));expect(s.values).toEqual(copy.values)})
it('canonicalizes input and rejects excessive/unstable populations',()=>{expect(particleStamps(p,{...dab,x:20-1e-8},state(),[1,0,0])).toEqual(particleStamps(p,{...dab,x:20},state(),[1,0,0]));expect(isBrushParticle(p)).toBe(true);expect(isBrushParticle({...p,count:500,iterations:200})).toBe(false);expect(isBrushParticle({...p,gravity:-1})).toBe(false)})
it('allows Krita uniform iterations through 300 while retaining the point budget',()=>{for(const iterations of [200,201,300]){const value={...p,count:10,iterations};expect(isBrushParticle(value)).toBe(true);expect(particleStamps(value,dab,state(),[1,0,0])).toHaveLength(10*iterations)}expect(isBrushParticle({...p,iterations:301})).toBe(false);expect(isBrushParticle({...p,count:55,iterations:300})).toBe(false)})
it('retains positive axis forces through the native maximum',()=>{const value={...p,scaleX:10,scaleY:3};expect(isBrushParticle(value)).toBe(true);expect(particleStamps(value,dab,state(),[1,0,0])).toHaveLength(value.count*value.iterations);expect(isBrushParticle({...value,scaleX:10.01})).toBe(false);expect(isBrushParticle({...value,scaleY:-1})).toBe(false)})
it('private streamed solver preserves the exact order and cloned solver state',async()=>{
 const {particleStampChunks}=await import('./brushParticle')
 const config={...p,count:80,iterations:200},before=state(),a=structuredClone(before),b=structuredClone(before)
 const expected=particleStamps(config,{...dab,x:10,y:5},a,[.2,.3,.4])
 const chunks=Array.from(particleStampChunks(config,{...dab,x:10,y:5},b,[.2,.3,.4],2048))
 expect(chunks.every(c=>c.length<=2048)).toBe(true);expect(chunks.flat()).toEqual(expected);expect(b).toEqual(a);expect(before).toEqual(state())
})
it('private streamed solver retains all 150000 bounded points without one large array',async()=>{
 const {particleStampChunks}=await import('./brushParticle')
 const copy=state(),chunks=particleStampChunks({...p,count:500,iterations:300},dab,copy,[1,0,0])
 let count=0,max=0;for(const chunk of chunks){count+=chunk.length;max=Math.max(max,chunk.length)}
 expect(count).toBe(150000);expect(max).toBe(2048);expect(copy.ordinal).toBe(1)
})

it('private streaming rejects unstable coordinates without mutating the caller snapshot',async()=>{
 const {particleStampChunks}=await import('./brushParticle'),original=state(),staged=structuredClone(original)
 expect(()=>Array.from(particleStampChunks({...p,count:500,iterations:300},{...dab,x:2147483647},staged,[1,0,0]))).toThrow('coordinate')
 expect(original).toEqual(state())
})
it('private two-pass plan validates before rendering and replays the same request',async()=>{
 const {planParticleChunks}=await import('./brushParticle'),original=state(),config={...p,count:500,iterations:300}
 const plan=planParticleChunks(config,dab,original,[1,0,0]);expect(plan.count).toBe(150000);expect(original).toEqual(state())
 let count=0;for(const chunk of plan.chunks())count+=chunk.length
 expect(count).toBe(plan.count);expect(plan.finalState.ordinal).toBe(1);expect(plan.bounds).not.toBeNull()
 expect(()=>planParticleChunks(config,{...dab,x:2147483647},original,[1,0,0])).toThrow();expect(original).toEqual(state())
})

it('checks the Qt5 rounded centre without clamping the signed trajectory',async()=>{
 const {planParticleChunks}=await import('./brushParticle')
 const signed={...p,scaleX:-1,gravity:0},sheet={width:4,height:4}
 const plan=(x:number,clip:typeof sheet|null)=>planParticleChunks(signed,{...dab,x},state(),[1,0,0],clip)
 expect(plan(-.5,sheet).count).toBe(1)
 expect(plan(3.5,sheet).count).toBe(0)
 const outside=plan(-1,sheet)
 expect(outside.bounds).toBeNull();expect(outside.finalState.values[0]).toBe(-1)
 expect(plan(-1,null).count).toBe(1)
})
