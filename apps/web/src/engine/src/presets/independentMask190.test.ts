import{brush129,asset129}from'../../../../../../packages/shared/src/legacySmudgeTiming129.testFixture'
import { DabSystem } from '../dabs/DabSystem'
import { brushPreparationPlan } from '../dabs/BrushPreparation'
import { brush119, assets119, rgb119 } from '../../../../../../packages/shared/src/gihOriginalRgba119.testFixture'
import { expect, it } from 'vitest'
import { hasIndependentMask190Scope, type Dab } from '@grafetto/shared'
import { childSize187 } from '../../../../../../packages/shared/src/childAbsoluteSize187.testFixture'
import { brush124, assets124, pixels124 } from '../../../../../../packages/shared/src/gihUnequalLightness124.testFixture'
import { mask190ChildExecution, mask190RootExecution } from './independentMask190'
import { brushExecutionContext, assertBrushExecutionContext, assertBrushSourceInputs, assertSameBrushExecutionContext } from './brushExecutionContext'
import { beginBrushBehavior, behaviorStampsForDab, secondaryBrushDabs, type SecondarySamplingState } from './brushBehavior'
import { captureLatchedRecordedPenInput, assertRecordedPen188Brush } from './recordedPen188'
import { installBrushPixels } from './importedBrushes'
import { prepareVariableGih, variableGihStamp } from './gihFramePreparation'

