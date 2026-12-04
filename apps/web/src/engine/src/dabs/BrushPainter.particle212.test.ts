import{RibbonStrokeScratch}from"../buffers/RibbonStrokeScratch"
import{Particle212StageSetupFailure}from'../buffers/particleMask212FirstStage'
import{it,expect,vi}from'vitest'
import{particle134,dab134}from'../../../../../../packages/shared/src/particleWash134.testFixture'
import{BrushPainter,type BrushContext}from'./BrushPainter'
import{paintParticle212Staged,paintParticle212DiscoverTiles,Particle212StageFailure}from'./Particle212StagePainter'
import{MockGL}from'../../testing/mockGL'
import{TiledLayerBuffer}from'../buffers/TiledLayerBuffer'
import{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import{RibbonScratchPool}from'../buffers/RibbonScratchPool'
import{realSpray194}from'../../../../../../packages/shared/src/brushSketchSpray194.testFixture'
import{mask190RootExecution}from'../presets/independentMask190'
import{brushExecutionContext}from'../presets/brushExecutionContext'
import type{BehaviorScratch}from'./BrushBehaviorPainter'
import type{PencilPreset}from'../presets/pencilPresets'
import type{BrushDescriptor,Dab}from'@grafetto/shared'
function setup(){
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),leases:{width:number;height:number;released:boolean}[]=[]
 const buffer=(width=1300,height=900)=>({width,height,texture:gl.createTexture(),beginDraw:vi.fn(),beginReplaceDraw:vi.fn(),endDraw:vi.fn(),clear:vi.fn(),copyRegionInto:vi.fn()})as unknown as AccumulationBuffer
 const acquire=vi.fn((width:number,height:number)=>{const rec={width,height,released:false};leases.push(rec);return{buffer:buffer(width,height),assertCurrent(){if(rec.released)throw Error('retired')},release(){rec.released=true}}})
 const painter=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1,acquireSprayScratch:acquire}as unknown as BrushContext);painter.initGL()
 const original=buffer(),coverage=buffer(),feedback=buffer(),targetBuffer=buffer(),entry={original,coverage},s={getOrCreate:vi.fn(()=>entry),brushCeiling:vi.fn(()=>feedback),brushCeilingCopy:vi.fn(()=>{throw Error('fourth plane forbidden')}),brushSecondary:vi.fn(()=>{throw Error('secondary forbidden')}),noteBrushEdgePx:()=>0}as unknown as BehaviorScratch
 const target=Object.assign(Object.create(TiledLayerBuffer.prototype)as TiledLayerBuffer,{coarseWorldSize:()=>({w:1300,h:900}),resolveForPaint:()=>[{buffer:targetBuffer,originX:-650,originY:-450,contentRect:null}],markContentPainted:vi.fn()})
 const paint=(b:BrushDescriptor,dabs:Dab[]= [dab134()])=>painter.paint(target,dabs,{sizeMultiplier:1}as PencilPreset,{brush:b,pressure:{size:true,opacity:true}},[.8,.2,.1],s,undefined)
 return{gl,painter,leases,acquire,s,target,coverage,feedback,paint,buffer}
}

