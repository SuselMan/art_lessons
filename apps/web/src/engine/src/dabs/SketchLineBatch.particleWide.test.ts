import {expect,it,vi} from 'vitest'
import {MockGL} from '../../testing/mockGL'
import {SketchLineBatch} from './SketchLineBatch'
import type {AccumulationBuffer} from '../buffers/AccumulationBuffer'
import type {SprayShapeBatch} from './SprayShapeBatch'
import type {BehaviorPlaced} from '../presets/brushBehavior'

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