function pair() {
  const root = childSize187(), child = root.behavior!.dual!.brush
  root.version = child.version = 190
  child.sizeByPressure = [[0,1],[1,1]]
  child.behavior!.modulations = undefined
  root.tip = {kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed'}
  child.tip = {...root.tip}
  const primary = mask190RootExecution(root,brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:0xffffffff}))!
  return {root,child,primary,execution:mask190ChildExecution(root,primary)!}
}
const point=(x=0,y=0):Dab=>({x,y,size:4,sourceSize:4,sourceScale:1,pressure:.5,tiltX:0,tiltY:0,sourceTwist:0,sourceTangentialPressure:.5,sourceAngle:Math.PI/2,normalizedSpeed:.25,aspectRatio:1,angle:0,opacity:1,t:0})
it('mixes white with mask black independently of the author background',()=>{
 const {child,execution}=pair()
 child.behavior!.colorMix={version:2,value:.25,dynamic:{control:'off',minimum:0,jitter:0}}
 const state=beginBrushBehavior(point(),{...execution,brushSource:{version:1,background:[255,0,0,255]}})
 const [stamp]=behaviorStampsForDab(child,point(),state,[1,1,1])
 expect(stamp.color).toEqual([64/255,64/255,64/255])
})
it('requires the author background for Mix on the primary brush',()=>{
 const {root,primary}=pair()
 root.behavior!.colorMix={version:2,value:0,dynamic:{control:'off',minimum:0,jitter:0}}
 expect(()=>assertBrushExecutionContext(root,primary)).toThrow('captured opaque background')
 const execution={...primary,brushSource:{version:1 as const,background:[255,0,0,255] as [number,number,number,number]}}
 assertBrushExecutionContext(root,execution)
 const [stamp]=behaviorStampsForDab(root,point(),beginBrushBehavior(point(),execution),[0,0,1])
 expect(stamp.color).toEqual([1,0,0])
})
it('validates whole roles once and keeps the author hot path independent of descriptor resource scans',()=>{
 const {root,child,primary}=pair()
 expect(hasIndependentMask190Scope(root)).toBe(true)
 expect(assertRecordedPen188Brush(root)).toBe(true)
 expect(()=>mask190RootExecution(child)).toThrow('whole')
 expect(()=>mask190RootExecution({...child,id:'another'},mask190ChildExecution(root,primary))).toThrow('role')
 Object.defineProperty(root,'tip',{get:()=>{throw Error('unexpected resource scan')}})
 expect(mask190RootExecution(root,primary)).toBe(primary)
 expect(()=>assertBrushExecutionContext(root,primary)).not.toThrow()
 expect(()=>assertBrushSourceInputs(root,[point()],undefined,primary)).not.toThrow()
 expect(captureLatchedRecordedPenInput(root,{pointerType:'pen',sourceTwist:271,sourceTangentialPressure:.25})).toEqual({sourceTwist:271,sourceTangentialPressure:.25})
})
it('preserves explicit child role through clone/fork state and rejects missing canonical input before sampling',()=>{
 const {child,execution}=pair(),state=beginBrushBehavior(point(),execution)
 expect(structuredClone(state).execution?.maskRole190).toEqual(execution.maskRole190)
 expect(()=>assertBrushSourceInputs(child,[{...point(),sourceTwist:undefined}],undefined,execution)).toThrow('recorded pen')
 expect(()=>assertBrushSourceInputs(child,[{...point(),sourceSize:undefined}],undefined,execution)).toThrow()
})
it('uses child-own max pressure and native no-assistant perspective while retaining control curves',()=>{
 const {child,execution}=pair()
 child.behavior!.dynamics={opacity:{control:'pressureIn',minimum:0,jitter:0},flow:{control:'perspective',minimum:0,jitter:0,curve:[[0,.25],[1,.75]]}}
 const state=beginBrushBehavior(point(),execution)
 const values=[.2,.8,.1].map((pressure,i)=>behaviorStampsForDab(child,{...point(i,0),pressure},state,[1,1,1])[0])
 expect(values.map(v=>v.opacityScale)).toEqual([.2,.8,.8])
 expect(values.every(v=>v.flowScale===.75)).toBe(true)
 expect(state.maxPressure).toBe(.8)
 const fresh=beginBrushBehavior(point(),execution)
 expect(behaviorStampsForDab(child,{...point(),pressure:.1},fresh,[1,1,1])[0].opacityScale).toBe(.1)
})
it('applies the native absolute identity endpoint to all child dynamic targets, not only Size',()=>{
 for(const target of ['size','roundness','opacity','flow'] as const){
  const {child,execution}=pair(),input={...point(),sourceAngle:Math.PI}
  const control={control:'off' as const,minimum:0,jitter:0,combine:{mode:'product' as const,constant:1,scaling:[],additive:[],absolute:{locked:false,angleOffset:0,curve:[[0,0],[1,1]] as [number,number][]}}}
  const plain=behaviorStampsForDab(child,input,beginBrushBehavior(input,execution),[1,1,1])
  child.behavior!.modulations={[target]:[control]}
  expect(behaviorStampsForDab(child,input,beginBrushBehavior(input,execution),[1,1,1])).toEqual(plain)
 }
})
it('inherits unpressured master diameter even at zero parent pressure scale and supports resource-size masks',()=>{
 const {root,child,execution}=pair(),input={...point(),size:0,pressure:0,sourceSize:12,sourceScale:0}
 const inherited=secondaryBrushDabs(root,child,[input],{remaining:0},true,undefined,execution)
 expect(inherited[0].size).toBe(12)
 root.behavior!.dual!.sizePolicy={kind:'resource',diameter:7}
 const resource=secondaryBrushDabs(root,child,[input],{remaining:0},true,undefined,execution)
 expect(resource[0].size).toBe(7)
 expect(resource[0].sourceSize).toBe(7)
})
it('caps the configured master mask diameter before applying the child size curve',()=>{
 const {root,child,execution}=pair()
 root.behavior!.dual!.sizePolicy={kind:'master260',coefficient:2,maxDiameter:3000}
 child.sizeByPressure=[[0,0],[1,1]]
 const input={...point(),pressure:.5,sourceSize:2000,sourceScale:1}
 const [sample]=secondaryBrushDabs(root,child,[input],{remaining:0},true,undefined,execution)
 expect(sample.sourceSize).toBe(3000)
 expect(sample.size).toBe(1500)
})
it('WIP retains a zero resource generator separately from child allocation',()=>{
 const {root,child,execution}=pair()
 child.tip.generatorSize={version:1,authoredDiameter:0}
 root.behavior!.dual!.sizePolicy={kind:'resource',diameter:.01}
 const input={...point(),generatorDiameter:20,generatorSourceScale:1}
 // Synthetic capability only: public admission still rejects the option.
 const experimental={...execution,maskRole190:{...execution.maskRole190!,needGenerator:true}}
 expect(()=>assertBrushSourceInputs(child,[point()],undefined,experimental)).toThrow('Invalid generator diameter')
 const out=secondaryBrushDabs(root,child,[input],{remaining:0},true,undefined,experimental)
 expect(out[0].generatorDiameter).toBe(0)
 expect(out[0].sourceSize).toBe(1)
 expect(out[0].size).toBe(0)
})
it('WIP keeps generator input on every resampled ordinary mask child request',()=>{
 const {root,child,execution}=pair()
 root.tip.generatorSize={version:1,authoredDiameter:0}
 const experimental={...execution,maskRole190:{...execution.maskRole190!,needGenerator:true}}
 const inputs=[{...point(),generatorDiameter:0,generatorSourceScale:.001},{...point(8,0),generatorDiameter:12,generatorSourceScale:.7}]
 const state:SecondarySamplingState={remaining:0}
 const out=secondaryBrushDabs(root,child,inputs,state,true,undefined,experimental)
 expect(out.length).toBeGreaterThan(1)
 for(const dab of out)expect(()=>assertBrushSourceInputs(child,[dab],undefined,experimental)).not.toThrow()
 let replayState:SecondarySamplingState={remaining:0}
 const replay=secondaryBrushDabs(root,child,inputs.slice(0,1),replayState,true,undefined,experimental)
 replayState=structuredClone(replayState)
 replay.push(...secondaryBrushDabs(root,child,inputs.slice(1),replayState,true,undefined,experimental))
 expect(replay).toEqual(out)
})
it('keeps own child fan/geometry/pressure state invariant across chunks, savepoint clones and END',()=>{
 const {root,child,execution}=pair()
 child.behavior!.strokeInput!.fanCorners={stepDegrees:15}
 child.sizeByPressure=[[0,.1],[.5,.25],[1,1]]
 const inputs=[{...point(),pressure:.2},{...point(4,0),sourceSize:8,pressure:.8,t:20},{...point(4,4),sourceSize:12,pressure:.4,t:40}]
 const run=(chunk:number)=>{let sampling:SecondarySamplingState={remaining:0};const out:Dab[]=[];for(let i=0;i<inputs.length;i+=chunk){out.push(...secondaryBrushDabs(root,child,inputs.slice(i,i+chunk),sampling,true,undefined,execution));sampling=structuredClone(sampling)}return{sampling,out}}
 expect(run(1)).toEqual(run(3))
 const normal={remaining:0} as SecondarySamplingState,out=secondaryBrushDabs(root,child,inputs.slice(0,2),normal,true,undefined,execution)
 out.push(...secondaryBrushDabs(root,child,[],normal,true,{...inputs[2],baseSize:12},execution))
 expect(out).toEqual(run(3).out)
 expect(out.some((v,i)=>i>0&&v.x===out[i-1].x&&v.y===out[i-1].y&&v.sourceAngle!==out[i-1].sourceAngle)).toBe(true)
 expect(normal.geometry?.execution?.maskRole190?.role).toBe('child')
})
it('prepares every unequal child GIH frame and selects geometry from its own request state',()=>{
 const {child,execution}=pair(),source=brush124('dimensions')
 child.tip=structuredClone(source.tip)
 for(const asset of assets124)installBrushPixels(asset.id,pixels124(asset.id))
 const frames=prepareVariableGih(child,true)
 expect(frames.map(v=>[v.sourceWidth,v.sourceHeight])).toEqual([[4,2],[8,6],[2,4]])
 const state=beginBrushBehavior(point(),execution)
 const stamps=[point(),{...point(3,4),tiltX:1,t:20}].flatMap(d=>behaviorStampsForDab(child,d,state,[1,1,1]))
 for(const stamp of stamps){
  expect(stamp.frameIndex).toBeDefined()
  const geometry=variableGihStamp(child,frames,{...stamp,radius:stamp.size/2})
  expect(geometry.width).toBeGreaterThan(0)
  expect(geometry.height).toBeGreaterThan(0)
 }
})
it('retains unequal child IMAGESTAMP frame planes through the complete preparation inventory',()=>{
 const {root,child}=pair(),tip=brush119('dimensions').tip
 child.tip=structuredClone(tip)
 for(const asset of assets119)installBrushPixels(asset.id,new Uint8Array(asset.size*asset.size).fill(127))
 const plan=brushPreparationPlan(root)
 const frames=plan.resources.filter(r=>r.colorPlanes)
 expect(frames).toHaveLength(3)
 expect(frames.map(r=>r.colorPlanes)).toEqual(rgb119.map(v=>[...v]))
 expect(prepareVariableGih(child,true).map(r=>[r.sourceWidth,r.sourceHeight])).toEqual([[4,2],[8,6],[4,2]])
})

