import { advanceGeneratorInput264, type GeneratorInputOperations264 } from '../../../../../../packages/shared/src/generatorInputOperations.wip'
import type { DabSystem } from './DabSystem'
import type { Dab } from '@grafetto/shared'

/** Experimental sampler replay. Results retain one array per captured call,
 * including calls yielding no primary dab. Does not render or persist. */
export function replayGeneratorInput264(sampler:DabSystem,state:'initial'|'active'|'ended',batch:GeneratorInputOperations264,onOperation?:(input:GeneratorInputOperations264['operations'][number],requests:readonly Dab[],childInput:readonly Dab[])=>void,childSampler?:DabSystem):{state:'active'|'ended';requests:Dab[][]} {
 const next=advanceGeneratorInput264(state,batch)
 const requests=batch.operations.map(p=>{
   let result:Dab[]
   const pen={...(p.sourceTwist===undefined?{}:{sourceTwist:p.sourceTwist}),...(p.sourceTangentialPressure===undefined?{}:{sourceTangentialPressure:p.sourceTangentialPressure})}
   if(p.kind==='start')result=sampler.startStroke(p.x,p.y,p.pressure,p.tiltX,p.tiltY,p.baseSize,p.speed,p.normalizedSpeed,p.time,pen)
   else if(p.kind==='move')result=sampler.continueStroke(p.x,p.y,p.pressure,p.tiltX,p.tiltY,p.baseSize,p.speed,p.normalizedSpeed,p.time,pen)
   else result=sampler.endStroke(p.baseSize,p.speed)
   const child=childSampler?.generatorRawPoint264(p.kind,p.x,p.y,p.pressure,p.tiltX,p.tiltY,p.baseSize,p.speed,p.normalizedSpeed,p.time,pen)??[]
   onOperation?.(p,result,child)
   return result
 })
 return {state:next,requests}
}
