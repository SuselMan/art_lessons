import {expect,it,vi} from 'vitest'
import {MockGL} from '../../testing/mockGL'
import {TiledLayerBuffer} from './TiledLayerBuffer'
import {RibbonScratchPool} from './RibbonScratchPool'
import {RibbonStrokeScratch} from './RibbonStrokeScratch'
import {createParticle212FirstStage} from './particleMask212FirstStage'
import {commitParticleWideFirstStage} from './particleWideFirstCommit'
import {beginBrushBehavior} from '../presets/brushBehavior'

it('privately stages and atomically adopts an unmasked first request',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false)
 const tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),old=tiles[0].buffer,authority={gl,assertCurrent:()=>{}}
 let stage:ReturnType<typeof createParticle212FirstStage>|undefined
 try{
  stage=createParticle212FirstStage(target,tiles,scratch,pool,authority,1024*1024)
  const staged=stage.target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer
  stage.scratch.getOrCreate(staged);stage.scratch.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
  expect(scratch.brushBehavior).toBeUndefined();expect(target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer).toBe(old)
  const retired=commitParticleWideFirstStage(scratch,stage,[])
  expect(scratch.brushBehavior).toBeDefined();expect(target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer).toBe(staged);expect(scratch.peek(staged)).not.toBeNull()
  stage.discard();stage=undefined;for(const buffer of retired)buffer.destroy()
 }finally{stage?.discard();scratch.destroy();target.destroy();pool.destroy()}
})
it('rolls back unmasked scratch when publication fails',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false)
 const tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),old=tiles[0].buffer,stage=createParticle212FirstStage(target,tiles,scratch,pool,{gl,assertCurrent:()=>{}},1024*1024)
 try{
  const staged=stage.target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer
  stage.scratch.getOrCreate(staged);stage.scratch.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
  const wrapped={...stage,prepareTargetTransfer:()=>{const real=stage.prepareTargetTransfer();return {...real,apply:()=>{real.apply();throw Error('injected publication failure')}}}}
  expect(()=>commitParticleWideFirstStage(scratch,wrapped,[])).toThrow('injected publication failure')
  expect(scratch.brushBehavior).toBeUndefined();expect(scratch.peek(old)).toBeNull();expect(target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer).toBe(old)
 }finally{stage.discard();scratch.destroy();target.destroy();pool.destroy()}
})
it('rolls back publication when reentrant code mutates staged gesture state',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false)
 const tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),old=tiles[0].buffer,stage=createParticle212FirstStage(target,tiles,scratch,pool,{gl,assertCurrent:()=>{}},1024*1024)
 try{
  const staged=stage.target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer
  stage.scratch.getOrCreate(staged);stage.scratch.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
  const wrapped={...stage,prepareTargetTransfer:()=>{const real=stage.prepareTargetTransfer();return {...real,apply:()=>{const retired=real.apply();scratch.brushBehavior!.opacity=.125;return retired}}}}
  expect(()=>commitParticleWideFirstStage(scratch,wrapped,[])).toThrow()
  expect(scratch.brushBehavior).toBeUndefined();expect(target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer).toBe(old)
 }finally{stage.discard();scratch.destroy();target.destroy();pool.destroy()}
})
it('releases a stage when publication fails before target mutation',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false)
 const tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),old=tiles[0].buffer,stage=createParticle212FirstStage(target,tiles,scratch,pool,{gl,assertCurrent:()=>{}},1024*1024),rollbacks:unknown[]=[]
 try{
  const staged=stage.target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer
  stage.scratch.getOrCreate(staged);stage.scratch.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
  const wrapped={...stage,prepareTargetTransfer:()=>{const real=stage.prepareTargetTransfer();return {...real,apply:()=>{throw Error('before publication')}}}}
  expect(()=>commitParticleWideFirstStage(scratch,wrapped,rollbacks)).toThrow('before publication')
  expect(rollbacks).toEqual([]);expect(scratch.brushBehavior).toBeUndefined();expect(target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer).toBe(old)
  expect(()=>stage.discard()).not.toThrow()
 }finally{scratch.destroy();target.destroy();pool.destroy()}
})
it('quarantines a failed rollback and recovers ownership on retry',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false)
 const tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),old=tiles[0].buffer,stage=createParticle212FirstStage(target,tiles,scratch,pool,{gl,assertCurrent:()=>{}},1024*1024),rollbacks:unknown[]=[]
 try{
  const staged=stage.target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer
  stage.scratch.getOrCreate(staged);stage.scratch.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
  let first=true
  const wrapped={...stage,prepareTargetTransfer:()=>{const real=stage.prepareTargetTransfer();return {...real,apply:()=>{real.apply();throw Error('post publication')},revert:()=>{if(first){first=false;throw Error('rollback interrupted')}real.revert()}}}}
  expect(()=>commitParticleWideFirstStage(scratch,wrapped,rollbacks)).toThrow('post publication')
  expect(rollbacks).toHaveLength(1);expect(()=>stage.discard()).toThrow('quarantined')
  expect(()=>stage.recover()).not.toThrow();expect(target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer).toBe(old);expect(scratch.brushBehavior).toBeUndefined()
 }finally{stage.discard();scratch.destroy();target.destroy();pool.destroy()}
})
it('rejects a non-writable live adoption field without moving scratch ownership',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false)
 const tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),old=tiles[0].buffer,stage=createParticle212FirstStage(target,tiles,scratch,pool,{gl,assertCurrent:()=>{}},1024*1024)
 try{
  const staged=stage.target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer
  stage.scratch.getOrCreate(staged);stage.scratch.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
  Object.defineProperty(scratch,'brushBehavior',{value:undefined,writable:false,configurable:true,enumerable:true})
  expect(()=>commitParticleWideFirstStage(scratch,stage,[])).toThrow('not writable')
  expect(scratch.peek(old)).toBeNull();expect(stage.scratch.peek(staged)).not.toBeNull();expect(target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer).toBe(old)
 }finally{Object.defineProperty(scratch,'brushBehavior',{value:undefined,writable:true,configurable:true,enumerable:true});stage.discard();scratch.destroy();target.destroy();pool.destroy()}
})
it.each(['liveTiles','liveBehavior','stageTiles','stageBehavior'])('fails closed on non-writable %s',field=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),live=new RibbonStrokeScratch(pool,false),staged=new RibbonStrokeScratch(pool,false)
 staged.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
 const owner=field.startsWith('live')?live:staged,key=field.endsWith('Tiles')?'_tiles':'brushBehavior',original=Object.getOwnPropertyDescriptor(owner,key)!
 try{
  Object.defineProperty(owner,key,{...original,writable:false})
  expect(()=>live.particleWidePrepareFirstAdoption(staged).adopt()).toThrow('not writable')
  expect(live.brushBehavior).toBeUndefined();expect(staged.brushBehavior).toBeDefined()
 }finally{Object.defineProperty(owner,key,original);staged.destroy();live.destroy();pool.destroy()}
})
it('rechecks descriptors immediately at adoption after earlier validation',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),live=new RibbonStrokeScratch(pool,false),staged=new RibbonStrokeScratch(pool,false)
 try{
  staged.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
  const handoff=live.particleWidePrepareFirstAdoption(staged);handoff.validate()
  Object.defineProperty(staged,'brushBehavior',{value:staged.brushBehavior,writable:false,configurable:true,enumerable:true})
  expect(()=>handoff.adopt()).toThrow('not writable');expect(live.brushBehavior).toBeUndefined();expect(staged.brushBehavior).toBeDefined()
 }finally{Object.defineProperty(staged,'brushBehavior',{value:staged.brushBehavior,writable:true,configurable:true,enumerable:true});staged.destroy();live.destroy();pool.destroy()}
})
