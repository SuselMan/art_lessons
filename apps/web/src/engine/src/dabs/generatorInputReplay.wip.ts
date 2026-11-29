import { advanceGeneratorInput264, type GeneratorInputOperations264 } from '../../../../../../packages/shared/src/generatorInputOperations.wip'
import type { DabSystem } from './DabSystem'
import type { Dab } from '@grafetto/shared'

/** Experimental sampler replay. Results retain one array per captured call,
 * including calls yielding no primary dab. Does not render or persist. */
export function replayGeneratorInput264(sampler:DabSystem,state:'initial'|'active'|'ended',batch:GeneratorInputOperations264):{state:'active'|'ended';requests:Dab[][]} {
 const next=advanceGeneratorInput264(state,batch)
 const requests=batch.operations.map(p=>{
   const pen={...(p.sourceTwist===undefined?{}:{sourceTwist:p.sourceTwist}),...(p.sourceTangentialPressure===undefined?{}:{sourceTangentialPressure:p.sourceTangentialPressure})}
   if(p.kind==='start')return sampler.startStroke(p.x,p.y,p.pressure,p.tiltX,p.tiltY,p.baseSize,p.speed,p.normalizedSpeed,p.time,pen)
   if(p.kind==='move')return sampler.continueStroke(p.x,p.y,p.pressure,p.tiltX,p.tiltY,p.baseSize,p.speed,p.normalizedSpeed,p.time,pen)
   return sampler.endStroke(p.baseSize,p.speed)
 })
 return {state:next,requests}
}
