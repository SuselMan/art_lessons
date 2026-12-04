import {expect,it} from 'vitest'
import {MockGL} from '../../testing/mockGL'
import {RibbonScratchPool} from './RibbonScratchPool'

it('distinguishes live ownership from retained pool memory',()=>{
 const pool=new RibbonScratchPool(new MockGL() as unknown as WebGLRenderingContext),buffer=pool.acquire(8,8)
 try{
  expect(pool.particleWideFreeOccurrences(buffer)).toBe(0);expect(pool.bytes.live).toBe(256)
  pool.release(buffer);expect(pool.particleWideFreeOccurrences(buffer)).toBe(1);expect(pool.bytes).toEqual({live:0,free:256})
  expect(pool.acquire(8,8)).toBe(buffer);expect(pool.particleWideFreeOccurrences(buffer)).toBe(0);expect(pool.bytes.live).toBe(256)
  pool.release(buffer)
 }finally{pool.destroy()}
})