it('private Particle212 orchestrator commits first and continuation and stages finish',()=>{
 const o=setup(),gl=o.gl as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,64,64),scratch=new RibbonStrokeScratch(pool,false)
 try{
  const brush=particle134();brush.version=212;brush.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:1}}
  const dab={...dab134(-32),y:-32,sourceSize:17,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5}
  const execution=mask190RootExecution(brush,brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:0xffffffff}))
  o.painter.prepareRecordedStampResources(brush);o.painter.prepareParticleWash()
  o.acquire.mockImplementation((width,height)=>{const buffer=new AccumulationBuffer(gl,width,height);let released=false;return {buffer,assertCurrent(){if(released)throw Error('retired')},release(){if(!released){released=true;buffer.destroy()}}}})
  const common={painter:o.painter['behavior'],target,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:8*64*64*4,brush,preset:{sizeMultiplier:1}as PencilPreset,pressure:{size:true,opacity:true},color:[.8,.2,.1]as [number,number,number],execution}
  const tiles=()=>target.resolveForPaint({minX:-64,minY:-64,maxX:0,maxY:0})
  const original=tiles()[0].buffer,binding=vi.spyOn(common.painter,'particle212PrepareStageBinding').mockImplementationOnce(()=>{throw Error('binding failure')})
  expect(()=>paintParticle212Staged({...common,tiles:tiles(),dabs:[dab]})).toThrow('Particle212 staged request failed')
  binding.mockRestore();expect(scratch.brushBehavior).toBeUndefined();expect(tiles()[0].buffer).toBe(original)
  const first=paintParticle212Staged({...common,tiles:tiles(),dabs:[dab]})
  expect(first.cleanupErrors).toEqual([]);expect(first.unresolved.size).toBe(0);expect(scratch.brushBehavior?.particle?.ordinal).toBe(1)
  const second=paintParticle212Staged({...common,tiles:tiles(),dabs:[{...dab,x:-31,t:1}]})
  expect(second.cleanupErrors).toEqual([]);expect(second.unresolved.size).toBe(0);expect(scratch.brushBehavior?.particle?.ordinal).toBe(2)
  const ending=paintParticle212Staged({...common,tiles:tiles(),dabs:[],finish:true,endpoint:{...dab,x:-20,t:2,baseSize:17}})
  expect(ending.cleanupErrors).toEqual([]);expect(ending.unresolved.size).toBe(0)
 }finally{scratch.destroy();pool.destroy();target.destroy();o.painter.destroy()}
})
it('private Particle212 resource failure leaves live scratch and target unchanged',()=>{
 const o=setup(),gl=o.gl as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,64,64),scratch=new RibbonStrokeScratch(pool,false)
 try{
  const brush=particle134();brush.version=212;brush.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:1}}
  const dab={...dab134(-32),y:-32,sourceSize:17,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5},tiles=target.resolveForPaint({minX:-64,minY:-64,maxX:0,maxY:0}),original=tiles[0].buffer,error=Error('lease failure')
  o.painter.prepareRecordedStampResources(brush);o.painter.prepareParticleWash();o.acquire.mockImplementation(()=>{throw error})
  try{paintParticle212Staged({painter:o.painter['behavior'],target,scratch,pool,tiles,authority:{gl,assertCurrent:()=>{}},maxBytes:8*64*64*4,brush,preset:{sizeMultiplier:1}as PencilPreset,pressure:{size:true,opacity:true},color:[.8,.2,.1],dabs:[dab],execution:mask190RootExecution(brush,brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:0xffffffff}))});throw Error('expected failure')}
  catch(e){expect(e).toBeInstanceOf(Particle212StageFailure);expect((e as Particle212StageFailure).cause).toBe(error);expect((e as Particle212StageFailure).published).toBe(false)}
  expect(scratch.brushBehavior).toBeUndefined();expect(scratch.particle212PeekSecondary()).toBeUndefined();expect(target.resolveVisible({minX:-64,minY:-64,maxX:0,maxY:0})[0].buffer).toBe(original);expect(pool.bytes.live).toBe(0)
 }finally{scratch.destroy();pool.destroy();target.destroy();o.painter.destroy()}
})

