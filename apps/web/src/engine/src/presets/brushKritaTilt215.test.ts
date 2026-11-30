import {expect,it} from 'vitest'
import {beginBrushBehavior,brushDynamicValue} from './brushBehavior'
import type {Dab,BrushDynamic} from '@grafetto/shared'
const dab:Dab={x:0,y:0,size:10,pressure:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0}
it('uses native symmetric sixty-degree axes and preserves legacy tilt interpretation',()=>{
 const value=(control:BrushDynamic['control'],x:number,y:number)=>brushDynamicValue({control,minimum:0,jitter:0},{...dab,tiltX:x,tiltY:y},beginBrushBehavior(dab),0)
 for(const axis of ['kritaTiltX','kritaTiltY'] as const)for(const a of [-90,-60,-30,0,30,60,90])expect(value(axis,a,a)).toBeCloseTo(Math.max(0,1-Math.abs(a)/60))
 expect(value('kritaTiltX',30,60)).toBe(.5);expect(value('kritaTiltY',30,60)).toBe(0)
 expect(value('tiltX',0,0)).toBe(.5);expect(value('tiltY',30,-30)).toBeCloseTo(1/3)
})

it('applies the two axis responses to emitted opacity and flow',async()=>{
 const {DIGITAL_BRUSHES}=await import('./digitalBrushPresets')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const brush={...DIGITAL_BRUSHES[0],version:215,flowByPressure:[[0,1],[1,1]] as [number,number][],behavior:{version:2 as const,modulations:{opacity:[{control:'kritaTiltX' as const,minimum:0,jitter:0}],flow:[{control:'kritaTiltY' as const,minimum:0,jitter:0}]}}}
 const input={...dab,tiltX:30,tiltY:-15}
 const stamp=behaviorStampsForDab(brush,input,beginBrushBehavior(input),[1,1,1])[0]
 expect(stamp.opacityScale).toBeCloseTo(.5);expect(stamp.flowScale).toBeCloseTo(.75)
})

it('propagates size axis tilt into both stamp diameter and sampling distance',async()=>{
 const {DIGITAL_BRUSHES}=await import('./digitalBrushPresets')
 const {behaviorStampsForDab,brushSourceSpacingAxes}=await import('./brushBehavior')
 const profile={mode:'diameter' as const,coefficient:.2,isotropic:true}
 const brush={...DIGITAL_BRUSHES[0],version:215,tip:{...DIGITAL_BRUSHES[0].tip,aspect:1,angle:0,rotation:'fixed' as const},scatter:undefined,behavior:{version:2 as const,modulations:{size:[{control:'kritaTiltX' as const,minimum:0,jitter:0}]}}}
 const values=(tiltX:number)=>{const input={...dab,tiltX};return {stamp:behaviorStampsForDab(brush,input,beginBrushBehavior(input),[1,1,1])[0],axes:brushSourceSpacingAxes(brush,input,beginBrushBehavior(input),profile,1,0)}}
 const vertical=values(0),tilted=values(30)
 expect(tilted.stamp.size).toBeCloseTo(vertical.stamp.size/2)
 expect(tilted.axes.x).toBeCloseTo(vertical.axes.x/2)
})

it('applies axis response to ratio, spacing and mirroring',async()=>{
 const {DIGITAL_BRUSHES}=await import('./digitalBrushPresets')
 const {behaviorStampsForDab,brushSourceSpacingAxes}=await import('./brushBehavior')
 const axis={control:'kritaTiltX' as const,minimum:0,jitter:0}
 const base={...DIGITAL_BRUSHES[0],version:215,tip:{...DIGITAL_BRUSHES[0].tip,aspect:1,angle:0,rotation:'fixed' as const},scatter:undefined}
 const stamp=(tiltX:number,behavior:any)=>{const d={...dab,tiltX};return behaviorStampsForDab({...base,behavior},d,beginBrushBehavior(d),[1,1,1])[0]}
 const ratio={version:2 as const,modulations:{roundness:[axis]}}
 expect(stamp(30,ratio).size).toBeCloseTo(stamp(0,ratio).size/2)
 expect(stamp(30,ratio).aspect).toBeCloseTo(stamp(0,ratio).aspect*2)
 const mirror={version:2 as const,mirror:{horizontal:true,vertical:false,value:1,dynamics:[axis]}}
 expect(stamp(0,mirror).flipX).toBe(-1);expect(stamp(45,mirror).flipX).toBe(1)
 const brush={...base,behavior:{version:2 as const}},spacing={mode:'diameter' as const,coefficient:.2,isotropic:true,dynamics:[axis]}
 const step=(tiltX:number)=>{const d={...dab,tiltX};return brushSourceSpacingAxes(brush,d,beginBrushBehavior(d),spacing,1,0).x}
 expect(step(30)).toBeCloseTo(step(0)/2)
})

