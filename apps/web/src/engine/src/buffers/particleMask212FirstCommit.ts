import type {AccumulationBuffer} from './AccumulationBuffer'
import type {RibbonStrokeScratch} from './RibbonStrokeScratch'
import type {createParticle212FirstStage} from './particleMask212FirstStage'

/** WIP restricted first-request handoff. Not a public Painter entry: metadata,
 * cross-owner reentrancy and rollback-failure recovery remain unresolved. */
export function commitParticle212FirstStage(
 liveScratch:RibbonStrokeScratch,stage:ReturnType<typeof createParticle212FirstStage>,rollbackErrors:unknown[],
):readonly AccumulationBuffer[] {
 const releaseHandoff=stage.acquireHandoff()
 let retainHandoff=false
 try{
 liveScratch.particle212AssertSameScalars(stage.scratch)
 const buffers=stage.target.allResident().map(tile=>tile.buffer)
 const detach=stage.target.particle212PreparePrivateDetach(buffers)
 const target=stage.prepareTargetTransfer()
 const scratch=liveScratch.particle212PrepareFirstAdoption(stage.scratch)
 scratch.validate();target.validate();detach.validate()
 let scratchApplied=false,targetApplied=false,detached=false
 const initialRollbackErrors=rollbackErrors.length
 try{
  scratch.adopt();scratchApplied=true
  const appliedScratch=liveScratch.particle212FinalMappingStamp()
  const retired=target.apply();targetApplied=true
  appliedScratch()
  detach.detach();detached=true
  appliedScratch()
  return retired
 }catch(error){
  const retries:(()=>void)[]=[]
  if(detached)try{detach.revert()}catch(rollback){rollbackErrors.push(rollback);retries.push(detach.revert)}
  if(targetApplied)try{target.revert()}catch(rollback){rollbackErrors.push(rollback);retries.push(target.revert)}
  if(scratchApplied)try{scratch.revert()}catch(rollback){rollbackErrors.push(rollback);retries.push(scratch.revert)}
  if(rollbackErrors.length!==initialRollbackErrors){stage.quarantine(()=>{while(retries.length){retries[0]();retries.shift()}},releaseHandoff);retainHandoff=true}
  throw error
 }
 }finally{if(!retainHandoff)releaseHandoff()}
}