it('discovers Particle212 tiles through discarded private attempts',()=>{
 const o=setup(),gl=o.gl as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,64,64),scratch=new RibbonStrokeScratch(pool,false)
 try{
  const brush=particle134();brush.version=212;brush.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:20}}
  const dab={...dab134(-1),y:-32,sourceSize:17,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5}
  o.painter.prepareRecordedStampResources(brush);o.painter.prepareParticleWash()
  o.acquire.mockImplementation((width,height)=>{const buffer=new AccumulationBuffer(gl,width,height);let released=false;return {buffer,assertCurrent(){if(released)throw Error('retired')},release(){if(!released){released=true;buffer.destroy()}}}})
  const reservations:number[]=[],releases:number[]=[],reserve=(bytes:number)=>{reservations.push(bytes);return()=>{releases.push(bytes)}}
  const args={painter:o.painter['behavior'],target,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:32*64*64*4,brush,preset:{sizeMultiplier:1}as PencilPreset,pressure:{size:true,opacity:true},color:[.8,.2,.1]as [number,number,number],dabs:[dab],execution:mask190RootExecution(brush,brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:1}))}
  expect(()=>paintParticle212DiscoverTiles({...args,reserve:()=>undefined})).toThrow('budget unavailable')
  expect(pool.bytes.live).toBe(0);expect(scratch.brushBehavior).toBeUndefined()
  const result=paintParticle212DiscoverTiles({...args,reserve})
  expect(reservations.length).toBeGreaterThan(1);expect(releases).toEqual(reservations);expect(result.cleanupErrors).toEqual([]);expect(result.unresolved.size).toBe(0);expect(scratch.brushBehavior?.particle?.ordinal).toBe(1);expect(target.allResident().length).toBeGreaterThan(1)
 }finally{scratch.destroy();pool.destroy();target.destroy();o.painter.destroy()}
})

it('retains the Particle staging reservation through a quarantined rollback',()=>{
 const o=setup(),gl=o.gl as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,64,64),scratch=new RibbonStrokeScratch(pool,false)
 let failing=true,releases=0
 const adopt0=scratch.particle212PrepareFirstAdoption.bind(scratch)
 const adopt=vi.spyOn(scratch,'particle212PrepareFirstAdoption').mockImplementation(staged=>{const plan=adopt0(staged);return {...plan,revert:()=>{if(failing)throw Error('rollback failure');plan.revert()}}})
 const original=TiledLayerBuffer.prototype.particle212PreparePrivateDetach
 const detach=vi.spyOn(TiledLayerBuffer.prototype,'particle212PreparePrivateDetach').mockImplementation(function(this:TiledLayerBuffer,buffers){const plan=original.call(this,buffers);return {...plan,detach:()=>{throw Error('detach failure')}}})
 try{
  const brush=particle134();brush.version=212;brush.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:1}}
  const dab={...dab134(-32),y:-32,sourceSize:17,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5}
  o.painter.prepareRecordedStampResources(brush);o.painter.prepareParticleWash()
  o.acquire.mockImplementation((width,height)=>{const buffer=new AccumulationBuffer(gl,width,height);let released=false;return {buffer,assertCurrent(){if(released)throw Error('retired')},release(){if(!released){released=true;buffer.destroy()}}}})
  let failure:Particle212StageFailure|undefined
  try{paintParticle212DiscoverTiles({painter:o.painter['behavior'],target,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:16*64*64*4,brush,preset:{sizeMultiplier:1}as PencilPreset,pressure:{size:true,opacity:true},color:[.8,.2,.1],dabs:[dab],execution:mask190RootExecution(brush,brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:1})),reserve:()=>()=>{releases++}})}catch(error){if(error instanceof Particle212StageFailure)failure=error;else throw error}
  expect(failure?.quarantined).toBe(true);expect(releases).toBe(0);expect(failure?.retainedReservation).toBeDefined()
  failing=false;failure!.stage.recover();failure!.stage.discard();failure!.retainedReservation!();expect(releases).toBe(1);expect(pool.bytes.live).toBe(0)
 }finally{detach.mockRestore();adopt.mockRestore();scratch.destroy();pool.destroy();target.destroy();o.painter.destroy()}
})

