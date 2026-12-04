import type {StrokeOperation} from '@grafetto/shared'
import {advanceGeneratorInput264, type GeneratorInputOperations264} from '../../../../../../packages/shared/src/generatorInputOperations.wip'

/** Constructs an operation-only chunk without publishing it. The caller must
 * durably accept it before committing the author capture's drain. */
export function generatorInputChunk264(
 base:StrokeOperation, batch:GeneratorInputOperations264, state:'initial'|'active'|'ended', id:string,
):{operation:StrokeOperation; state:'active'|'ended'} {
 if(!id || !base.strokeId || base.tool!=='digitalBrush')throw Error('generator input: missing stroke identity')
 const next=advanceGeneratorInput264(state,batch)
 const {dabs: _dabs,dabsPacked: _packed,strokeEndSample: _end,strokeEndSamplePacked: _packedEnd,strokeEnd: _strokeEnd,generatorInput264: _previous,...rest}=base
 return {operation:{...rest,id,generatorInput264:{version:1,operations:batch.operations.map(input=>({...input})),...(batch.sampler?{sampler:{...batch.sampler}}:{})},...(next==='ended'?{strokeEnd:true}:{})},state:next}
}
