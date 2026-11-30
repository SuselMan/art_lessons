import type {AccumulationBuffer} from './AccumulationBuffer'
import type {TiledLayerBuffer} from './TiledLayerBuffer'
import type {RibbonStrokeScratch} from './RibbonStrokeScratch'
import type {createParticle212ContinuationStage} from './particleMask212FirstStage'

/** WIP, restricted continuation publication; not a public Painter entry. */
export function commitParticle212ContinuationStage(
 liveScratch:RibbonStrokeScratch,liveTiles:ReturnType<TiledLayerBuffer['resolveForPaint']>,
 stage:ReturnType<typeof createParticle212ContinuationStage>,unresolved:Map<AccumulationBuffer,unknown>,rollbackErrors:unknown[],
):readonly AccumulationBuffer[]{
 const unlock=stage.acquireHandoff();let retain=false
 try{
  const staged=stage.target.allResident(),secondary=stage.scratch.particle212PeekSecondary()
  if(!secondary||staged.length!==liveTiles.length)throw Error('Particle212 continuation commit scope rejected')
  const liveSecondary=liveScratch.particle212PeekSecondary()
  if(!liveSecondary)throw Error('Particle212 continuation live mask missing')
  liveScratch.particle212AssertSameScalars(stage.scratch);liveSecondary.scratch.particle212AssertSameScalars(secondary.scratch)
  const items=liveTiles.map(tile=>{
   const next=staged.find(t=>t.originX===tile.originX&&t.originY===tile.originY)
   const root=next&&stage.scratch.peek(next.buffer),mask=next&&secondary.tile(next.buffer),child=mask&&secondary.scratch.peek(mask)
   if(!next||!root||!mask||!child)throw Error('Particle212 continuation staged mapping missing')
   return {source:tile.buffer,target:next.buffer,root,mask,child}
  })
  const scratch=liveScratch.particle212PrepareScratchRebind(items,secondary.sampling,stage.scratch.brushBehavior,secondary.scratch.brushBehavior)
  const target=stage.prepareTargetTransfer(),detachTarget=stage.target.particle212PreparePrivateDetach(items.map(item=>item.target)),detachScratch=stage.scratch.particle212PrepareContinuationDetach(liveScratch)
  scratch.validate();target.validate();detachTarget.validate();detachScratch.validate()
  let scratchApplied=false,targetApplied=false,targetDetached=false,scratchDetached=false
  const initial=rollbackErrors.length
  try{
   scratch.apply();scratchApplied=true
   const appliedScratch=liveScratch.particle212FinalMappingStamp()
   const retired=target.apply();targetApplied=true;appliedScratch()
   detachTarget.detach();targetDetached=true;appliedScratch()
   detachScratch.detach();scratchDetached=true;appliedScratch()
   scratch.retire(unresolved)
   return retired
  }catch(error){
   const retries:(()=>void)[]=[]
   if(scratchDetached)try{detachScratch.revert()}catch(rollback){rollbackErrors.push(rollback);retries.push(detachScratch.revert)}
   if(targetDetached)try{detachTarget.revert()}catch(rollback){rollbackErrors.push(rollback);retries.push(detachTarget.revert)}
   if(targetApplied)try{target.revert()}catch(rollback){rollbackErrors.push(rollback);retries.push(target.revert)}
   if(scratchApplied)try{scratch.revert()}catch(rollback){rollbackErrors.push(rollback);retries.push(scratch.revert)}
   if(rollbackErrors.length!==initial){stage.quarantine(()=>{while(retries.length){retries[0]();retries.shift()}},unlock);retain=true}
   throw error
  }
 }finally{if(!retain)unlock()}
}
