import {expect,it} from 'vitest'
import {MockGL} from '../../testing/mockGL'
import {AccumulationBuffer} from './AccumulationBuffer'
import {RibbonScratchPool} from './RibbonScratchPool'
import {RibbonStrokeScratch} from './RibbonStrokeScratch'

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