it.each([false,true])('public Particle212 stages paint, continuation and finish (erase=%s)',erase=>{
 const o=setup(),gl=o.gl as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,64,64),scratch=new RibbonStrokeScratch(pool,false)
 let reserved=0
 o.painter['ctx'].particle212Staging=()=>({pool,authority:{gl,assertCurrent:()=>{}},maxBytes:32*64*64*4,reserve:(n:number)=>{reserved+=n;return()=>{reserved-=n}}})
 try{
  const brush=particle134();brush.version=212;brush.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:20}}
  if(erase)brush.behavior!.erase=true
  const uniforms=vi.spyOn(o.gl,'uniform1f')
  const dab={...dab134(-1),y:-32,sourceSize:17,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5},preset={sizeMultiplier:1}as PencilPreset,stamp={brush,pressure:{size:true,opacity:true}},color:[number,number,number]=[.8,.2,.1],execution=mask190RootExecution(brush,brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:1}))
  o.painter.prepareRecordedStampResources(brush);o.painter.prepareParticleWash()
  o.acquire.mockImplementation((width,height)=>{const buffer=new AccumulationBuffer(gl,width,height);let released=false;return {buffer,assertCurrent(){if(released)throw Error('retired')},release(){if(!released){released=true;buffer.destroy()}}}})
  o.painter.paint(target,[dab],preset,stamp,color,scratch,undefined,execution);expect(scratch.brushBehavior?.particle?.ordinal).toBe(1);expect(reserved).toBe(0)
  o.painter.paint(target,[{...dab,x:1,t:1}],preset,stamp,color,scratch,undefined,execution);expect(scratch.brushBehavior?.particle?.ordinal).toBe(2);expect(reserved).toBe(0)
  o.painter.finish(scratch,{...dab,x:2,t:2,baseSize:17});expect(reserved).toBe(0)
  expect(uniforms.mock.calls.some(([location,value])=>location.name==='u_erase'&&value===1)).toBe(erase)
 }finally{scratch.destroy();pool.destroy();target.destroy();o.painter.destroy()}
})

it('continues a mask when WebGL1 ceiling fallback owns an extra plane',()=>{
 const o=setup(),gl=o.gl as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,64,64),scratch=new RibbonStrokeScratch(pool,false)
 o.painter['ctx'].particle212Staging=()=>({pool,authority:{gl,assertCurrent:()=>{}},maxBytes:32*64*64*4,reserve:()=>()=>{}})
 try{
  const brush=particle134();brush.version=212;brush.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:1}}
  const child=brush.behavior!.dual!.brush;delete child.behavior!.rendering!.accumulation;child.behavior!.taper={start:0,end:.2,size:1,opacity:1,pressure:false}
  const dab={...dab134(-32),y:-32,sourceSize:17,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5},preset={sizeMultiplier:1}as PencilPreset,stamp={brush,pressure:{size:true,opacity:true}},color:[number,number,number]=[.8,.2,.1],execution=mask190RootExecution(brush,brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:1}))
  o.painter.prepareRecordedStampResources(brush);o.painter.prepareParticleWash();o.painter['behavior']['minmax']=null
  o.acquire.mockImplementation((width,height)=>{const buffer=new AccumulationBuffer(gl,width,height);let released=false;return {buffer,assertCurrent(){if(released)throw Error('retired')},release(){if(!released){released=true;buffer.destroy()}}}})
  o.painter.paint(target,[dab],preset,stamp,color,scratch,undefined,execution)
  const secondary=scratch.particle212PeekSecondary()!,entry=[...secondary.scratch.tileEntries()][0]?.[1]
  expect(entry?.inkColor).toBeTruthy()
  o.painter.paint(target,[{...dab,x:-31,t:1}],preset,stamp,color,scratch,undefined,execution)
  expect(scratch.brushBehavior?.particle?.ordinal).toBe(2)
 }finally{scratch.destroy();pool.destroy();target.destroy();o.painter.destroy()}
})

it('rejects an oversized staging reservation before changing existing pixels',()=>{
 const o=setup(),gl=o.gl as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,4096,4096),scratch=new RibbonStrokeScratch(pool,false)
 o.painter['ctx'].particle212Staging=()=>({pool,authority:{gl,assertCurrent:()=>{}},maxBytes:256*1024*1024,reserve:bytes=>bytes<=256*1024*1024?()=>{}:undefined})
 try{
  const brush=particle134();brush.version=212;brush.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:1}}
  const dab={...dab134(20),y:20,sourceSize:17,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5},tile=target.resolveForPaint({minX:0,minY:0,maxX:1,maxY:1})[0].buffer,revision=tile.contentRevision
  o.painter.prepareRecordedStampResources(brush);o.painter.prepareParticleWash()
  expect(()=>o.painter.paint(target,[dab],{sizeMultiplier:1}as PencilPreset,{brush,pressure:{size:true,opacity:true}},[.8,.2,.1],scratch,undefined,mask190RootExecution(brush,brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:1})))).toThrow('budget unavailable')
  expect(tile.contentRevision).toBe(revision);expect(scratch.brushBehavior).toBeUndefined();expect(pool.bytes.live).toBe(0);expect(o.acquire).not.toHaveBeenCalled()
 }finally{scratch.destroy();pool.destroy();target.destroy();o.painter.destroy()}
})

