import type {TiledLayerBuffer} from './TiledLayerBuffer'
import type {RibbonStrokeScratch} from './RibbonStrokeScratch'
import type {RibbonScratchPool} from './RibbonScratchPool'
import {createParticle212FirstStage,Particle212StageSetupFailure} from './particleMask212FirstStage'
import {estimateParticleWideReservation} from './particleWideBudget'

/** Private first-request stage. The caller must retain the reservation until
 * all staged and retired buffers are disposed. Not connected to paint yet. */
export function createParticleWideFirstStage(args:{target:TiledLayerBuffer;tiles:ReturnType<TiledLayerBuffer['resolveForPaint']>;scratch:RibbonStrokeScratch;pool:RibbonScratchPool;authority:{gl:WebGLRenderingContext;assertCurrent:()=>void};maxBytes:number;reserve:(bytes:number)=>(()=>void)|undefined}):{stage:ReturnType<typeof createParticle212FirstStage>;dispose:()=>void;bytes:number}{
 const bytes=estimateParticleWideReservation(args.tiles,args.maxBytes)
 args.authority.assertCurrent()
 const release=args.reserve(bytes)
 if(!release)throw Error('Wide Particle reservation unavailable')
 let released=false
 const releaseOnce=()=>{if(!released){release();released=true}}
 try{
  const stage=createParticle212FirstStage(args.target,args.tiles,args.scratch,args.pool,args.authority,args.maxBytes)
  let disposed=false
  return {stage,bytes,dispose:()=>{if(!disposed){stage.discard();disposed=true}releaseOnce()}}
 }
 catch(error){
  // A failed cleanup owns live resources; transfer reservation to that failure.
  if(error instanceof Particle212StageSetupFailure)error.retainedReservation=releaseOnce
  else releaseOnce()
  throw error
 }
}