it('executes Mirror, Scatter, Ratio and Rotation controls in the child role independently',()=>{
 const {root,child,execution}=pair()
 const pressure={control:'pressure' as const,minimum:0,jitter:0}
 child.scatter={count:1,radius:.5,scale:1,sizeJitter:0,angleJitter:0,flowJitter:0}
 child.behavior!.scatter={countJitter:0,bothAxes:true,placement:'xyUniform'}
 child.behavior!.mirror={horizontal:true,vertical:false,value:1,dynamics:[pressure]}
 child.behavior!.dynamics={roundness:pressure,scatter:pressure}
 child.behavior!.rotation={follow:0,random:'none',composition:{strength:1,additive:[pressure]}}
 expect(hasIndependentMask190Scope(root)).toBe(true)
 const low=behaviorStampsForDab(child,{...point(),pressure:.25},beginBrushBehavior(point(),execution),[1,1,1])[0]
 const high=behaviorStampsForDab(child,{...point(),pressure:.75},beginBrushBehavior(point(),execution),[1,1,1])[0]
 expect(low.flipX).toBe(1);expect(high.flipX).toBe(-1)
 expect(low.aspect).toBe(4);expect(high.aspect).toBeCloseTo(4/3)
 expect(high.angle-low.angle).toBeCloseTo(Math.PI)
 expect([low.x,low.y]).not.toEqual([point().x,point().y])
 // Existing deterministic scatter seed includes pressure, so compare the
 // native interval bounds and disabled state rather than assuming shared draws.
 expect(Math.max(Math.abs(low.x),Math.abs(low.y))).toBeLessThanOrEqual(.5)
 expect(Math.max(Math.abs(high.x),Math.abs(high.y))).toBeLessThanOrEqual(1.5)
 const zero=behaviorStampsForDab(child,{...point(),pressure:0},beginBrushBehavior(point(),execution),[1,1,1])[0]
 expect([zero.x,zero.y]).toEqual([0,0])
})

