import {expect,it,vi} from 'vitest'
import {MockGL} from '../../testing/mockGL'
import {TiledLayerBuffer} from './TiledLayerBuffer'
import {RibbonScratchPool} from './RibbonScratchPool'
import {RibbonStrokeScratch} from './RibbonStrokeScratch'
import {createParticleWideFirstStage} from './particleWideFirstStage'
it('reserves before staging and releases once after disposal',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})
 const release=vi.fn(),reserve=vi.fn(()=>release),authority={gl,assertCurrent:vi.fn()}
 try{
  const owner=createParticleWideFirstStage({target,tiles,scratch,pool,authority,maxBytes:64*1024*1024,reserve})
  expect(reserve).toHaveBeenCalledWith(owner.bytes);expect(release).not.toHaveBeenCalled();owner.dispose();owner.dispose();expect(release).toHaveBeenCalledOnce()
 }finally{scratch.destroy();target.destroy();pool.destroy()}
})
it('rejects budget exhaustion before stage ownership or pixel publication',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false),tiles=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8}),before=tiles[0].buffer
 try{
  expect(()=>createParticleWideFirstStage({target,tiles,scratch,pool,authority:{gl,assertCurrent:()=>{}},maxBytes:64*1024*1024,reserve:()=>undefined})).toThrow('reservation unavailable')
  expect(scratch.brushBehavior).toBeUndefined();expect(target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer).toBe(before)
 }finally{scratch.destroy();target.destroy();pool.destroy()}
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
