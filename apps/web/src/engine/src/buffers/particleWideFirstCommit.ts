import type {AccumulationBuffer} from './AccumulationBuffer'
import type {RibbonStrokeScratch} from './RibbonStrokeScratch'
import type {createParticle212FirstStage} from './particleMask212FirstStage'

/** Private wide-Particle first-request handoff with quarantine on rollback failure. */
export function commitParticleWideFirstStage(
 liveScratch:RibbonStrokeScratch,stage:ReturnType<typeof createParticle212FirstStage>,rollbackErrors:unknown[],replaced:readonly AccumulationBuffer[]=[],stableTiles?:ReadonlyMap<AccumulationBuffer,AccumulationBuffer>,
):readonly AccumulationBuffer[] {
 const releaseHandoff=stage.acquireHandoff()
 let retainHandoff=false
 try{
 liveScratch.particle212AssertSameScalars(stage.scratch)
 const buffers=stage.target.allResident().map(tile=>tile.buffer)
 const detach=stage.target.particle212PreparePrivateDetach(buffers)
 const target=stage.prepareTargetTransfer()
 const scratch=liveScratch.particleWidePrepareFirstAdoption(stage.scratch,replaced,stableTiles)
 scratch.validate();target.validate();detach.validate()
 let scratchApplied=false,targetApplied=false,detached=false
 const initialRollbackErrors=rollbackErrors.length
 try{
  scratch.adopt();scratchApplied=true
  let appliedScratch=liveScratch.particleWideFinalMappingStamp()
  // Treat a throwing publication as potentially applied; rollback or quarantine.
  targetApplied=true;const retired=target.apply()
  if(stableTiles)appliedScratch=liveScratch.particleWideFinalMappingStamp()
  appliedScratch()
  detach.detach();detached=true
  appliedScratch()
  return retired
 }catch(error){
  const retries:(()=>void)[]=[]
  if(detached)try{detach.revert()}catch(rollback){rollbackErrors.push(rollback);retries.push(detach.revert)}
  let targetRollbackFailure:unknown, targetRollbackFailed=false
  if(targetApplied)try{target.revert()}catch(rollback){targetRollbackFailed=true;targetRollbackFailure=rollback}
  if(scratchApplied)try{scratch.revert()}catch(rollback){rollbackErrors.push(rollback);retries.push(scratch.revert)}
  // apply() may have failed before publishing. Only forgive a failed revert
  // if the original target authority validates again after scratch rollback.
  if(targetRollbackFailed){
   try{target.validate()}catch{
    rollbackErrors.push(targetRollbackFailure)
    retries.push(()=>{try{target.revert()}catch{target.validate()}})
   }
  }
  if(rollbackErrors.length!==initialRollbackErrors){stage.quarantine(()=>{while(retries.length){retries[0]();retries.shift()}},releaseHandoff);retainHandoff=true}
  throw error
 }
 }finally{if(!retainHandoff)releaseHandoff()}
}
