import type {AccumulationBuffer} from './AccumulationBuffer'
import type {RibbonScratchPool} from './RibbonScratchPool'
import type {ParticleWideBudgetLedger} from './particleWideBudgetLedger'

/** WIP transfer: charge the buffer before handing it to the pool. A failure
 * retains the charge; this does not prove the pool owns or destroyed it. */
export function particleWideReturnToPool(ledger:ParticleWideBudgetLedger,owner:object,pool:RibbonScratchPool,buffer:AccumulationBuffer):void {
 const bytes=buffer.width*buffer.height*4
 if(!Number.isSafeInteger(bytes)||bytes<=0||pool.particleWideFreeOccurrences(buffer)!==0)throw Error('Particle pool transfer invalid')
 ledger.transfer(owner,buffer,bytes)
 pool.release(buffer)
 // Pool may destroy instead of retaining; no automatic budget release is safe.
 if(pool.particleWideFreeOccurrences(buffer)>1)throw Error('Particle pool duplicated buffer')
}

/** Prototype only. If post-acquire bookkeeping fails, return the actual
 * buffer with the failure so its ownership is never silently discarded. */
export function particleWideAcquireFromPool(ledger:ParticleWideBudgetLedger,owner:object,pool:RibbonScratchPool,expected:AccumulationBuffer):{ok:true;buffer:AccumulationBuffer}|{ok:false;buffer?:AccumulationBuffer;error:unknown} {
 let buffer:AccumulationBuffer|undefined
 try{
  if(pool.particleWideFreeOccurrences(expected)!==1)throw Error('Particle buffer is not uniquely pooled')
  buffer=pool.acquire(expected.width,expected.height)
  if(buffer!==expected)throw Error('Particle pool returned unexpected buffer')
  ledger.reclaim(owner,buffer)
  return {ok:true,buffer}
 }catch(error){return {ok:false,buffer,error}}
}