it('uses axis tilt to scale deterministic scatter displacement',async()=>{
 const {DIGITAL_BRUSHES}=await import('./digitalBrushPresets')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const brush={...DIGITAL_BRUSHES[0],version:215,scatter:{count:1,radius:.7,scale:1,sizeJitter:0,angleJitter:0,flowJitter:0},behavior:{version:2 as const,scatter:{placement:'xyUniform' as const,bothAxes:true,countJitter:0},modulations:{scatter:[{control:'kritaTiltX' as const,minimum:0,jitter:0}]}}}
 const stamp=(tiltX:number)=>{const d={...dab,x:30,y:40,tiltX};return behaviorStampsForDab(brush,d,beginBrushBehavior(d),[1,1,1])[0]}
 const a=stamp(0),b=stamp(30),c=stamp(60)
 expect(Math.hypot(a.x-30,a.y-40)).toBeGreaterThan(0)
 expect(b.x-30).toBeCloseTo((a.x-30)/2);expect(b.y-40).toBeCloseTo((a.y-40)/2)
 expect(c.x).toBe(30);expect(c.y).toBe(40)
})

it('applies axis tilt to standard generator softness before mask rendering',async()=>{
 const {DIGITAL_BRUSHES}=await import('./digitalBrushPresets')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const brush={...DIGITAL_BRUSHES[0],version:215,tip:{kind:'procedural' as const,hardness:1,aspect:1,angle:0,rotation:'fixed' as const,profile:{kind:'standard' as const,shape:'ellipse' as const,horizontalFade:1,verticalFade:1,antialias:false}},behavior:{version:2 as const,softness:.8,modulations:{softness:[{control:'kritaTiltY' as const,minimum:0,jitter:0}]}}}
 const softness=(tiltY:number)=>{const d={...dab,tiltY};return behaviorStampsForDab(brush,d,beginBrushBehavior(d),[1,1,1])[0].softnessScale}
 expect(softness(0)).toBeCloseTo(.8);expect(softness(-30)).toBeCloseTo(.4);expect(softness(60)).toBe(0)
})

it('applies axis tilt to native alpha threshold strength',async()=>{
 const {DIGITAL_BRUSHES}=await import('./digitalBrushPresets')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const {brushAlphaThreshold,brushAlphaThresholdValue}=await import('./brushAlphaThreshold')
 const threshold={value:1,softness:0},brush={...DIGITAL_BRUSHES[0],version:215,tip:{...DIGITAL_BRUSHES[0].tip,alphaThreshold:threshold},behavior:{version:2 as const,modulations:{sharpness:[{control:'kritaTiltY' as const,minimum:0,jitter:0}]}}}
 const result=(tiltY:number)=>{const d={...dab,tiltY},stamp=behaviorStampsForDab(brush,d,beginBrushBehavior(d),[1,1,1])[0];return brushAlphaThreshold(.5,{...threshold,value:brushAlphaThresholdValue(threshold,stamp.sharpnessScale)})}
 expect(result(0)).toBe(1);expect(result(60)).toBe(0)
})

it('applies the axis sensor before native scaling rotation',async()=>{
 const {brushRotationOffset}=await import('./brushBehavior')
 const composition={strength:1,additive:[],scaling:[{control:'kritaTiltX' as const,minimum:0,jitter:0}]}
 const angle=(tiltX:number)=>{const d={...dab,tiltX};return brushRotationOffset(composition,d,beginBrushBehavior(d))}
 expect(angle(0)).toBeCloseTo(-2*Math.PI);expect(angle(30)).toBeCloseTo(-Math.PI);expect(angle(60)).toBeCloseTo(0)
})

