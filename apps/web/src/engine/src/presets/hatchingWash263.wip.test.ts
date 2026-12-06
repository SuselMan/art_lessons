import {secondaryBrushDabs} from './brushBehavior'
import {assertBrushExecutionContext,assertBrushSourceInputs,assertSameBrushExecutionContext} from './brushExecutionContext'
import {assertRecordedPen188Brush,captureLatchedRecordedPenInput} from './recordedPen188'
import{it,expect,vi}from'vitest'
import{scatterLibrary148}from'../../../../../../packages/shared/src/sensorScatter148.testFixture'
import{isBrushLibrary,validateHatchingMask265Child,resolveStationary195Role,hasHatchingTimedWash195Scope,hasBrushSourceInputs,brushRequiresSourceInputs}from'@grafetto/shared'
import{hasHatchingOpaqueWash263Scope,hasHatchingMaskWash265Candidate,hasHatchingNoisyWash266Candidate,hasHatchingTextureWash267Candidate}from'../../../../../../packages/shared/src/brushHatching'
import{BrushPainter,type BrushContext}from'../dabs/BrushPainter'
import{MockGL}from'../../testing/mockGL'
import type{ILayerBuffer}from'../buffers/ILayerBuffer'
import type{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import type{BehaviorScratch}from'../dabs/BrushBehaviorPainter'
import type{PencilPreset}from'./pencilPresets'
import{DabSystem}from'../dabs/DabSystem'
import{shapingForDigitalBrush}from'./digitalBrushPresets'
import{mask190RootExecution,mask190ChildExecution}from'./independentMask190'
import{hatchingMask265Binding,assertHatchingMask265Child,prepareHatchingMask265Capability,prepareLoadedHatchingMask265,requireHatchingMask265Child}from'./hatchingMask265'
import{installBrushPixels}from'./importedBrushes'
import{prepareLoadedHatchingTextureWash267}from'./hatchingTextureWash267'
import{hatchingWash263Binding}from'./hatchingWash263'

it('admits texture Wash only with a valid library asset',()=>{
 const library=scatterLibrary148(),b=library.brushes[0].descriptor
 b.version=263;delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.hatching={version:1,angle:0,separation:8,thickness:2,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true,opaqueBackground:true}
 b.behavior!.rendering={mode:'buildUp',accumulation:'alphaDarken',blendMode:'normal',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}
 const texture={id:`asset:${'c'.repeat(64)}`,periodPx:8,strength:.5,application:{mode:'overlay',soft:false},patternSize:{width:4,height:4},offset:{x:0,y:0,randomX:false,randomY:false}}
 const candidate={...b,version:267,texture}
 expect(hasHatchingTextureWash267Candidate(candidate)).toBe(true)
 const signature=hatchingWash263Binding(candidate as typeof b,false)
 expect(()=>hatchingWash263Binding(candidate as typeof b,false,signature)).not.toThrow()
 expect(()=>hatchingWash263Binding({...candidate,texture:{...texture,strength:.7}} as typeof b,false,signature)).toThrow('descriptor changed')
 const erased={...candidate,behavior:{...candidate.behavior!,erase:true}}
 expect(hasHatchingTextureWash267Candidate(erased)).toBe(true)
 const eraseSignature=hatchingWash263Binding(erased as typeof b,true)
 expect(()=>hatchingWash263Binding(erased as typeof b,true,eraseSignature)).not.toThrow()
 expect(()=>hatchingWash263Binding(erased as typeof b,false,eraseSignature)).toThrow('descriptor changed')
 expect(hatchingWash263Binding(candidate as typeof b,true)).not.toBe(signature)
 expect(()=>prepareLoadedHatchingTextureWash267(candidate as typeof b)).toThrow('asset unavailable')
 installBrushPixels(texture.id,new Uint8Array(64))
 expect(()=>prepareLoadedHatchingTextureWash267(candidate as typeof b)).not.toThrow()
 const eraseId=`asset:${'d'.repeat(64)}`,withErase={...candidate,texture:{...texture,eraseId}}
 expect(hasHatchingTextureWash267Candidate(withErase)).toBe(true)
 expect(()=>prepareLoadedHatchingTextureWash267(withErase as typeof b)).toThrow('asset unavailable')
 installBrushPixels(eraseId,new Uint8Array(16))
 expect(()=>prepareLoadedHatchingTextureWash267(withErase as typeof b)).toThrow('erase dimensions')
 expect(()=>prepareLoadedHatchingTextureWash267({...candidate,texture:{...texture,patternSize:{width:9,height:4}}} as typeof b)).toThrow('pattern dimensions')
 const painter=new BrushPainter({} as BrushContext)
 expect(()=>painter.paint({} as ILayerBuffer,[],{} as PencilPreset,{brush:{...candidate,texture:{...texture,patternSize:{width:9,height:4}}} as typeof b,pressure:{size:false,opacity:false}},[0,0,0],{} as BehaviorScratch,undefined)).toThrow('pattern dimensions')
 expect(isBrushLibrary({...library,brushes:[{...library.brushes[0],descriptor:candidate}]})).toBe(false)
 expect(isBrushLibrary({...library,assets:[...library.assets,{id:texture.id,size:8,file:texture.id.slice(6)+'.bin'}],brushes:[{...library.brushes[0],descriptor:candidate}]})).toBe(true)
 for(const bad of [{...texture,id:'bogus'},{...texture,periodPx:Infinity},{...texture,application:{mode:'unknown',soft:false}},{...texture,patternSize:{width:0,height:4}},{...texture,offset:{...texture.offset,randomX:null}}])expect(hasHatchingTextureWash267Candidate({...candidate,texture:bad})).toBe(false)
})

it('requires captured allocation inputs only when native hatching geometry is present',()=>{
 const b=scatterLibrary148().brushes[0].descriptor;b.version=263;delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.hatching={version:1,angle:0,separation:8,thickness:2,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true,opaqueBackground:true}
 const dab={x:0,y:0,size:12,pressure:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0}
 expect(brushRequiresSourceInputs(b)).toBe(false)
 b.hatching.nativeGeometry={version:1,width:12,height:12,brushScale:1}
 expect(brushRequiresSourceInputs(b)).toBe(true)
 expect(hasBrushSourceInputs(b,[dab])).toBe(false)
 expect(hasBrushSourceInputs(b,[{...dab,sourceSize:12,sourceScale:.5}])).toBe(true)
 expect(hasBrushSourceInputs(b,[{...dab,sourceSize:12,sourceScale:2}])).toBe(false)
})

it('admits only the versioned noisy Wash scope',()=>{
 const library=scatterLibrary148(),b=library.brushes[0].descriptor;b.version=266;delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.tip={...b.tip,kind:'procedural',profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false},autoNoise:{version:1,density:.5,randomness:.25}}
 b.hatching={version:1,angle:0,separation:8,thickness:2,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true,opaqueBackground:true};b.behavior!.rendering!.accumulation='alphaDarken'
 expect(hasHatchingNoisyWash266Candidate(b)).toBe(true);expect(hasHatchingOpaqueWash263Scope(b)).toBe(false);expect(isBrushLibrary(library)).toBe(true)
 expect(hasHatchingNoisyWash266Candidate({...b,tip:{...b.tip,autoNoise:{...b.tip.autoNoise,randomness:NaN}}})).toBe(false)
 expect(hasHatchingNoisyWash266Candidate({...b,behavior:{...b.behavior,erase:true}})).toBe(true)
 const source={version:1 as const,background:[255,255,255,255] as [number,number,number,number]}
 const seeds={version:1 as const,strokeSeed:17,sequentialSeed:42}
 expect(()=>assertBrushExecutionContext(b,{brushSource:source})).toThrow(/gesture context/)
 expect(()=>assertBrushExecutionContext(b,{brushRandom:seeds})).toThrow(/background/)
 expect(()=>assertBrushExecutionContext(b,{brushRandom:seeds,brushSource:source})).not.toThrow()
 expect(()=>assertSameBrushExecutionContext({brushRandom:seeds,brushSource:source},{brushRandom:{...seeds,strokeSeed:18},brushSource:source})).toThrow(/changed/)
})

