import type {TiledLayerBuffer} from './TiledLayerBuffer'
import type {RibbonStrokeScratch} from './RibbonStrokeScratch'
import type {RibbonScratchPool} from './RibbonScratchPool'
import {createParticle212FirstStage,Particle212StageSetupFailure} from './particleMask212FirstStage'
import {estimateParticleWideReservation} from './particleWideBudget'
import {commitParticleWideFirstStage} from './particleWideFirstCommit'
import type {AccumulationBuffer} from './AccumulationBuffer'

/** Private first-request stage. The caller must retain the reservation until
 * all staged and retired buffers are disposed. */
export function createParticleWideFirstStage(args:{target:TiledLayerBuffer;tiles:ReturnType<TiledLayerBuffer['resolveForPaint']>;scratch:RibbonStrokeScratch;pool:RibbonScratchPool;authority:{gl:WebGLRenderingContext;assertCurrent:()=>void};maxBytes:number;stableTiles?:boolean;reserve:(bytes:number)=>(()=>void)|undefined}):{stage:{target:TiledLayerBuffer;scratch:RibbonStrokeScratch;assertCurrent:()=>void};commit:(rollbackErrors:unknown[])=>void;recover:()=>void;dispose:()=>void;bytes:number}{
 const bytes=estimateParticleWideReservation(args.tiles,args.maxBytes)
 args.authority.assertCurrent()
 const release=args.reserve(bytes)
 if(!release)throw Error('Wide Particle reservation unavailable')
 let released=false
 const releaseOnce=()=>{if(!released){release();released=true}}
 try{
  const stage=createParticle212FirstStage(args.target,args.tiles,args.scratch,args.pool,args.authority,args.maxBytes,true,args.stableTiles)
  const stableTiles=stage.stableMapping
  let disposed=false,cleanupFailed=false,committed=false,pendingRecovery=false,busy=false
  const retired:AccumulationBuffer[]=[]
  const exclusive=<T>(fn:()=>T):T=>{if(busy)throw Error('Wide Particle owner reentry');busy=true;try{return fn()}finally{busy=false}}
  const view=Object.freeze({target:stage.target,scratch:stage.scratch,assertCurrent:stage.assertCurrent})
  return {stage:view,bytes,commit:(rollbackErrors)=>exclusive(()=>{
   if(disposed||cleanupFailed||committed||pendingRecovery)throw Error('Wide Particle owner unavailable')
   const previousErrors=rollbackErrors.length
   try{retired.push(...commitParticleWideFirstStage(args.scratch,stage,rollbackErrors,args.tiles.map(tile=>tile.buffer),stableTiles));committed=true}
   catch(error){pendingRecovery=rollbackErrors.length>previousErrors;throw error}
  }),recover:()=>exclusive(()=>{
   if(disposed||cleanupFailed||committed||!pendingRecovery)throw Error('Wide Particle owner unavailable')
   stage.recover();pendingRecovery=false
  }),dispose:()=>exclusive(()=>{
   // Particle212 marks itself disposed before cleanup completes. A failed
   // discard cannot be retried safely; retain its reservation permanently.
   if(cleanupFailed)throw Error('Wide Particle cleanup failed; reservation retained')
   if(pendingRecovery)throw Error('Wide Particle recovery required before disposal')
   if(!disposed){try{stage.discard();disposed=true}catch(error){cleanupFailed=true;throw error}}
   // Shift only after successful destruction. A throwing destroy may already
   // have changed GL state, so do not retry an ambiguous operation.
   while(retired.length){try{retired[0].destroy();retired.shift()}catch(error){cleanupFailed=true;throw error}}
   releaseOnce()
  })}
 }
 catch(error){
  // Setup cleanup may have stopped after partially destroying an owner. Its
  // completion cannot be established by a caller holding a raw release
  // callback, so fail closed and retain the reservation.
  if(error instanceof Particle212StageSetupFailure)error.retainedReservation=undefined
  else releaseOnce()
  throw error
 }
}
