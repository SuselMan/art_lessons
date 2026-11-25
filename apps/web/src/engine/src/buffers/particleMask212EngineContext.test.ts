import {expect,it} from 'vitest'
import {createTestEngine} from '../../testing/engineTestUtils'
import {TiledLayerBuffer} from './TiledLayerBuffer'
import {RibbonScratchPool} from './RibbonScratchPool'
import {RibbonStrokeScratch} from './RibbonStrokeScratch'
import {particleMask212RealOwnerGuard} from './particleMask212RealOwnerGuard'

type Probe={gl:WebGLRenderingContext;_captureParticle212ContextAuthority():{gl:WebGLRenderingContext;assertCurrent():void};_handleContextLost(e:Event):void;_handleContextRestored():void}
it('actual engine authority invalidates a pinned owner on context loss and remains stale after restoration',()=>{
 const {engine}=createTestEngine({paper:'flat'},{width:64,height:64}),probe=engine as unknown as Probe
 const target=new TiledLayerBuffer(probe.gl,32,32),pool=new RibbonScratchPool(probe.gl),scratch=new RibbonStrokeScratch(pool,false)
 try{
  const tiles=target.resolveForPaint({minX:1,minY:1,maxX:10,maxY:10})
  const authority=probe._captureParticle212ContextAuthority(),guard=particleMask212RealOwnerGuard(target,tiles,scratch,authority)
  expect(guard.assertCurrent).not.toThrow()
  probe._handleContextLost(new Event('webglcontextlost',{cancelable:true}))
  expect(guard.assertCurrent).toThrow('retired')
  expect(()=>probe._captureParticle212ContextAuthority()).toThrow('retired')
  probe._handleContextRestored()
  expect(guard.assertCurrent).toThrow('retired')
  expect(probe._captureParticle212ContextAuthority().assertCurrent).not.toThrow()
  const smudge=(engine as unknown as {_smudge:{leaseSprayScratch(w:number,h:number):{assertCurrent():void;release():void}}})._smudge
  const lease=smudge.leaseSprayScratch(16,16);expect(lease.assertCurrent).not.toThrow();lease.release()
  guard.release()
 }finally{scratch.destroy();pool.destroy();target.destroy();engine.destroy()}
})
it('actual engine authority is retired by engine destruction',()=>{
 const {engine}=createTestEngine({paper:'flat'},{width:64,height:64}),probe=engine as unknown as Probe
 const authority=probe._captureParticle212ContextAuthority()
 expect(authority.assertCurrent).not.toThrow()
 engine.destroy()
 expect(authority.assertCurrent).toThrow('retired')
})

it('engine Particle staging owner reserves against aggregate GPU budget and rejects stale context',()=>{
 const {engine}=createTestEngine({paper:'flat'},{width:64,height:64})
 const probe=engine as unknown as Probe&{_gpuBudget:number;_particle212ReservedBytes:number;_particle212StagingOwner():{reserve(bytes:number):(()=>void)|undefined}}
 try{
  probe._gpuBudget=1024*1024
  const owner=probe._particle212StagingOwner(),release=owner.reserve(512*1024)
  expect(release).toBeDefined();expect(probe._particle212ReservedBytes).toBe(512*1024)
  expect(owner.reserve(1024*1024)).toBeUndefined();release!();release!();expect(probe._particle212ReservedBytes).toBe(0)
  probe._handleContextLost(new Event('webglcontextlost',{cancelable:true}));expect(()=>owner.reserve(1)).toThrow('retired')
 }finally{engine.destroy()}
})
