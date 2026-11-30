/** Experimental capture for generator replay. Not admitted by the public protocol. */
export type GeneratorInput264 = {
  kind: 'start' | 'move' | 'end'
  x: number; y: number; pressure: number; tiltX: number; tiltY: number
  baseSize: number; speed: number; time: number
  normalizedSpeed?: number; sourceTwist?: number; sourceTangentialPressure?: number
}
/** Latched author settings needed to rebuild the sampler, recorded once on start. */
export type GeneratorSamplerSettings264 = {
  cameraAngle:number; nibAngle:number; initialDirection:number; opacity:number; initialSize:number
  nibAnchor:'canvas'|'screen'|'barrel'; tiltResponse:'restrained'|'smooth'|'linear'
}
export type GeneratorInputOperations264 = { version: 1; operations: GeneratorInput264[]; sampler?:GeneratorSamplerSettings264; sequence?:number }
export function isGeneratorSamplerSettings264(value:unknown):value is GeneratorSamplerSettings264 {
  if(!value || typeof value!=='object' || Array.isArray(value))return false
  const v=value as Record<string,unknown>
  return Object.keys(v).length===7 && ['cameraAngle','nibAngle','initialDirection'].every(k=>typeof v[k]==='number' && Number.isFinite(v[k]))
    && typeof v.initialSize==='number' && Number.isFinite(v.initialSize) && v.initialSize>=0 && v.initialSize<=100000
    && typeof v.opacity==='number' && Number.isFinite(v.opacity) && v.opacity>=0 && v.opacity<=1
    && ['canvas','screen','barrel'].includes(v.nibAnchor as string)
    && ['restrained','smooth','linear'].includes(v.tiltResponse as string)
}
const required = ['kind','x','y','pressure','tiltX','tiltY','baseSize','speed','time'] as const
const optional = ['normalizedSpeed','sourceTwist','sourceTangentialPressure'] as const
const fields: readonly string[] = [...required,...optional]
const numberIn = (n:unknown,min:number,max:number):n is number => typeof n==='number' && Number.isFinite(n) && n>=min && n<=max
/** Reject unknown fields and unbounded batches before replay or allocation. */
export function isGeneratorInputOperations264(value:unknown):value is GeneratorInputOperations264 {
  if(!value || typeof value!=='object' || Array.isArray(value))return false
  const v=value as Record<string,unknown>
  if(Object.keys(v).some(k=>!['version','operations','sampler','sequence'].includes(k)) || v.sequence!==undefined && (!Number.isSafeInteger(v.sequence) || (v.sequence as number)<0) || v.sampler!==undefined && !isGeneratorSamplerSettings264(v.sampler) || v.version!==1 || !Array.isArray(v.operations) || v.operations.length<1 || v.operations.length>1024)return false
  return v.operations.every((item:unknown)=>{
    if(!item || typeof item!=='object' || Array.isArray(item))return false
    const p=item as Record<string,unknown>
    if(Object.keys(p).some(k=>!fields.includes(k)) || required.some(k=>!Object.hasOwn(p,k)))return false
    return (p.kind==='start'||p.kind==='move'||p.kind==='end')
      && numberIn(p.x,-1e8,1e8) && numberIn(p.y,-1e8,1e8) && numberIn(p.pressure,0,1)
      && numberIn(p.tiltX,-90,90) && numberIn(p.tiltY,-90,90) && numberIn(p.baseSize,0,100000)
      && numberIn(p.speed,0,1e8) && numberIn(p.time,0,86400000)
      && (p.normalizedSpeed===undefined || numberIn(p.normalizedSpeed,0,1))
      && (p.sourceTwist===undefined || numberIn(p.sourceTwist,0,359.99999999999994))
      && (p.sourceTangentialPressure===undefined || numberIn(p.sourceTangentialPressure,0,1))
  })
}

/** Validate boundaries across chunks before mutating an input sampler. */
export function advanceGeneratorInput264(
  state: 'initial' | 'active' | 'ended', batch: GeneratorInputOperations264,
): 'active' | 'ended' {
  if(!isGeneratorInputOperations264(batch))throw Error('generator input: invalid batch')
  if(batch.sampler!==undefined && state!=='initial')throw Error('generator input: sampler settings after start')
  let next: 'initial' | 'active' | 'ended' = state
  for(const operation of batch.operations){
    if(next==='initial' && operation.kind==='start')next='active'
    else if(next==='active' && operation.kind==='move')continue
    else if(next==='active' && operation.kind==='end')next='ended'
    else throw Error('generator input: invalid operation order')
  }
  if(next==='initial')throw Error('generator input: missing start')
  return next
}

/** Stateless envelope validation; ordering across chunks must additionally be
 * checked by the replay owner with advanceGeneratorInput264. */
export function isGeneratorInputStrokeChunk264(value:unknown):boolean {
  if(!value || typeof value!=='object' || Array.isArray(value))return false
  const op=value as Record<string,unknown>
  if(op.type!=='stroke' || op.tool!=='digitalBrush' || typeof op.strokeId!=='string' || !op.strokeId || op.dabs!==undefined || op.dabsPacked!==undefined || op.strokeEndSample!==undefined || op.strokeEndSamplePacked!==undefined || !isGeneratorInputOperations264(op.generatorInput264))return false
  const operations=op.generatorInput264.operations
  if(operations.some((item,index)=>item.kind==='start' && index!==0 || item.kind==='end' && index!==operations.length-1))return false
  return (op.strokeEnd===true)===(operations[operations.length-1].kind==='end') && (op.strokeEnd===undefined || op.strokeEnd===true)
}

/** Transient delivery uses input offsets rather than durable batch sequence,
 * since a durable batch may end at a different boundary from a live packet. */
export type GeneratorLiveInput264 = { start: number; batch: GeneratorInputOperations264 }
export function isGeneratorLiveInput264(value: unknown): value is GeneratorLiveInput264 {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const v=value as Record<string,unknown>
  if (Object.keys(v).some(k=>k!=='start' && k!=='batch') || !Number.isSafeInteger(v.start) || (v.start as number)<0 || (v.start as number)>65536 || !isGeneratorInputOperations264(v.batch)) return false
  const batch=v.batch
  return batch.sequence===undefined && (v.start as number)+batch.operations.length<=65537
    && ((v.start===0) === (batch.sampler!==undefined))
    && (v.start!==0 || batch.operations[0].kind==='start')
    && batch.operations.every((input,index)=>input.kind!=='start' || v.start===0 && index===0)
    && batch.operations.every((input,index)=>input.kind!=='end' || index===batch.operations.length-1)
}
