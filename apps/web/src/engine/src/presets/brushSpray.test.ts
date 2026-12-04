import { describe, expect, it } from 'vitest'
import type { BrushDescriptor, BrushSpray, Dab } from '@grafetto/shared'
import { sprayRequestGeometry, sprayStamps } from './brushSpray'
import { beginBrushBehavior, behaviorStampsForDab, brushSourceSpacingAxes } from './brushBehavior'
import { isBrushSpray } from '../../../../../../packages/shared/src/brushSpray'
import {DabSystem} from '../dabs/DabSystem'
import {shapingForDigitalBrush} from './digitalBrushPresets'
import {mask190RootExecution} from './independentMask190'
import {hasBrushSourceInputs,packDabs,resolveStationary195Role,unpackDabs} from '@grafetto/shared'
const encode=(f:(x:number)=>number)=>Array.from({length:257},(_,i)=>Math.round(f(i/256)*65535).toString(16).padStart(4,'0')).join('')
const lut=encode(x=>x)
const spray:BrushSpray={version:1,diameter:100,scale:1,aspect:1,angle:0,count:1000,jitter:0,radial:{maximum:1,samples:lut},angular:lut,particle:{shape:'ellipse',width:4,height:2,proportional:false},dynamics:{randomSize:false,fixedAngle:0,randomAngle:0,radialAngle:0,pathAngle:0},color:{perParticle:true,hue:0,saturation:0,value:0,randomOpacity:false}}
const brush:BrushDescriptor={id:'test',version:42,model:'stamp',category:'scatter',tip:{kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0},paperInteraction:0,spacing:.25,flow:1,flowPer:'stamp',sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],pressureSmoothingPx:0,opacity:1,spray,behavior:{version:2}}
const dab:Dab={x:0,y:0,size:100,angle:0,aspectRatio:1,pressure:.5,tiltX:0,tiltY:0,opacity:1,t:0}
describe('Spray population',()=>{
 it('interpolates fixed and random particle rotation for the same sampled request',()=>{
  const base={...spray,count:8},fixed={...base,dynamics:{...base.dynamics,fixedAngle:Math.PI/2}},random={...base,dynamics:{...base.dynamics,randomAngle:1}},mixed={...base,dynamics:{...base.dynamics,fixedAngle:Math.PI/2,randomAngle:.5}}
  const a=sprayStamps({...brush,version:195,spray:fixed},dab,12,3,0),b=sprayStamps({...brush,version:195,spray:random},dab,12,3,0),c=sprayStamps({...brush,version:195,spray:mixed},dab,12,3,0)
  expect(a).toHaveLength(8);for(let i=0;i<a.length;i++)expect(c[i].angle).toBeCloseTo((a[i].angle+b[i].angle)/2)
 })
 it('retains captured drawing direction for a stationary spray tick',()=>{
  const shape={...spray,count:1,dynamics:{...spray.dynamics,pathAngle:1}}
  const old={...brush,version:195,spray:shape}
  const captured={...old,behavior:{...old.behavior,strokeInput:{version:1 as const,initialDirection:'cursorHistory' as const}}}
  const pen={sourceTwist:0,sourceTangentialPressure:0,sourceSize:100,sourceScale:1,sourceTime:0}
  const requests=[{...dab,...pen,x:0,y:0,angle:0,sourceAngle:0},{...dab,...pen,x:0,y:10,angle:0,sourceAngle:Math.PI/2,t:10,sourceTime:10},{...dab,...pen,x:0,y:10,angle:0,sourceAngle:Math.PI/2,t:20,sourceTime:20}]
  const run=(b:BrushDescriptor)=>{const state=beginBrushBehavior(requests[0],{maskRole190:{version:195,rootId:b.id,childId:'',role:'primary',needTime:true,needSpeed:false,needRandom:false,needGradient:false,stationary195:{family:'spray',callback:'effective'}}});return requests.map(request=>behaviorStampsForDab(b,request,state,[.2,.3,.4])[0].angle)}
  expect(run(old)).toEqual([0,Math.PI/2,0]);expect(run(captured)).toEqual([0,Math.PI/2,Math.PI/2])
 })
 it('authors source angle on first, moving and stationary 195 requests',()=>{
  const b:BrushDescriptor={...brush,version:195,spray:{...spray,count:2,dynamics:{...spray.dynamics,pathAngle:1}},behavior:{version:2,strokeInput:{version:1,initialDirection:'cursorHistory'},timing:{version:2,rate:10,hostRate:1,ignoreDistanceSpacing:false,updateSpacingBetweenDabs:false},rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
  const role=resolveStationary195Role(b);expect(role).toEqual({family:'spray',callback:'effective'})
  const sampler=new DabSystem({shaping:shapingForDigitalBrush(b,{size:true,opacity:true})});sampler.recordedPen188=b;sampler.strokeInput=b.behavior!.strokeInput;sampler.captureSourceSize=true;sampler.captureSourceTime=true;sampler.captureSourceAngle=true;sampler.brushExecution=mask190RootExecution(b,{brushRandom:{version:1,sequentialSeed:123,strokeSeed:456}});sampler.stationary195={...role!,updateSpacingBetweenDabs:false};sampler.timing=b.behavior!.timing!;sampler.initialDirection=.7
  const pen={sourceTwist:0,sourceTangentialPressure:0},first=sampler.startStroke(20,20,1,0,0,16,0,0,0,pen)
  const moved=[...sampler.continueTimedStroke(20,36,1,0,0,16,0,0,100,'real',pen)]
  const preview=sampler.forkForPreview(),predicted=[...preview.continueTimedStroke(20,36,1,0,0,16,0,0,300,'hold',pen)]
  const hold=[...sampler.continueTimedStroke(20,36,1,0,0,16,0,0,300,'hold',pen)]
  expect(first[0].sourceAngle).toBeCloseTo(.7);expect(moved.length).toBeGreaterThan(0);expect(hold.length).toBeGreaterThan(0)
  expect(moved.at(-1)!.sourceAngle).toBeCloseTo(Math.PI/2,5);expect(hold.at(-1)!.sourceAngle).toBeCloseTo(Math.PI/2,5);expect(predicted).toEqual(hold)
  const restored=unpackDabs(packDabs([...first,...moved,...hold]));expect(hasBrushSourceInputs(b,restored,restored.at(-1))).toBe(true)
  expect(restored.at(-1)!.sourceAngle).toBe(hold.at(-1)!.sourceAngle)
 })
 it('cursor-follow rotates each timed particle toward its generated radial angle',()=>{
  const dynamics={...spray.dynamics,radialAngle:1},b={...brush,version:195,spray:{...spray,count:8,dynamics}}
  const first=sprayStamps(b,dab,12,3,0),replayed=sprayStamps(b,dab,12,3,0)
  expect(first).toEqual(replayed);expect(first).toHaveLength(8)
  for(const p of first){const angle=Math.atan2(p.y,p.x);expect(Math.sin(p.angle)).toBeCloseTo(Math.sin(angle));expect(Math.cos(p.angle)).toBeCloseTo(Math.cos(angle))}
 })
 it('collapses a zero-aspect spray area onto its rotated axis',()=>{const b={...brush,spray:{...spray,aspect:0,angle:Math.PI/2}};const stamps=sprayStamps(b,dab,12,0,0);expect(stamps).toHaveLength(1000);expect(stamps.every(p=>Math.abs(p.x)<1e-10&&Number.isFinite(p.y))).toBe(true)})
 it('uses one opacity sample per dab unless per-particle color is enabled',()=>{
  const common={...spray,count:8,color:{...spray.color,randomOpacity:true,perParticle:false}}
  const perDab=sprayStamps({...brush,spray:common},dab,12,0,0)
  const perParticle=sprayStamps({...brush,spray:{...common,color:{...common.color,perParticle:true}}},dab,12,0,0)
  expect(perDab).toHaveLength(8);expect(new Set(perDab.map(p=>p.flowScale)).size).toBe(1)
  expect(perParticle).toHaveLength(8);expect(new Set(perParticle.map(p=>p.flowScale)).size).toBeGreaterThan(1)
 })
 it('replays one HSV color per request or per particle from recorded dabs',()=>{
  const input=[dab,{...dab,x:8,t:12}]
  for(const perParticle of [false,true]){
   const b={...brush,spray:{...spray,count:8,color:{...spray.color,perParticle,hue:.7}}}
   const expand=(requests:readonly Dab[])=>{
    const state=beginBrushBehavior(requests[0])
    return requests.map(d=>behaviorStampsForDab(b,d,state,[.9,.2,.1]).map(s=>s.color))
   }
   const colors=expand(input)
   expect(expand(unpackDabs(packDabs(input)))).toEqual(colors)
   expect(colors[0]).toHaveLength(8)
   expect(new Set(colors[0].map(color=>color.join(','))).size).toBe(perParticle?8:1)
   expect(colors[1][0]).not.toEqual(colors[0][0])
  }
 })
 it('supports the native jitter endpoint without clamping placement',()=>{
  const zero={...brush,spray:{...spray,jitter:0}},four={...brush,spray:{...spray,jitter:4}},five={...brush,spray:{...spray,jitter:5}}
  expect(isBrushSpray(five.spray)).toBe(true);expect(isBrushSpray({...spray,jitter:5.01})).toBe(false)
  const a=sprayRequestGeometry(zero,dab,12,0),b=sprayRequestGeometry(four,dab,12,0),c=sprayRequestGeometry(five,dab,12,0)
  expect(c.x-a.x).toBeCloseTo((b.x-a.x)*1.25);expect(c.y-a.y).toBeCloseTo((b.y-a.y)*1.25)
  expect(Math.abs(c.x-dab.x)).toBeLessThanOrEqual(c.radius*5);expect(Math.abs(c.y-dab.y)).toBeLessThanOrEqual(c.radius*5)
  const old=sprayStamps(four,dab,12,0,0),fresh=sprayStamps(five,dab,12,0,0)
  expect(fresh).toHaveLength(old.length);expect(fresh[0].x-old[0].x).toBeCloseTo(c.x-b.x);expect(fresh[0].y-old[0].y).toBeCloseTo(c.y-b.y)
 })
 it('keeps physical particle size independent of area size',()=>{const a=sprayStamps(brush,dab,12,0,0),b=sprayStamps(brush,{...dab,size:200},12,0,0);expect(a).toHaveLength(1000);expect(a[0].size).toBe(2);expect(a[0].aspect).toBe(2);expect(b[0].size).toBe(a[0].size);expect(b[0].x).toBe(a[0].x*2)})
 it('area-correct uniform radius has mean squared radius one half',()=>{const b={...brush,spray:{...spray,radial:{maximum:1,samples:encode(Math.sqrt)}}};const a=sprayStamps(b,dab,9,0,0);expect(a.reduce((v,p)=>v+(p.x*p.x+p.y*p.y)/2500,0)/a.length).toBeCloseTo(.5,1)})
 it('density scales with area and stays bounded for large input',()=>{const b={...brush,spray:{...spray,density:.01}};expect(sprayStamps(b,dab,1,0,0)).toHaveLength(78);expect(sprayStamps(b,{...dab,size:200},1,0,0)).toHaveLength(314);expect(sprayStamps(b,{...dab,size:10000},1,0,0)).toHaveLength(4096)})
 it('repeated stationary dabs differ, but chunked replay is identical',()=>{const b={...brush,spray:{...spray,count:3,randomSize:true}};const inputs=[dab,{...dab,t:10},{...dab,t:20}];const run=(chunks:Dab[][])=>{const s=beginBrushBehavior(dab);return chunks.flatMap(chunk=>chunk.flatMap(d=>behaviorStampsForDab(b,d,s,[.2,.3,.4])))};const a=run([inputs]),c=run([[inputs[0]],inputs.slice(1)]);expect(a).toEqual(c);expect(a[0].x).not.toBe(a[3].x)})
 it('spaces spray centres from the configured diameter with pressure size disabled too',()=>{const b={...brush,sizeByPressure:[[0,.1],[1,1]] as [number,number][]};const axes=brushSourceSpacingAxes(b,dab,beginBrushBehavior(dab),{mode:'diameter',coefficient:.25},1,0,200);expect(axes.x).toBe(50);expect(axes.y).toBe(50)})
 it('uses the recorded unsigned diameter before pressure and keeps projected spacing independent of pressure',()=>{
   const native:BrushDescriptor={...brush,spray:{...spray,version:3}}
   const spacing={mode:'diameter' as const,coefficient:.4}
   for(const [diameter,radius,step] of [[0,0,1],[2,0.5,1],[5,1,1],[8,2,1.6]]){
     const request={...dab,generatorDiameter:diameter,generatorSourceScale:.5,sourceScale:.5}
     const recorded=unpackDabs(packDabs([request]))[0]
     expect(sprayRequestGeometry(native,recorded,12,0).radius).toBe(radius)
     expect(brushSourceSpacingAxes(native,recorded,beginBrushBehavior(recorded),spacing,1,0).x).toBe(step)
   }
 })
 it('retains native spray spacing above the legacy descriptor cap',()=>{const b={...brush,spacing:2};const axes=brushSourceSpacingAxes(b,dab,beginBrushBehavior(dab),{mode:'diameter',coefficient:2.5},1,0,200);expect(axes.x).toBe(500);expect(axes.y).toBe(500)})
 it('gates Krita scale geometry while retaining historical radius, density and spread',()=>{
  const make=(version:1|2,scale:number)=>({...brush,spray:{...spray,version,scale,count:4,density:.01,jitter:.5}})
  const legacy=make(1,2),native=make(2,2),unit=make(2,1)
  const a=sprayRequestGeometry(legacy,dab,12,0),b=sprayRequestGeometry(native,dab,12,0),c=sprayRequestGeometry(unit,dab,12,0)
  expect(a.radius).toBe(100);expect(b.radius).toBe(50);expect(b).toEqual(c)
  expect(a.x).toBeCloseTo(b.x*2);expect(a.y).toBeCloseTo(b.y*2)
  const oldStamps=sprayStamps(legacy,dab,12,0,0),newStamps=sprayStamps(native,dab,12,0,0),unitStamps=sprayStamps(unit,dab,12,0,0)
  expect(oldStamps).toHaveLength(314);expect(newStamps).toHaveLength(78);expect(unitStamps).toHaveLength(78)
  expect(oldStamps[0].x-a.x).toBeCloseTo((newStamps[0].x-b.x)*2)
  expect(newStamps[0].x-b.x).toBeCloseTo((unitStamps[0].x-c.x)*2)
  expect(sprayStamps(legacy,dab,12,0,0)).toEqual(oldStamps)
  expect(sprayStamps(native,dab,12,0,0)).toEqual(newStamps)
 })
 it('does not mutate lookup tables or descriptor during expansion',()=>{const before=structuredClone(brush);sprayStamps(brush,dab,4,5,2);expect(brush).toEqual(before)})
})
describe('Spray native zero geometry',()=>{
 it('collapses the area like Krita QTransform scale(0) and aspect 0',()=>{
  const a=sprayStamps({...brush,spray:{...spray,count:16,scale:0}},dab,7,0,0)
  expect(a).toHaveLength(16);expect(a.every(s=>Math.abs(s.x)<1e-9&&Math.abs(s.y)<1e-9)).toBe(true)
  const b=sprayStamps({...brush,spray:{...spray,count:16,aspect:0}},dab,7,0,0)
  expect(b.every(s=>Math.abs(s.y)<1e-9)).toBe(true);expect(new Set(b.map(s=>s.x.toFixed(6))).size).toBeGreaterThan(1)
 })
 it('keeps Krita qMax(1) particles and drops zero-sized images',()=>{
  const shape={...spray,count:4,scale:0,particle:{...spray.particle,proportional:true}}
  expect(sprayStamps({...brush,spray:shape},dab,7,0,0).every(s=>s.size===1)).toBe(true)
 })
})