it('captures the initial cursor angle for190 even when only the child needs directional input',()=>{
 const {root,primary}=pair();root.behavior!.strokeInput=undefined
 const sampler=new DabSystem();sampler.brushExecution=primary;sampler.recordedPen188=root;sampler.captureSourceAngle=true;sampler.captureSourceSize=true;sampler.initialDirection=1.25
 const first=sampler.startStroke(0,0,.5,0,0,16.3,0,.25,0,{sourceTwist:0,sourceTangentialPressure:.5})[0]
 expect(first.sourceAngle).toBe(1.25)
 expect(first.sourceSize).toBe(Math.fround(16.3))
 expect(sampler.forkForPreview().brushExecution?.maskRole190).toEqual(primary.maskRole190)
})

it('retains child pressure scaling exactly once in native sequential request geometry',()=>{
 const {root,child,execution}=pair()
 child.sizeByPressure=[[0,.5],[1,.5]]
 child.behavior!.sequentialRandom={version:1,kind:'qt5Taus88',policy:'scatterXY'}
 const requests=secondaryBrushDabs(root,child,[{...point(),sourceScale:0}],{remaining:0},true,undefined,execution)
 expect(requests[0].sourceScale).toBe(.5)
 expect(requests[0].size).toBe(2)
 const stamp=behaviorStampsForDab(child,requests[0],beginBrushBehavior(requests[0],execution),[1,1,1])[0]
 expect(stamp.sourceDiameter).toBe(2)
})