it('retains Particle reservation when pin cleanup fails during setup',()=>{
 const o=setup(),gl=o.gl as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,64,64),scratch=new RibbonStrokeScratch(pool,false)
 let failing=true,releases=0
 const pin0=target.pinGridDestinations.bind(target)
 const pin=vi.spyOn(target,'pinGridDestinations').mockImplementation(tiles=>{const actual=pin0(tiles);return {...actual,assertCurrent:()=>{throw Error('pin stale')},release:()=>{if(failing)throw Error('pin release failure');actual.release()}}})
 try{
  const brush=particle134();brush.version=212;brush.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:1}}
  const dab={...dab134(-32),y:-32,sourceSize:17,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5}
  let failure:Particle212StageSetupFailure|undefined
  try{paintParticle212DiscoverTiles({painter:o.painter['behavior'],target,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:16*64*64*4,brush,preset:{sizeMultiplier:1}as PencilPreset,pressure:{size:true,opacity:true},color:[.8,.2,.1],dabs:[dab],execution:mask190RootExecution(brush,brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:1})),reserve:()=>()=>{releases++}})}catch(error){if(error instanceof Particle212StageSetupFailure)failure=error;else throw error}
  expect(failure?.cause).toEqual(Error('pin stale'));expect(failure?.cleanupErrors).toHaveLength(1);expect(releases).toBe(0)
  failing=false;(failure!.owners[0]as {release:()=>void}).release();failure!.retainedReservation!();expect(releases).toBe(1)
 }finally{pin.mockRestore();scratch.destroy();pool.destroy();target.destroy();o.painter.destroy()}
})

it.each(['directOver','alphaDarken'] as const)('publishes complete wide Particle requests with %s accumulation',accumulation=>{
 const o=setup(),gl=o.gl as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl)
 const target=new TiledLayerBuffer(gl,64,64),scratch=new RibbonStrokeScratch(pool,false)
 let reserved=0
 o.painter['ctx'].particle212Staging=()=>({pool,authority:{gl,assertCurrent:()=>{}},maxBytes:16*1024*1024,reserve:bytes=>{reserved+=bytes;return()=>{reserved-=bytes}}})
 try{
  const brush=particle134();brush.version=271;brush.behavior!.rendering!.accumulation=accumulation
  Object.assign(brush.particle!,{count:100,iterations:200,gravity:0})
  const dab={...dab134(),x:16,y:16}
  o.painter.prepareParticleWash()
  const live=target.resolveForPaint({minX:0,minY:0,maxX:64,maxY:64})[0].buffer
  const paint=(dabs:Dab[])=>o.painter.paint(target,dabs,{sizeMultiplier:1}as PencilPreset,{brush,pressure:{size:true,opacity:true}},[.8,.2,.1],scratch,undefined)
  paint([dab]);expect(scratch.brushBehavior?.particle?.ordinal).toBe(1)
  const first=live.texture
  const fault=vi.spyOn(o.gl,'getError').mockReturnValue(1)
  try{expect(()=>paint([dab,dab])).toThrow()}finally{fault.mockRestore()}
  expect(live.texture).toBe(first);expect(scratch.brushBehavior?.particle?.ordinal).toBe(1)
  paint([dab,dab]);expect(scratch.brushBehavior?.particle?.ordinal).toBe(3)
  expect(target.allResident()[0].buffer).toBe(live);expect(reserved).toBe(0)
 }finally{scratch.destroy();target.destroy();pool.destroy();o.painter.destroy()}
}, 30_000)
