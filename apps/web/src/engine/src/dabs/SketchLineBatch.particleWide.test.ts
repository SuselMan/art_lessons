import {expect,it,vi} from 'vitest'
import {MockGL} from '../../testing/mockGL'
import {SketchLineBatch} from './SketchLineBatch'
import type {AccumulationBuffer} from '../buffers/AccumulationBuffer'
import type {SprayShapeBatch} from './SprayShapeBatch'
import type {BehaviorPlaced} from '../presets/brushBehavior'
import type {Dab} from '@grafetto/shared'

it('accumulates bounded chunks before one group composite',()=>{
 const gl=new MockGL(),batch=new SketchLineBatch(gl as unknown as WebGLRenderingContext),draw=vi.spyOn(gl,'drawArrays'),paint=vi.fn()
 const temporary={width:32,height:32,texture:gl.createTexture(),clear:vi.fn(),beginDraw:vi.fn(),endDraw:vi.fn()} as unknown as AccumulationBuffer
 const coverage={beginDraw:vi.fn(),endDraw:vi.fn()} as unknown as AccumulationBuffer
 const stamp={group:4,ceiling:.5,color:[1,0,0]} as BehaviorPlaced
 try{
  batch.paintParticleGroupChunks([[stamp],[stamp]],coverage,temporary,0,0,{paint} as unknown as SprayShapeBatch)
  expect(temporary.clear).toHaveBeenCalledOnce();expect(paint).toHaveBeenCalledTimes(2);expect(draw).toHaveBeenCalledOnce()
  expect(paint.mock.invocationCallOrder[1]).toBeLessThan(draw.mock.invocationCallOrder[0])
  expect(()=>batch.paintParticleGroupChunks([[stamp],[{...stamp,group:5}]],coverage,temporary,0,0,{paint} as unknown as SprayShapeBatch)).toThrow('group changed')
  expect(draw).toHaveBeenCalledOnce()
  expect(()=>batch.paintParticleGroupChunks([[]],coverage,temporary,0,0,{paint} as unknown as SprayShapeBatch)).toThrow('Invalid particle chunk size')
  function* mutated(){yield [stamp];stamp.color[0]=.5;yield [stamp]}
  expect(()=>batch.paintParticleGroupChunks(mutated(),coverage,temporary,0,0,{paint} as unknown as SprayShapeBatch)).toThrow('group changed')
  expect(draw).toHaveBeenCalledOnce()
 }finally{batch.destroy()}
})
it('plans its own bounded stream and leaves source state unchanged',()=>{
 const gl=new MockGL(),batch=new SketchLineBatch(gl as unknown as WebGLRenderingContext),paint=vi.fn()
 const buffer={width:32,height:32,texture:gl.createTexture(),clear:vi.fn(),beginDraw:vi.fn(),endDraw:vi.fn()} as unknown as AccumulationBuffer
 const p={version:1 as const,count:80,iterations:30,gravity:.989,weight:.2,scaleX:.3,scaleY:.3},dab:Dab={x:4,y:5,size:10,pressure:.5,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0},state={values:new Float64Array(),ordinal:0}
 try{
  expect(()=>batch.paintParticlePlannedGroup(p,dab,state,[.2,.4,.8],{flow:NaN,ceiling:.75,pressure:.5,distance:0,sizeMultiplier:1},buffer,buffer,0,0,{paint} as unknown as SprayShapeBatch)).toThrow('Invalid wide Particle placement settings')
  expect(buffer.clear).not.toHaveBeenCalled()
  const recursive={paint:()=>batch.paintParticlePlannedGroup(p,dab,state,[.2,.4,.8],{flow:.5,ceiling:.75,pressure:.5,distance:0,sizeMultiplier:1},buffer,buffer,0,0,{paint} as unknown as SprayShapeBatch)} as unknown as SprayShapeBatch
  expect(()=>batch.paintParticlePlannedGroup(p,dab,state,[.2,.4,.8],{flow:.5,ceiling:.75,pressure:.5,distance:0,sizeMultiplier:1},buffer,buffer,0,0,recursive)).toThrow('reentry')
  const next=batch.paintParticlePlannedGroup(p,dab,state,[.2,.4,.8],{flow:.5,ceiling:.75,pressure:.5,distance:0,sizeMultiplier:1},buffer,buffer,0,0,{paint} as unknown as SprayShapeBatch)
  expect(state.ordinal).toBe(0);expect(next.ordinal).toBe(1);expect(paint).toHaveBeenCalledTimes(2)
 }finally{batch.destroy()}
})
