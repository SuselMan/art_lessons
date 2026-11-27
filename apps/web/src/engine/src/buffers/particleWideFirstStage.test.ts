import {expect,it,vi} from 'vitest'
import {MockGL} from '../../testing/mockGL'
import {TiledLayerBuffer} from './TiledLayerBuffer'
import {RibbonScratchPool} from './RibbonScratchPool'
import {RibbonStrokeScratch} from './RibbonStrokeScratch'
import {createParticleWideFirstStage} from './particleWideFirstStage'
import {beginBrushBehavior} from '../presets/brushBehavior'
import {Particle212StageSetupFailure} from './particleMask212FirstStage'
it('reserves before staging and releases once after disposal',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})
 const release=vi.fn(),reserve=vi.fn(()=>release),authority={gl,assertCurrent:vi.fn()}
 try{
  const owner=createParticleWideFirstStage({target,tiles,scratch,pool,authority,maxBytes:64*1024*1024,reserve})
  expect(Object.keys(owner.stage).sort()).toEqual(['assertCurrent','scratch','target'])
  expect(Object.isFrozen(owner.stage)).toBe(true)
  expect(()=>owner.recover()).toThrow('owner unavailable')
  expect(reserve).toHaveBeenCalledWith(owner.bytes);expect(release).not.toHaveBeenCalled();owner.dispose();owner.dispose();expect(release).toHaveBeenCalledOnce()
 }finally{scratch.destroy();target.destroy();pool.destroy()}
})
it('rejects owner reentry while releasing its reservation',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})
 let owner:ReturnType<typeof createParticleWideFirstStage>
 const release=vi.fn(()=>expect(()=>owner.dispose()).toThrow('owner reentry'))
 try{
  owner=createParticleWideFirstStage({target,tiles,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:64*1024*1024,reserve:()=>release})
  owner.dispose();expect(release).toHaveBeenCalledOnce();owner.dispose();expect(release).toHaveBeenCalledOnce()
 }finally{scratch.destroy();target.destroy();pool.destroy()}
})
it('rejects budget exhaustion before stage ownership or pixel publication',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),before=tiles[0].buffer
 try{
  expect(()=>createParticleWideFirstStage({target,tiles,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:64*1024*1024,reserve:()=>undefined})).toThrow('reservation unavailable')
  expect(scratch.brushBehavior).toBeUndefined();expect(target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer).toBe(before)
 }finally{scratch.destroy();target.destroy();pool.destroy()}
})
it('does not expose the reservation release after ambiguous setup cleanup',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),release=vi.fn(),pin=target.pinGridDestinations.bind(target)
 let realPin:ReturnType<typeof pin>|undefined,calls=0
 vi.spyOn(target,'pinGridDestinations').mockImplementation(input=>{realPin=pin(input);return {...realPin,release:()=>{throw Error('pin cleanup failed')}}})
 try{
  let failure:unknown
  try{createParticleWideFirstStage({target,tiles,scratch,pool,authority:{gl,assertCurrent:()=>{if(++calls===2)throw Error('context changed')}},maxBytes:64*1024*1024,reserve:()=>release})}catch(error){failure=error}
  expect(failure).toBeInstanceOf(Particle212StageSetupFailure)
  expect((failure as Particle212StageSetupFailure).retainedReservation).toBeUndefined();expect(release).not.toHaveBeenCalled()
 }finally{realPin?.release();scratch.destroy();target.destroy();pool.destroy()}
})
it('retains release authority when the underlying release throws',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})
 let first=true,calls=0
 try{
  const owner=createParticleWideFirstStage({target,tiles,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:64*1024*1024,reserve:()=>()=>{calls++;if(first){first=false;throw Error('release failed')}}})
  expect(()=>owner.dispose()).toThrow('release failed');expect(()=>owner.dispose()).not.toThrow();owner.dispose();expect(calls).toBe(2)
 }finally{scratch.destroy();target.destroy();pool.destroy()}
})
it('never releases the reservation after stage cleanup fails',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})
 const release=vi.fn()
 try{
  const owner=createParticleWideFirstStage({target,tiles,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:64*1024*1024,reserve:()=>release})
  const original=owner.stage.scratch.destroy.bind(owner.stage.scratch)
  vi.spyOn(owner.stage.scratch,'destroy').mockImplementationOnce(()=>{throw Error('cleanup failed')})
  expect(()=>owner.dispose()).toThrow('cleanup failed')
  expect(()=>owner.dispose()).toThrow('reservation retained')
  expect(release).not.toHaveBeenCalled()
  original()
 }finally{scratch.destroy();target.destroy();pool.destroy()}
})
it('holds the reservation until the retired buffer is destroyed',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),old=tiles[0].buffer
 const release=vi.fn(),destroy=vi.spyOn(old,'destroy')
 try{
  const owner=createParticleWideFirstStage({target,tiles,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:64*1024*1024,reserve:()=>release})
  const staged=owner.stage.target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer
  owner.stage.scratch.getOrCreate(staged)
  owner.stage.scratch.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
  owner.commit([]);expect(release).not.toHaveBeenCalled();expect(destroy).not.toHaveBeenCalled()
  owner.dispose();expect(destroy).toHaveBeenCalledOnce();expect(release).toHaveBeenCalledOnce()
  expect(destroy.mock.invocationCallOrder[0]).toBeLessThan(release.mock.invocationCallOrder[0])
 }finally{scratch.destroy();target.destroy();pool.destroy()}
})
it('retains the reservation when retired buffer destruction fails',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),old=tiles[0].buffer
 const release=vi.fn(),destroy=vi.spyOn(old,'destroy').mockImplementationOnce(()=>{throw Error('retired cleanup failed')})
 try{
  const owner=createParticleWideFirstStage({target,tiles,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:64*1024*1024,reserve:()=>release})
  const staged=owner.stage.target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer
  owner.stage.scratch.getOrCreate(staged);owner.stage.scratch.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
  owner.commit([]);expect(()=>owner.dispose()).toThrow('retired cleanup failed');expect(()=>owner.dispose()).toThrow('reservation retained');expect(release).not.toHaveBeenCalled()
  destroy.mockRestore();old.destroy()
 }finally{scratch.destroy();target.destroy();pool.destroy()}
})
it('requires owner recovery before releasing a quarantined stage',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),old=tiles[0].buffer
 const release=vi.fn(),pin=target.pinGridDestinations.bind(target)
 let first=true
 vi.spyOn(target,'pinGridDestinations').mockImplementation(input=>{
  const real=pin(input)
  return {...real,particle212PrepareTransfer:(replacements,bounds)=>{
   const transfer=real.particle212PrepareTransfer(replacements,bounds)
   return {...transfer,apply:()=>{transfer.apply();throw Error('publication failed')},revert:()=>{if(first){first=false;throw Error('rollback failed')}transfer.revert()}}
  }}
 })
 try{
  const owner=createParticleWideFirstStage({target,tiles,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:64*1024*1024,reserve:()=>release}),errors:unknown[]=[]
  const staged=owner.stage.target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer
  owner.stage.scratch.getOrCreate(staged);owner.stage.scratch.brushBehavior=beginBrushBehavior({x:0,y:0,size:1,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})
  expect(()=>owner.commit(errors)).toThrow('publication failed');expect(errors).toHaveLength(1)
  expect(()=>owner.dispose()).toThrow('recovery required');expect(release).not.toHaveBeenCalled()
  owner.recover();expect(target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer).toBe(old)
  owner.dispose();expect(release).toHaveBeenCalledOnce()
 }finally{scratch.destroy();target.destroy();pool.destroy()}
})