it('applies axis tilt to HSV color adjustment on the emitted stamp',async()=>{
 const {DIGITAL_BRUSHES}=await import('./digitalBrushPresets')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const brush={...DIGITAL_BRUSHES[0],version:215,behavior:{version:2 as const,colorAdjustment:{saturation:{control:'kritaTiltX' as const,minimum:0,jitter:0}}}}
 const color=(tiltX:number)=>{const d={...dab,tiltX};return behaviorStampsForDab(brush,d,beginBrushBehavior(d),[.8,.2,.1])[0].color}
 const saturated=color(0),neutral=color(30),gray=color(60)
 expect(saturated[0]-saturated[2]).toBeGreaterThan(neutral[0]-neutral[2]);expect(gray[0]).toBeCloseTo(gray[1]);expect(gray[1]).toBeCloseTo(gray[2])
})

it('keeps Deform constructor spacing independent of axis-driven Size',async()=>{
 const {deform160,dab160}=await import('../../../../../../packages/shared/src/deformTimer160.testFixture')
 const {behaviorStampsForDab,brushSourceSpacingAxes}=await import('./brushBehavior')
 const brush=deform160();brush.version=215;delete brush.deform!.sourcePolicy;delete brush.behavior!.timing;brush.behavior!.modulations={size:[{control:'kritaTiltY',minimum:0,jitter:0}]}
 const input=dab160(),profile=brush.behavior!.spacing!,at=(tiltY:number)=>{const d={...input,tiltY};return{stamp:behaviorStampsForDab(brush,d,beginBrushBehavior(d),[1,1,1])[0],step:brushSourceSpacingAxes(brush,d,beginBrushBehavior(d),profile,1,0,80).x}}
 const a=at(0),b=at(30);expect(b.stamp.size).toBeCloseTo(a.stamp.size/2);expect(b.step).toBe(a.step)
})

it('applies tilt to the stamp texture-strength factor',async()=>{
 const {DIGITAL_BRUSHES}=await import('./digitalBrushPresets')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const brush={...DIGITAL_BRUSHES[0],version:215,behavior:{version:2 as const,modulations:{grainDepth:[{control:'kritaTiltY' as const,minimum:0,jitter:0}]}}}
 const strength=(tiltY:number)=>{const d={...dab,tiltY};return behaviorStampsForDab(brush,d,beginBrushBehavior(d),[1,1,1])[0].grainDepth}
 expect(strength(0)).toBe(1);expect(strength(30)).toBe(.5);expect(strength(-60)).toBe(0)
})

