import {expect,it} from 'vitest'
import {childSize187} from '../../../../../../packages/shared/src/childAbsoluteSize187.testFixture'
import {RibbonScratchPool} from '../buffers/RibbonScratchPool'
import {RibbonStrokeScratch} from '../buffers/RibbonStrokeScratch'
import {TiledLayerBuffer} from '../buffers/TiledLayerBuffer'
import {MockGL} from '../../testing/mockGL'
import {autoGeneratorBinding} from './autoGeneratorBinding'
import {beginBrushBehavior} from '../presets/brushBehavior'
import type {Dab} from '@grafetto/shared'

it('preserves generator gesture binding through scratch spill and unspill',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,64,64)
 const scratch=new RibbonStrokeScratch(pool,false,false),brush=childSize187()
 brush.tip.generatorSize={version:1,authoredDiameter:0}
 const dab={x:20,y:20,pressure:1,opacity:1,angle:0} as Dab
 const state=beginBrushBehavior(dab);state.autoGeneratorSignature=autoGeneratorBinding(brush,undefined,false);scratch.brushBehavior=state
 const resolved=target.resolveForPaint({minX:0,minY:0,maxX:64,maxY:64}),origin=new Map(resolved.map(t=>[t.buffer,{originX:t.originX,originY:t.originY}]))
 scratch.getOrCreate(resolved[0].buffer)
 let restored:RibbonStrokeScratch|null=null
 try{
  const parked=scratch.spill(tile=>origin.get(tile)??null);expect(parked).not.toBeNull()
  restored=RibbonStrokeScratch.unspill(pool,parked!,target);parked!.dispose();expect(restored).not.toBeNull()
  expect(autoGeneratorBinding(brush,restored!.brushBehavior!.autoGeneratorSignature,true)).toBe(state.autoGeneratorSignature)
  brush.tip.generatorSize=undefined
  expect(()=>autoGeneratorBinding(brush,restored!.brushBehavior!.autoGeneratorSignature,true)).toThrow('identity changed')
 }finally{restored?.destroy();scratch.destroy();target.destroy();pool.destroy()}
})

it('preserves a child-only binding without prematurely creating root behavior',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,64,64)
 const scratch=new RibbonStrokeScratch(pool,false,false),brush=childSize187()
 brush.behavior!.dual!.brush.tip.generatorSize={version:1,authoredDiameter:0}
 scratch.autoGeneratorSignature=autoGeneratorBinding(brush,undefined,false)
 let restored:RibbonStrokeScratch|null=null
 try{
  const parked=scratch.spill(()=>null);expect(parked).not.toBeNull()
  restored=RibbonStrokeScratch.unspill(pool,parked!,target);expect(restored).not.toBeNull()
  expect(restored!.brushBehavior).toBeUndefined()
  expect(autoGeneratorBinding(brush,restored!.autoGeneratorSignature,true)).toBe(scratch.autoGeneratorSignature)
  brush.behavior!.dual!.brush.tip.hardness=.25
  expect(()=>autoGeneratorBinding(brush,restored!.autoGeneratorSignature,true)).toThrow('identity changed')
 }finally{restored?.destroy();scratch.destroy();target.destroy();pool.destroy()}
})