it('retains variable root GIH geometry while independently applying HSV and sharpness',()=>{
 const {root,primary}=pair()
 root.tip=structuredClone(brush124('dimensions').tip)
 for(const asset of assets124)installBrushPixels(asset.id,pixels124(asset.id))
 root.behavior!.colorAdjustment={hue:{control:'off',minimum:.75,jitter:0}}
 root.behavior!.dynamics={sharpness:{control:'pressure',minimum:0,jitter:0}}
 const frames=prepareVariableGih(root,true),input=point()
 const stamp=behaviorStampsForDab(root,input,beginBrushBehavior(input,primary),[1,0,0])[0]
 expect(stamp.color).not.toEqual([1,0,0])
 expect(stamp.sharpnessScale).toBe(.5)
 const geometry=variableGihStamp(root,frames,{...stamp,radius:stamp.size/2})
 expect(geometry.width).toBeGreaterThan(0)
 expect(geometry.height).toBeGreaterThan(0)
})

it('supports fractional resource diameter and master coefficient above one for child native Scatter only',()=>{
 const {root,child,execution,primary}=pair()
 root.behavior!.dual!.sizePolicy={kind:'resource',diameter:16.3}
 child.sizeByPressure=[[0,2],[1,2]]
 child.behavior!.sequentialRandom={version:1,kind:'qt5Taus88',policy:'scatterXY'}
 const request=secondaryBrushDabs(root,child,[{...point(),sourceScale:0,pressure:0}],{remaining:0},true,undefined,execution)[0]
 expect(request.sourceSize).toBe(Math.fround(16.3))
 expect(request.sourceScale).toBe(2)
 expect(()=>assertBrushSourceInputs(child,[request],undefined,execution)).not.toThrow()
 expect(()=>assertBrushSourceInputs(root,[{...point(),sourceScale:2}],undefined,primary)).toThrow()
 const stamp=behaviorStampsForDab(child,request,beginBrushBehavior(request,execution),[1,1,1])[0]
 expect(stamp.sourceDiameter).toBe(2*Math.fround(16.3))
})

it('commits own native geometry pressure history once per actual child request',()=>{
 const {root,child,execution}=pair()
 child.behavior!.sequentialRandom={version:1,kind:'qt5Taus88',policy:'scatterXY'}
 child.behavior!.dynamics={size:{control:'pressureIn',minimum:0,jitter:0}}
 const state:SecondarySamplingState={remaining:0}
 secondaryBrushDabs(root,child,[{...point(),pressure:.8},{...point(10),pressure:.1}],state,true,undefined,execution)
 expect(state.geometry!.maxPressure).toBe(.8)
 expect(state.geometry!.previous!.pressure).toBeLessThan(.8)
 expect(state.geometry!.sequentialRandom).toBeUndefined()
})

it('191 texture role captures all five source scalars, retains END and avoids resource rescans after admission',()=>{
 const {root,child}=pair();root.version=child.version=191
 root.texture={id:`asset:${'b'.repeat(64)}`,strength:.7,periodPx:4,patternSize:{width:4,height:4},application:{mode:'height',soft:false}}
 const execution=mask190RootExecution(root,brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:0xffffffff}))!
 expect(execution.maskRole190?.version).toBe(191)
 const captured=captureLatchedRecordedPenInput(root,{pointerType:'pen',sourceTwist:271,sourceTangentialPressure:.25})
 expect(captured).toEqual({sourceTwist:271,sourceTangentialPressure:.25})
 for(const key of ['sourceSize','sourceScale','sourceAngle','sourceTwist','sourceTangentialPressure']as const){
  expect(()=>assertBrushSourceInputs(root,[{...point(),[key]:undefined}],undefined,execution)).toThrow()
  expect(()=>assertBrushSourceInputs(root,[],{...point(),[key]:undefined},execution)).toThrow()
 }
 const copied=structuredClone(execution);expect(()=>assertBrushSourceInputs(root,[point()],point(),copied)).not.toThrow()
 Object.defineProperty(root,'tip',{get:()=>{throw Error('unexpected full resource admission on hot path')}})
 expect(mask190RootExecution(root,copied)).toBe(copied)
 expect(()=>assertBrushSourceInputs(root,[point()],point(),copied)).not.toThrow()
})