it('applies axis tilt to Curve path line width',async()=>{
 const {curve167,dab167}=await import('../../../../../../packages/shared/src/curveHostTimer167.testFixture')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const brush=curve167();brush.version=215;delete brush.behavior!.timing;brush.curveTrace!.connect=true;brush.curveTrace!.dynamics={width:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 const width=(tiltX:number)=>{const first={...dab167(0,0),tiltX},second={...dab167(10,10),tiltX},state=beginBrushBehavior(first);behaviorStampsForDab(brush,first,state,[1,1,1]);return behaviorStampsForDab(brush,second,state,[1,1,1])[0].size}
 expect(width(30)).toBeCloseTo(width(0)/2)
})

it('applies axis tilt to Hatching separation and thickness',async()=>{
 const {DIGITAL_BRUSHES}=await import('./digitalBrushPresets')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const axis={control:'kritaTiltX' as const,minimum:0,jitter:0}
 const brush={...DIGITAL_BRUSHES[0],version:215,hatching:{version:1 as const,angle:0,separation:8,thickness:8,origin:[0,0] as [number,number],style:'none' as const,intervals:4,antialias:true,subpixel:true,dynamics:{separation:[axis],thickness:[axis]}},behavior:{version:2 as const}}
 const hatch=(tiltX:number)=>{const d={...dab,tiltX};return behaviorStampsForDab(brush,d,beginBrushBehavior(d),[1,1,1])[0].hatching!}
 expect(hatch(0).separation).toBe(2);expect(hatch(30).separation).toBe(8);expect(hatch(0).thickness).toBe(8);expect(hatch(30).thickness).toBe(4)
})

it('routes axis strength into the texture clip of a Hatching stamp',async()=>{
 const {DIGITAL_BRUSHES}=await import('./digitalBrushPresets')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const brush={...DIGITAL_BRUSHES[0],version:215,hatching:{version:1 as const,angle:0,separation:8,thickness:4,origin:[0,0] as [number,number],style:'none' as const,intervals:4,antialias:true,subpixel:true},behavior:{version:2 as const,modulations:{grainDepth:[{control:'kritaTiltY' as const,minimum:0,jitter:0}]}}}
 const stamp=(tiltY:number)=>{const d={...dab,tiltY};return behaviorStampsForDab(brush,d,beginBrushBehavior(d),[1,1,1])[0]}
 expect(stamp(0).grainDepth).toBe(1);expect(stamp(30).grainDepth).toBe(.5);expect(stamp(30).hatching).toEqual(stamp(0).hatching)
})

it('uses Krita elevation normalization for both degree axes while preserving legacy records',async()=>{
 const {sourceSensorValue}=await import('./sourceSensors')
 const native=(xTilt:number,yTilt:number)=>sourceSensorValue({id:'tiltElevation'},{pressure:1,maxPressure:1,tangentialPressure:0,speed:0,drawingAngle:0,lockedDrawingAngle:0,rotation:0,xTilt,yTilt,tiltDirectionOffset:0,perspective:1,time:0,dabSequence:0,distance:0,hover:false})
 const actual=(control:'kritaTiltElevation'|'tiltElevation',x:number,y:number)=>{const d={...dab,tiltX:x,tiltY:y};return brushDynamicValue({control,minimum:0,jitter:0},d,beginBrushBehavior(d),0)}
 for(const [x,y] of [[0,0],[30,0],[-30,30],[60,0],[60,60],[-90,15]])expect(actual('kritaTiltElevation',x,y)).toBeCloseTo(native(x,y),12)
 expect(actual('kritaTiltElevation',60,0)).toBe(0);expect(actual('tiltElevation',60,0)).toBeCloseTo(1/3)
})

it('applies axis size to fixed Bristle hair trajectories',async()=>{
 const {bristle135,dab135}=await import('../../../../../../packages/shared/src/bristleWash135.testFixture')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const brush=bristle135();brush.version=215;brush.behavior!.rendering!.accumulation='directOver';brush.behavior!.modulations={size:[{control:'kritaTiltX',minimum:0,jitter:0}]};brush.bristle!.random=0
 const run=(tiltX:number)=>{const a={...dab135(0,0,1),tiltX},b={...dab135(10,10,1),tiltX},state=beginBrushBehavior(a);behaviorStampsForDab(brush,a,state,[1,1,1]);return behaviorStampsForDab(brush,b,state,[1,1,1])}
 const a=run(0),b=run(30);expect(a.length).toBe(2);expect(b[1].y+3).toBeCloseTo((a[1].y+3)/2)
})

it('replays initialized Bristle population from captured source size under tilt',async()=>{
 const {bristle141,dab141}=await import('../../../../../../packages/shared/src/bristleInitialization141.testFixture')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const brush=bristle141();brush.version=215;brush.behavior!.modulations={size:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 const replay=()=>{const first={...dab141(0,0,1),sourceSize:4,tiltX:30},last={...dab141(8,10,1),sourceSize:4,tiltX:30},state=beginBrushBehavior(first);behaviorStampsForDab(brush,first,state,[1,1,1]);return{out:behaviorStampsForDab(brush,last,state,[1,1,1]),state}}
 const a=replay(),b=replay();expect(a.out.length).toBeGreaterThan(0);expect(a).toEqual(b);expect(a.state.bristle!.initialization!.side).toBe(4)
})

it('evaluates Krita axis input inside a combined pressure sensor response',()=>{
 const d={...dab,pressure:.25,tiltX:30},axis={control:'kritaTiltX' as const,minimum:0,jitter:0},pressure={control:'pressure' as const,minimum:0,jitter:0}
 const sensor={control:'off' as const,minimum:0,jitter:0,combine:{mode:'max' as const,scaling:[axis,pressure],additive:[]}}
 expect(brushDynamicValue(sensor,d,beginBrushBehavior(d),0)).toBe(.5)
})

it('replays newly named and historical tilt controls with their respective 194 semantics',async()=>{
 const {packDabs,unpackDabs}=await import('../../../../../../packages/shared/src/dabCodec')
 const {usesNativeSketchSpray}=await import('./nativeBrushFeatures')
 const {sprayRectangle155}=await import('../../../../../../packages/shared/src/brushSprayRectangle155.testFixture')
 const d=sprayRectangle155();d.version=194;d.spray!.composite='normal';expect(usesNativeSketchSpray(d)).toBe(true)
 const packets=[{...dab,tiltX:0},{...dab,x:4,tiltX:30},{...dab,x:8,tiltX:60}],roundtrip=unpackDabs(packDabs(packets))
 const evaluate=(control:'kritaTiltX'|'tiltX',list:typeof packets)=>list.map(p=>brushDynamicValue({control,minimum:0,jitter:0},p,beginBrushBehavior(p),0))
 expect(evaluate('kritaTiltX',roundtrip)).toEqual([1,.5,0]);expect(evaluate('tiltX',roundtrip)).toEqual([.5,2/3,5/6]);expect(evaluate('kritaTiltX',roundtrip)).toEqual(evaluate('kritaTiltX',packets))
})

it('replays native Spray194 generated stamps through packed tilt dabs',async()=>{
 const {packDabs,unpackDabs}=await import('../../../../../../packages/shared/src/dabCodec')
 const {sprayRectangle155}=await import('../../../../../../packages/shared/src/brushSprayRectangle155.testFixture')
 const {mask190RootExecution}=await import('./independentMask190')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const b=sprayRectangle155();b.version=194;b.spray!.composite='normal';b.behavior!.modulations={size:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 const e=mask190RootExecution(b,{brushRandom:{version:1,sequentialSeed:1,strokeSeed:2}})!
 const inputs=[0,30,60].map((tiltX,i)=>({...dab,x:i*10,tiltX,sourceSize:10,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5,normalizedSpeed:0,t:i}))
 const run=(packets:typeof inputs)=>{const state=beginBrushBehavior(packets[0],e);return packets.flatMap(p=>behaviorStampsForDab(b,p,state,[1,0,0]))}
 const direct=run(inputs),replayed=run(unpackDabs(packDabs(inputs)) as typeof inputs);expect(direct.length).toBeGreaterThan(0);expect(replayed).toEqual(direct)
})

it('applies native tilt to Smudge foreground-rate factors',async()=>{
 const {resolveColorSmudgeRate}=await import('./colorSmudge')
 const controls=[{control:'kritaTiltX' as const,minimum:0,jitter:0}]
 const rate=(tiltX:number)=>{const d={...dab,tiltX};return resolveColorSmudgeRate(.8,controls,(c)=>brushDynamicValue(c,d,beginBrushBehavior(d),0))}
 expect(rate(0)).toBeCloseTo(.8);expect(rate(30)).toBeCloseTo(.4);expect(rate(60)).toBe(0)
})

it('retains Filter192 renderer and its immutable legacy input law',async()=>{
 const {filter192}=await import('../../../../../../packages/shared/src/filterMask192.testFixture')
 const {usesNativeFilterMask}=await import('./nativeBrushFeatures')
 const {packDabs,unpackDabs}=await import('../../../../../../packages/shared/src/dabCodec')
 const brush=filter192();brush.behavior!.modulations={size:[{control:'kritaTiltElevation',minimum:0,jitter:0}]};expect(usesNativeFilterMask(brush)).toBe(true)
 const input={...dab,tiltX:60},roundtrip=unpackDabs(packDabs([input]))[0]
 expect(brushDynamicValue(brush.behavior!.modulations!.size![0],roundtrip,beginBrushBehavior(roundtrip),0)).toBe(0)
 expect(brushDynamicValue({control:'tiltElevation',minimum:0,jitter:0},roundtrip,beginBrushBehavior(roundtrip),0)).toBeCloseTo(1/3)
})

it('retains ordinary captured Clone source and axis-sensitive stamp size on replay',async()=>{
 const {spray133}=await import('../../../../../../packages/shared/src/sprayWash133.testFixture')
 const {packDabs,unpackDabs}=await import('../../../../../../packages/shared/src/dabCodec')
 const {assertBrushExecutionContext,brushExecutionContext}=await import('./brushExecutionContext')
 const {behaviorStampsForDab}=await import('./brushBehavior')
 const brush=spray133();delete brush.spray;brush.version=215;brush.clone={version:1,moveSourcePoint:true};brush.behavior!.rendering!.accumulation='directOver';brush.behavior!.modulations={size:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 const execution=brushExecutionContext(undefined,{version:1,clone:{x:3,y:4,offsetX:-2,offsetY:1}});expect(()=>assertBrushExecutionContext(brush,execution)).not.toThrow()
 const inputs=[0,30].map((tiltX,i)=>({...dab,x:i*10,tiltX})),run=(list:typeof inputs)=>list.map(p=>behaviorStampsForDab(brush,p,beginBrushBehavior(p,execution),[1,0,0])[0])
 const direct=run(inputs);expect(direct[1].size).toBeCloseTo(direct[0].size/2);expect(run(unpackDabs(packDabs(inputs)) as typeof inputs)).toEqual(direct)
})

it('keeps Clone projection source requirements with new axis sensor names',async()=>{
 const {spray133}=await import('../../../../../../packages/shared/src/sprayWash133.testFixture')
 const {assertBrushExecutionContext,brushExecutionContext}=await import('./brushExecutionContext')
 const brush=spray133();delete brush.spray;brush.version=149;brush.clone={version:1,moveSourcePoint:true,source:'projectionCanvas',sourcePolicy:'canonical-begin-v1'};brush.behavior!.rendering!.accumulation='directOver';brush.behavior!.modulations={size:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 const clone={x:3,y:4,offsetX:-2,offsetY:1}
 expect(()=>assertBrushExecutionContext(brush,brushExecutionContext(undefined,{version:1,clone}))).toThrow('projection')
 expect(()=>assertBrushExecutionContext(brush,brushExecutionContext(undefined,{version:1,clone,projection:[]}))).not.toThrow()
})

it('retains signed degree-axis input through combination and applies the limit at the size option',()=>{
 const tilted={...dab,tiltX:-90,tiltY:0,pressure:.75},state=beginBrushBehavior(tilted)
 const axis={control:'kritaXTiltDegrees' as const,minimum:0,jitter:0}
 const pressure={control:'pressure' as const,minimum:0,jitter:0}
 expect(brushDynamicValue({...axis,combine:{mode:'sum',scaling:[axis,pressure],additive:[]}},tilted,state,0)).toBe(.25)
 expect(brushDynamicValue(axis,tilted,state,0)).toBe(0)
 // strength=.5, sensor=.5 => (1-.5)/2 + .5*clamp(.5*.5) = .375.
 for(const target of ['saturation','value'] as const){
  expect(brushDynamicValue({...axis,strength:.5},{...tilted,tiltX:30},state,0,undefined,target)).toBe(.375)
  expect(brushDynamicValue({...axis,strength:.5},tilted,state,0,undefined,target)).toBe(.25)
 }
 expect(brushDynamicValue({...axis,strength:.25},tilted,state,0,undefined,'hue')).toBe(.25)
 expect(brushDynamicValue({...axis,curve:{kind:'uniform',samples:[.25,1],preserveInputSign:true}},tilted,state,0,undefined,'scaling')).toBe(-.25)
 expect(brushDynamicValue({...axis,control:'kritaDeclination'},tilted,state,0)).toBe(0)
})
