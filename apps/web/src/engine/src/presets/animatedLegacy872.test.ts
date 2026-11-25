import { expect, it } from 'vitest'
import type { BrushDescriptor, Dab } from '@grafetto/shared'
import old184 from './fixtures/old184-hybrid.json'
import old185 from './fixtures/old185-hybrid.json'
import { assertAnimatedAlphaChild184Ready } from './animatedAlphaChild184'
import { beginBrushBehavior, behaviorStampsForDab, secondaryBrushDabs, type SecondarySamplingState } from './brushBehavior'
import { installBrushPixels } from './importedBrushes'
import { brushPreparationPlan } from '../dabs/BrushPreparation'

// Produced by d125af03c importer with current dependencies, not an isolated
// historical checkout. Witnesses the older flat opacity/flow record shape.
const dabs:Dab[]=Array.from({length:4},(_,i)=>({x:i*16,y:0,size:20,pressure:Math.fround(.2+i*.2),opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:i*10}))
it('prepares old 184/185 and replays their child requests consistently across chunks',()=>{
 for (const fixture of [old184,old185]) {
  const parent=fixture as BrushDescriptor,child=parent.behavior!.dual!.brush
  for (const id of child.tip.animation!.frames) installBrushPixels(id,new Uint8Array(16).fill(128))
  expect(assertAnimatedAlphaChild184Ready(parent)).toBe(true)
  expect(brushPreparationPlan(parent).resources.length).toBeGreaterThan(0)
  const run=(chunks:Dab[][])=>{
   let sampling:SecondarySamplingState={remaining:0},state=beginBrushBehavior(dabs[0]);const stamps:unknown[]=[]
   for(const chunk of chunks){for(const request of secondaryBrushDabs(parent,child,chunk,sampling)) stamps.push(behaviorStampsForDab(child,request,state,[1,1,1]));sampling=structuredClone(sampling);state=structuredClone(state)}
   return stamps
  }
  const whole=run([dabs]),chunked=run([dabs.slice(0,1),dabs.slice(1,3),dabs.slice(3)])
  expect(whole.length).toBeGreaterThan(0);expect(chunked).toEqual(whole)
 }
})
