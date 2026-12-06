import {expect,it} from 'vitest'
import type {BrushDescriptor,Dab} from '@grafetto/shared'
import descriptor from '../../../../../../packages/shared/src/brushImageStampErase262.fixture.json'
import {BrushPainter,type BrushContext} from './BrushPainter'
import {RibbonScratchPool} from '../buffers/RibbonScratchPool'
import {RibbonStrokeScratch} from '../buffers/RibbonStrokeScratch'
import {TiledLayerBuffer} from '../buffers/TiledLayerBuffer'
import {MockGL} from '../../testing/mockGL'
import {installBrushPixels} from '../presets/importedBrushes'
import type {PencilPreset} from '../presets/pencilPresets'

it('continues and validates a 262 stroke after actual scratch spill/unspill',()=>{
 const gl=new MockGL() as unknown as WebGLRenderingContext,pool=new RibbonScratchPool(gl),target=new TiledLayerBuffer(gl,64,64)
 const painter=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1} as unknown as BrushContext)
 const brush=structuredClone(descriptor) as unknown as BrushDescriptor,color=brush.tip.color
 if(!brush.tip.mask||!color||!('planes'in color))throw Error('Missing fixture')
 for(const id of [brush.tip.mask,...color.planes])installBrushPixels(id,new Uint8Array(16).fill(128))
 const first=new RibbonStrokeScratch(pool,false,false),dab=(x:number):Dab=>({x,y:20,size:12,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:x})
 let restored:RibbonStrokeScratch|null=null
 try{
  painter.initGL();painter.prepareStampEffects()
  const paint=(scratch:RibbonStrokeScratch,b=brush)=>painter.paint(target,[dab(20)],{sizeMultiplier:1} as PencilPreset,{brush:b,pressure:{size:true,opacity:true}},[1,0,0],scratch)
  paint(first);expect(first.brushBehavior).toBeDefined()
  const resolved=target.resolveForPaint({minX:0,minY:0,maxX:64,maxY:64}),origin=new Map(resolved.map(t=>[t.buffer,{originX:t.originX,originY:t.originY}]))
  const parked=first.spill(tile=>origin.get(tile)??null);expect(parked).not.toBeNull()
  restored=RibbonStrokeScratch.unspill(pool,parked!,target);expect(restored).not.toBeNull();parked!.dispose()
  expect(()=>paint(restored!)).not.toThrow()
  expect(()=>paint(restored!,{...brush,version:84})).toThrow('Invalid IMAGESTAMP erase262 scope')
  const modeChanged=structuredClone(brush);modeChanged.behavior!.erase=false
  expect(()=>paint(restored!,modeChanged)).toThrow('Invalid IMAGESTAMP erase262 scope')
  const altered=structuredClone(brush);altered.tip.mask='asset:'+'f'.repeat(64) as `asset:${string}`
  expect(()=>paint(restored!,altered)).toThrow('descriptor changed during gesture')
 }finally{restored?.destroy();first.destroy();painter.destroy();target.destroy();pool.destroy()}
})