it('uses varying-pigment feedback for an opaque hatching Wash',()=>{
 const library=scatterLibrary148(),b=library.brushes[0].descriptor;b.version=263;delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.hatching={version:1,angle:0,separation:8,thickness:2,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true,opaqueBackground:true};b.behavior!.rendering!.accumulation='alphaDarken'
 expect(hasHatchingOpaqueWash263Scope(b)).toBe(true);expect(isBrushLibrary(library)).toBe(true);expect(hasHatchingOpaqueWash263Scope({...b,hatching:{...b.hatching,opaqueBackground:undefined}})).toBe(true)
 expect(hasHatchingOpaqueWash263Scope({...b,spacing:NaN})).toBe(false)
 expect(hasHatchingOpaqueWash263Scope({...b,tip:{...b.tip,kind:'bogus'}})).toBe(false)
 expect(hasHatchingOpaqueWash263Scope({...b,behavior:{...b.behavior,modulations:'bogus'}})).toBe(false)
 expect(hasHatchingOpaqueWash263Scope({...b,behavior:{...b.behavior,speedInput:null}})).toBe(false)
 expect(hasHatchingOpaqueWash263Scope({...b,behavior:{...b.behavior,spacing:null}})).toBe(false)
 const procedural=structuredClone(b);procedural.tip={...procedural.tip,kind:'procedural',profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}}
 expect(hasHatchingOpaqueWash263Scope(procedural)).toBe(true);expect(isBrushLibrary({...library,brushes:[{...library.brushes[0],descriptor:procedural}]})).toBe(true)
 const masked=structuredClone(procedural),child=structuredClone(procedural);child.version=190;delete child.hatching;masked.version=265;masked.behavior!.dual={brush:child,sampling:'independent',blendMode:'multiply'}
 expect(hasHatchingMaskWash265Candidate(masked)).toBe(true);expect(hasHatchingMaskWash265Candidate({...masked,behavior:{...masked.behavior,dual:{...masked.behavior!.dual,brush:{...child,version:27}}}})).toBe(false)
 const maskedBinding=hatchingWash263Binding(masked,false);expect(()=>hatchingWash263Binding(masked,false,maskedBinding)).not.toThrow()
 expect(validateHatchingMask265Child(masked,library.assets)).toBe(true);expect(isBrushLibrary({...library,brushes:[{...library.brushes[0],descriptor:masked}]})).toBe(true);for(const bad of [{...masked,behavior:{...masked.behavior,dual:{...masked.behavior!.dual,brush:{...child,version:27}}}},{...masked,behavior:{...masked.behavior,dual:{...masked.behavior!.dual,sampling:'joint'}}},{...masked,behavior:{...masked.behavior,speedInput:null}},{...masked,tip:{...masked.tip,kind:'round'}}])expect(isBrushLibrary({...library,brushes:[{...library.brushes[0],descriptor:bad}]})).toBe(false)
 const capability=prepareHatchingMask265Capability(masked,library.assets,false);requireHatchingMask265Child(capability,child)
 const rootExecution=mask190RootExecution(masked),childExecution=mask190ChildExecution(masked,rootExecution);expect(rootExecution!.maskRole190!.version).toBe(265);expect(()=>assertBrushExecutionContext(masked,{...rootExecution,brushRandom:{version:1,sequentialSeed:123,strokeSeed:456}})).toThrow('captured background');expect(()=>assertBrushExecutionContext(masked,{...rootExecution,brushRandom:{version:1,sequentialSeed:123,strokeSeed:456},brushSource:{version:1,background:[20,80,200,128]}})).not.toThrow();expect(childExecution!.maskRole190).toMatchObject({version:190,role:'child',rootId:masked.id,childId:child.id})
 expect(assertRecordedPen188Brush(masked)).toBe(true)
 const capturedSampler=new DabSystem({shaping:shapingForDigitalBrush(masked,{size:true,opacity:true})});capturedSampler.recordedPen188=masked;capturedSampler.captureSourceSize=true;capturedSampler.captureSourceAngle=true;capturedSampler.brushExecution=rootExecution
 const pen=captureLatchedRecordedPenInput(masked,{pointerType:'pen',sourceTwist:.2,sourceTangentialPressure:.7}),captured=capturedSampler.startStroke(1,2,.5,0,0,12,0,0,0,pen)
 expect(captured).toHaveLength(1);expect(captured[0].sourceSize).toBe(12);expect(captured[0].sourceAngle).toBeDefined();expect(captured[0].sourceTwist).toBeDefined();expect(()=>assertBrushSourceInputs(masked,captured,undefined,rootExecution)).not.toThrow()
 expect(hasBrushSourceInputs(masked,captured)).toBe(true);for(const key of ['sourceSize','sourceScale','sourceAngle'] as const)expect(hasBrushSourceInputs(masked,[{...captured[0],[key]:undefined}])).toBe(false)
 const sampled=secondaryBrushDabs(masked,child,captured,{remaining:0},true,undefined,childExecution);expect(sampled.length).toBeGreaterThan(0);expect(sampled[0].sourceSize).toBe(12);expect(()=>secondaryBrushDabs(masked,structuredClone(child),captured,{remaining:0},true,undefined,childExecution)).toThrow()
 expect(()=>requireHatchingMask265Child(capability,structuredClone(child))).toThrow()
 const timedMasked=structuredClone(masked);timedMasked.behavior!.timing={version:2,rate:2,hostRate:2,ignoreDistanceSpacing:false,updateSpacingBetweenDabs:false};expect(hasHatchingMaskWash265Candidate(timedMasked)).toBe(true);expect(isBrushLibrary({...library,brushes:[{...library.brushes[0],descriptor:timedMasked}]})).toBe(true);expect(mask190RootExecution(timedMasked)!.maskRole190!.stationary195).toEqual({family:'hatching',callback:'refreshOnly'});const timedExecution=mask190RootExecution(timedMasked)!,timer=new DabSystem({shaping:shapingForDigitalBrush(timedMasked,{size:true,opacity:true})});timer.recordedPen188=timedMasked;timer.captureSourceSize=true;timer.captureSourceAngle=true;timer.captureSourceTime=true;timer.brushExecution=timedExecution;timer.stationary195={...timedExecution.maskRole190!.stationary195!,updateSpacingBetweenDabs:false};timer.timing=timedMasked.behavior!.timing;const timedStart=timer.startStroke(1,2,.5,0,0,.5,0,0,0,pen);expect(timedStart).toHaveLength(1);expect(timedStart[0].sourceSize).toBe(.5);expect([...timer.continueTimedStroke(1,2,.5,0,0,.5,0,0,500,'hold',pen)]).toEqual([])
 expect(()=>hatchingWash263Binding(timedMasked,false)).not.toThrow()
 const originalTip=child.tip,assetId=('asset:'+'a'.repeat(64)) as `asset:${string}`;child.tip={...child.tip,kind:'bitmap',mask:assetId};delete child.tip.profile
 expect(validateHatchingMask265Child(masked,library.assets)).toBe(false)
 expect(validateHatchingMask265Child(masked,[...library.assets,{id:assetId,size:8,file:assetId.slice(6)+'.bin'}])).toBe(true)
 expect(()=>prepareLoadedHatchingMask265(masked,false)).toThrow('asset unavailable');installBrushPixels(assetId,new Uint8Array(64));requireHatchingMask265Child(prepareLoadedHatchingMask265(masked,false),child);child.tip=originalTip
 const originalAspect=child.tip.aspect;child.tip.aspect=-1;expect(validateHatchingMask265Child(masked,library.assets)).toBe(false);child.tip.aspect=originalAspect
 expect(hasHatchingMaskWash265Candidate({...masked,behavior:{...masked.behavior,dual:{...masked.behavior!.dual,sizePolicy:null}}})).toBe(false)
 const maskSignature=hatchingMask265Binding(masked,false);assertHatchingMask265Child(masked,child,maskSignature)
 expect(()=>assertHatchingMask265Child(masked,structuredClone(child),maskSignature)).toThrow()
 const childOpacity=child.opacity;child.opacity=.2;expect(()=>assertHatchingMask265Child(masked,child,maskSignature)).toThrow();expect(()=>requireHatchingMask265Child(capability,child)).toThrow();expect(()=>mask190ChildExecution(masked,rootExecution)).toThrow();child.opacity=childOpacity
 expect(hatchingMask265Binding({...masked,behavior:{...masked.behavior,dual:{...masked.behavior!.dual}}},false,maskSignature)).toBe(maskSignature)
 child.version=27;expect(()=>assertHatchingMask265Child(masked,child,maskSignature)).toThrow();child.version=190
 expect(()=>hatchingMask265Binding(masked,true)).toThrow()
 for(const opaque of [false,true]){
  const timed=structuredClone(procedural);timed.version=195;if(!opaque)delete timed.hatching!.opaqueBackground;timed.behavior!.timing={version:2,rate:2,hostRate:2,ignoreDistanceSpacing:false,updateSpacingBetweenDabs:false}
  const role=resolveStationary195Role(timed)!;expect(hasHatchingTimedWash195Scope(timed)).toBe(true);expect(role).toEqual({family:'hatching',callback:'refreshOnly'});expect(isBrushLibrary({...library,brushes:[{...library.brushes[0],descriptor:timed}]})).toBe(true)
  const sampler=new DabSystem({shaping:shapingForDigitalBrush(timed,{size:true,opacity:true})}),pen={sourceTwist:0,sourceTangentialPressure:.5};sampler.recordedPen188=timed;sampler.captureSourceSize=true;sampler.captureSourceTime=true;sampler.captureSourceAngle=true;sampler.brushExecution=mask190RootExecution(timed,{brushRandom:{version:1,sequentialSeed:123,strokeSeed:456},...(opaque?{brushSource:{version:1,background:[20,80,200,128]}}:{})});sampler.stationary195={...role,updateSpacingBetweenDabs:false};sampler.timing=timed.behavior!.timing
  expect(sampler.startStroke(20,20,1,0,0,16,0,0,0,pen)).toHaveLength(1);expect([100,200,300,400,500].flatMap(t=>[...sampler.continueTimedStroke(20,20,1,0,0,16,0,0,t,'hold',pen)])).toEqual([])
 }
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),p=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1}as unknown as BrushContext),buffer=()=>({width:64,height:64,texture:{},beginDraw(){},beginReplaceDraw(){},clear(){},endDraw(){},copyRegionInto:vi.fn()}as unknown as AccumulationBuffer),coverage=buffer(),target={resolveForPaint:()=>[{originX:0,originY:0,buffer:buffer(),contentRect:null}],markContentPainted:vi.fn()}as unknown as ILayerBuffer,scratch={getOrCreate:()=>({original:buffer(),coverage}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0}as unknown as BehaviorScratch
 p.initGL();try{p.prepareHatching();const uniforms=vi.spyOn(gl,'uniform1f'),draw=vi.spyOn(gl,'drawArrays'),dab={x:10,y:10,size:4,pressure:.5,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0},paint=(descriptor=b)=>p.paint(target,[dab,dab],{sizeMultiplier:1}as PencilPreset,{brush:descriptor,pressure:{size:false,opacity:false}},[1,0,0],scratch,undefined,{brushSource:{version:1,background:[20,80,200,128]}})
  expect(()=>p.paint(target,[dab],{sizeMultiplier:1}as PencilPreset,{brush:masked,pressure:{size:false,opacity:false}},[1,0,0],scratch)).toThrow('recorded pen188');expect(scratch.brushBehavior).toBeUndefined();expect(draw).not.toHaveBeenCalled()
  const childScratch={getOrCreate:()=>({original:buffer(),coverage:buffer()}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0}as unknown as BehaviorScratch
  const maskScratch={getOrCreate:()=>({original:buffer(),coverage:buffer()}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0,brushSecondary:()=>({scratch:childScratch,sampling:{remaining:0},tile:()=>buffer()})}as unknown as BehaviorScratch
  p.prepareRecordedStampResources(masked)
  const maskExecution={brushRandom:{version:1 as const,sequentialSeed:123,strokeSeed:456},brushSource:{version:1 as const,background:[20,80,200,128] as [number,number,number,number]}}
  p.paint(target,captured,{sizeMultiplier:1}as PencilPreset,{brush:masked,pressure:{size:true,opacity:true}},[1,0,0],maskScratch,undefined,maskExecution)
  expect(childScratch.brushBehavior?.execution?.maskRole190?.role).toBe('child');expect(uniforms.mock.calls.some(([loc,v])=>loc.name==='u_secondaryEnabled'&&v===1)).toBe(true)
  const second={...captured[0],x:captured[0].x+8,t:1};p.paint(target,[second],{sizeMultiplier:1}as PencilPreset,{brush:masked,pressure:{size:true,opacity:true}},[1,0,0],maskScratch,undefined,maskExecution)
  const savedAngle=masked.hatching!.angle;masked.hatching!.angle+=1
  expect(()=>p.paint(target,[second],{sizeMultiplier:1}as PencilPreset,{brush:masked,pressure:{size:true,opacity:true}},[1,0,0],maskScratch,undefined,maskExecution)).toThrow('descriptor changed');masked.hatching!.angle=savedAngle
  draw.mockClear()
  b.tip.profile=procedural.tip.profile;expect(paint).toThrow('scope');expect(scratch.brushBehavior).toBeUndefined();expect(draw).not.toHaveBeenCalled()
  b.tip.kind='procedural';b.tip.mask=('asset:'+'a'.repeat(64)) as `asset:${string}`;expect(paint).toThrow('scope');expect(scratch.brushBehavior).toBeUndefined();expect(draw).not.toHaveBeenCalled()
  b.tip.kind='round';delete b.tip.mask;delete b.tip.profile
  paint();expect(uniforms.mock.calls.some(([loc,v])=>loc.name==='u_washMode'&&v===2)).toBe(true);expect(coverage.copyRegionInto).toHaveBeenCalled();b.hatching!.angle=20;expect(paint).toThrow('descriptor changed');b.hatching!.angle=0;expect(()=>paint({...b,version:223})).toThrow('scope')
 }finally{p.destroy()}
})
