import {expect,it,vi} from 'vitest'
import {MockGL} from '../../testing/mockGL'
import {AccumulationBuffer} from './AccumulationBuffer'
import {RibbonScratchPool} from './RibbonScratchPool'
import {RibbonStrokeScratch} from './RibbonStrokeScratch'
import {RibbonReplayCache} from './RibbonReplayCache'
import {TiledLayerBuffer} from './TiledLayerBuffer'
import type {RibbonProfile} from '../dabs/ribbonProfile'

it('refuses direct incremental spill while a secondary mask owns live coverage',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl)
 const scratch=new RibbonStrokeScratch(pool,false),tile=new AccumulationBuffer(gl,32,32)
 try{
  const root=scratch.getOrCreate(tile),secondary=scratch.brushSecondary(),mask=secondary.tile(tile),child=secondary.scratch.getOrCreate(mask),bytes=pool.bytes.live
  const result=scratch.spillWork(()=>({originX:0,originY:0})).next()
  expect(result.done).toBe(true);expect(result.value).toBeNull()
  expect(scratch.peek(tile)).toBe(root);expect(secondary.scratch.peek(mask)).toBe(child);expect(pool.bytes.live).toBe(bytes)
 }finally{scratch.destroy();tile.destroy();pool.destroy()}
})
it('requests a rebuild when an evicted secondary-mask gesture continues',()=>{
 vi.useFakeTimers()
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false)
 const rebuild=vi.fn(),cache=new RibbonReplayCache({ribbonScratchPool:()=>pool,destroyed:()=>false,contextLost:()=>false,inJobStep:()=>false,gpuBudget:()=>Infinity,settlingScratch:()=>undefined,completeSettle:()=>{},finishedChunk:()=>undefined,rebuildLostWash:rebuild,scheduleBudgetCheck:()=>{},washGpuBytes:()=>0})
 const dab={x:4,y:4,size:4,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0}
 try{
  const tile=target.resolveForPaint({minX:0,minY:0,maxX:8,maxY:8})[0].buffer
  scratch.getOrCreate(tile);const secondary=scratch.brushSecondary(),mask=secondary.tile(tile);secondary.scratch.getOrCreate(mask)
  cache.chunks.set('gesture',{strokeId:'gesture',washStrokeId:'gesture',target,scratch,lastDab:dab})
  cache.startSpill('gesture');vi.runAllTimers()
  expect(cache.spilled.has('gesture')).toBe(false);expect(cache.lost.get('gesture')).toBe(target)
  const continuation=cache.replayChunkScratch(target,'gesture',undefined,[dab],{ink:false,normalizeDeposit:false}as RibbonProfile)
  expect(rebuild).toHaveBeenCalledOnce();expect(rebuild).toHaveBeenCalledWith(target);expect(continuation?.scratch).toBeDefined()
 }finally{
  cache.cancelSpillJob();for(const chunk of cache.chunks.values())chunk.scratch.destroy()
  scratch.destroy();target.destroy();pool.destroy();vi.useRealTimers()
 }
})

it('preserves an independent generator RNG cursor through an empty-root spill',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl)
 const target=new TiledLayerBuffer(gl,32,32),scratch=new RibbonStrokeScratch(pool,false)
 scratch.generatorRandom264={version:1,state:[17,31,63],draws:4}
 const result=scratch.spillWork(()=>null).next()
 expect(result.done).toBe(true)
 if(!result.done||!result.value)throw Error('Expected empty-root spill')
 const restored=RibbonStrokeScratch.unspill(pool,result.value,target)
 try{
  expect(restored?.brushBehavior).toBeUndefined()
  expect(restored?.generatorRandom264).toEqual({version:1,state:[17,31,63],draws:4})
  expect(restored?.generatorRandom264).not.toBe(scratch.generatorRandom264)
 }finally{restored?.destroy();scratch.destroy();target.destroy();pool.destroy()}
})

it('retains scratch across an operation-only first batch and later root dab',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,32,32)
 const cache=new RibbonReplayCache({ribbonScratchPool:()=>pool,destroyed:()=>false,contextLost:()=>false,inJobStep:()=>true,gpuBudget:()=>Infinity,settlingScratch:()=>undefined,completeSettle:()=>{},finishedChunk:()=>undefined,rebuildLostWash:()=>{},scheduleBudgetCheck:()=>{},washGpuBytes:()=>0})
 const profile={ink:false,normalizeDeposit:false} as RibbonProfile
 const dab={x:4,y:4,size:4,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0}
 try{
  expect(cache.replayChunkScratch(target,'gesture',undefined,[],profile)).toBeNull()
  const first=cache.replayChunkScratch(target,'gesture',undefined,[],profile,true)!
  first.scratch.generatorRandom264={version:1,state:[17,31,63],draws:4}
  const next=cache.replayChunkScratch(target,'gesture',undefined,[dab],profile,true)!
  expect(next.scratch).toBe(first.scratch);expect(next.prevDab).toBeUndefined()
  const empty=cache.replayChunkScratch(target,'gesture',undefined,[],profile,true)!
  expect(empty.scratch).toBe(first.scratch);expect(empty.prevDab).toBe(dab)
  expect(empty.scratch.generatorRandom264?.draws).toBe(4)
 }finally{for(const chunk of cache.chunks.values())chunk.scratch.destroy();target.destroy();pool.destroy()}
})
