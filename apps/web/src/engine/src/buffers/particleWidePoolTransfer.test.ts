import {expect,it,vi} from 'vitest'
import {MockGL} from '../../testing/mockGL'
import {RibbonScratchPool} from './RibbonScratchPool'
import {ParticleWideBudgetLedger} from './particleWideBudgetLedger'
import {particleWideReturnToPool} from './particleWidePoolTransfer'
it('retains charge when pool release throws after retaining the buffer',()=>{
 const pool=new RibbonScratchPool(new MockGL() as unknown as WebGLRenderingContext),buffer=pool.acquire(8,8),ledger=new ParticleWideBudgetLedger(512),owner={}
 ledger.reserve(owner,512)
 const release=pool.release.bind(pool)
 vi.spyOn(pool,'release').mockImplementationOnce(value=>{release(value);throw Error('after insertion')})
 try{
  expect(()=>particleWideReturnToPool(ledger,owner,pool,buffer)).toThrow('after insertion')
  expect(pool.particleWideFreeOccurrences(buffer)).toBe(1);expect(ledger.snapshot()).toEqual({used:512,ownerBytes:256,poolBytes:256})
  expect(()=>particleWideReturnToPool(ledger,owner,pool,buffer)).toThrow('transfer invalid')
 }finally{pool.destroy()}
})