it.each(['incremental','random']as const)('191 reuses existing legacy129 %s timed GIH and source clock across chunk/savepoint boundaries',mode=>{
 const root=brush129(),second=`asset:${'c'.repeat(64)}`as const;root.version=191;root.tip.animation={mode,frames:[asset129,second]}
 root.texture={id:`asset:${'b'.repeat(64)}`,strength:.7,periodPx:4,patternSize:{width:4,height:4},application:{mode:'height',soft:false}}
 const execution=mask190RootExecution(root,brushExecutionContext({version:1,sequentialSeed:17,strokeSeed:42}))!
 expect(execution.maskRole190?.needTime).toBe(true)
 expect(()=>assertBrushSourceInputs(root,[point()],undefined,execution)).toThrow()
 const inputs=[0,1,4,8].map((time,i)=>({...point(i*4),sourceTime:time}))
 expect(()=>assertBrushSourceInputs(root,inputs,inputs.at(-1),execution)).not.toThrow()
 expect(()=>assertBrushSourceInputs(root,[],point(),execution)).toThrow()
 const run=(chunk:number)=>{let state=beginBrushBehavior(inputs[0],execution);const out=[];for(let i=0;i<inputs.length;i+=chunk){for(const d of inputs.slice(i,i+chunk))out.push(...behaviorStampsForDab(root,d,state,[1,0,0]));state=structuredClone(state)}return{out,state}}
 const whole=run(4);expect(run(1)).toEqual(whole);expect(whole.out.map(s=>s.mask).every(id=>root.tip.animation!.frames.some(frame=>frame===id))).toBe(true)
 if(mode==='incremental')expect(new Set(whole.out.map(s=>s.mask)).size).toBe(2)
})
it('applies compound Scatter strength independently in both mask roles',()=>{
 const {root,child,primary,execution}=pair(),leaf={control:'pressure' as const,minimum:0,jitter:0,curve:[[0,.2],[1,.2]] as [number,number][]}
 for(const d of [root,child]){d.scatter={count:1,radius:5,scale:1,sizeJitter:0,angleJitter:0,flowJitter:0};d.behavior!.scatter={countJitter:0,bothAxes:true,placement:'xyUniform'};d.behavior!.modulations={scatter:[{control:'off',minimum:0,jitter:0,combine:{policy:'native-scatter-v1',mode:'sum',constant:5,scaling:[leaf,leaf],additive:[]}}]}}
 for(const [brush,ctx] of [[root,primary],[child,execution]] as const){const input=point(),state=beginBrushBehavior(input,ctx),stamp=behaviorStampsForDab(brush,input,state,[1,1,1])[0];expect(Math.abs(stamp.x-input.x)).toBeLessThanOrEqual(8);expect(Math.abs(stamp.y-input.y)).toBeLessThanOrEqual(8);expect(Math.abs(stamp.x-input.x)+Math.abs(stamp.y-input.y)).toBeGreaterThan(0)}
})
it('new axis-aware sequential policy matches native draw count without changing old replay',()=>{
 for(const placement of ['xyUniform','pathUniform','normalUniform','disabled'] as const){
  const {root,primary}=pair(),input=point(),behavior=root.behavior!
  behavior.sequentialRandom={version:1,kind:'qt5Taus88',policy:'scatterAxes'}
  if(placement!=='disabled'){root.scatter={count:1,radius:0,scale:1,sizeJitter:0,angleJitter:0,flowJitter:0};behavior.scatter={countJitter:0,bothAxes:placement==='xyUniform',placement}}
  const state=beginBrushBehavior(input,primary);behaviorStampsForDab(root,input,state,[1,1,1]);expect(state.sequentialRandom!.draws,placement).toBe(placement==='disabled'?0:placement==='xyUniform'?2:1)
 }
 const {root,primary}=pair(),input=point();root.behavior!.sequentialRandom={version:1,kind:'qt5Taus88',policy:'scatterXY'}
 const state=beginBrushBehavior(input,primary);behaviorStampsForDab(root,input,state,[1,1,1]);expect(state.sequentialRandom!.draws).toBe(2)
})
it('stationary195 child uses captured sourceTime in independently sampled size and replay',()=>{
 const {root,child}=pair();root.version=195;root.behavior!.timing={version:2,rate:20,hostRate:20,ignoreDistanceSpacing:false,updateSpacingBetweenDabs:false}
 child.behavior!.modulations={size:[{control:'time',period:100,periodic:true,minimum:0,jitter:0}]}
 const primary=mask190RootExecution(root,brushExecutionContext({version:1,sequentialSeed:1,strokeSeed:2}))!,execution=mask190ChildExecution(root,primary)!
 const inputs=[0,25,50,75].map(sourceTime=>({...point(0,0),sourceTime,t:sourceTime}))
 const run=(chunks:Dab[][])=>{const sampling:SecondarySamplingState={remaining:0},state=beginBrushBehavior(inputs[0],execution),emitted:Dab[]=[],sizes:number[]=[];for(const chunk of chunks)for(const dab of secondaryBrushDabs(root,child,chunk,sampling,true,undefined,execution)){emitted.push(dab);sizes.push(...behaviorStampsForDab(child,dab,state,[1,1,1]).map(s=>s.size))}return{emitted,sizes}}
 const whole=run([inputs]);expect(run(inputs.map(d=>[d]))).toEqual(whole);expect(whole.emitted.map(d=>d.sourceTime)).toEqual(inputs.map(d=>d.sourceTime));expect(new Set(whole.sizes).size).toBeGreaterThan(1)
})
it('rejects a generator channel on legacy primary input before role execution',()=>{
 const {root,primary}=pair()
 expect(()=>assertBrushSourceInputs(root,[point()],undefined,primary)).not.toThrow()
 expect(()=>assertBrushSourceInputs(root,[{...point(),generatorDiameter:0}],undefined,primary)).toThrow('Invalid generator diameter')
 expect(()=>assertBrushSourceInputs(root,[],{...point(),generatorDiameter:0},primary)).toThrow('Invalid generator diameter')
})

it('validates precise generator scale before either mask role can change state',()=>{
 const {root}=pair();root.behavior!.dual!.brush.tip.generatorSize={version:1,authoredDiameter:0}
 const primary=mask190RootExecution(root)!,base={...point(),generatorDiameter:0,generatorSourceScale:.01}
 expect(()=>assertBrushSourceInputs(root,[base],undefined,primary)).not.toThrow()
 for(const generatorSourceScale of [undefined,NaN,-1,2])expect(()=>assertBrushSourceInputs(root,[{...base,generatorSourceScale}],undefined,primary)).toThrow('Invalid generator diameter')
 const ordinary=pair()
 expect(()=>assertBrushSourceInputs(ordinary.root,[{...point(),generatorSourceScale:.5}],undefined,ordinary.primary)).toThrow('Invalid generator diameter')
})

it('rejects a generator capture policy change during a mask gesture',()=>{
 const {primary}=pair()
 const changed={...primary,maskRole190:{...primary.maskRole190!,needGenerator:!primary.maskRole190!.needGenerator}}
 expect(()=>assertSameBrushExecutionContext(primary,changed)).toThrow('execution role changed')
 expect(()=>assertSameBrushExecutionContext(primary,structuredClone(primary))).not.toThrow()
})
