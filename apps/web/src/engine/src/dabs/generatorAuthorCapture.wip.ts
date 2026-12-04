import type { GeneratorInput264, GeneratorInputOperations264, GeneratorSamplerSettings264 } from '../../../../../../packages/shared/src/generatorInputOperations.wip'

/** Experimental capture: batches preserve input boundaries, including inputs
 * that produce no dabs. Drain only after the caller has accepted ownership. */
export class GeneratorAuthorCapture264 {
  private readonly batches: GeneratorInputOperations264[] = []
  private current: GeneratorInput264[] = []
  private count = 0
  private transferring = false
  private durableTransfer = false
  private sequence = 0
  private lastInput?: GeneratorInput264
  private settings?:GeneratorSamplerSettings264
  constructor(settings?:GeneratorSamplerSettings264) { if(settings)this.settings={...settings} }
  append(input: GeneratorInput264): void {
    if(this.transferring && !this.durableTransfer)throw Error('Generator input transfer is in progress')
    if (this.current.length === 1024) {
      this.batches.push({version:1,operations:this.current})
      this.current = []
    }
    this.current.push({...input})
    this.lastInput = {...input}
    this.count++
  }
  hasReadyBatch(): boolean { return this.batches.length > 0 || this.current.length > 0 && (this.current.length >= 1024 || this.lastInput?.kind === 'end') }
  get ended(): boolean { return this.lastInput?.kind === 'end' }
  /** Transfer exactly the oldest batch after its consumer accepts it. */
  drain(accept: (batch: GeneratorInputOperations264) => void): boolean {
    if(this.transferring)throw Error('Generator input transfer is in progress')
    const batch=this.batches[0] ?? (this.current.length ? {version:1 as const,operations:this.current} : undefined)
    if(!batch)return false
    const copy:GeneratorInputOperations264={version:1,sequence:this.sequence,operations:batch.operations.map(input=>({...input})),...(this.settings?{sampler:{...this.settings}}:{})}
    this.transferring=true
    try{accept(copy)}finally{this.transferring=false}
    if(this.batches.length)this.batches.shift()
    else this.current=[]
    this.count-=batch.operations.length
    this.sequence++
    this.settings=undefined
    return true
  }
  /** Keep capture ownership until durable transport explicitly accepts it. */
  async drainDurable(accept: (batch: GeneratorInputOperations264) => Promise<void>): Promise<boolean> {
    if(this.transferring)throw Error('Generator input transfer is in progress')
    if(!this.batches.length && this.current.length && this.hasReadyBatch()) {
      this.batches.push({version:1,operations:this.current})
      this.current=[]
    }
    const batch=this.batches[0]
    if(!batch)return false
    const copy:GeneratorInputOperations264={version:1,sequence:this.sequence,operations:batch.operations.map(input=>({...input})),...(this.settings?{sampler:{...this.settings}}:{})}
    this.transferring=true
    this.durableTransfer=true
    try {
      await accept(copy)
      this.batches.shift()
      this.count-=batch.operations.length
      this.sequence++
      this.settings=undefined
      return true
    } finally { this.durableTransfer=false; this.transferring=false }
  }
  snapshot(): GeneratorInputOperations264[] {
    return [...this.batches, ...(this.current.length ? [{version:1 as const,operations:this.current}] : [])]
      .map((batch,index) => ({version:1 as const,operations:batch.operations.map(input=>({...input})),...(index===0 && this.settings?{sampler:{...this.settings}}:{})}))
  }
  /** Cancellation retains the accepted prefix and ends at its last input. */
  finishCancelled(): boolean {
    // The accepted prefix may already belong to the durable outbox. Keep the
    // final input separately so cancellation can still append its END.
    const last=this.lastInput
    if(!last)return false
    if(last.kind!=='end')this.append({...last,kind:'end'})
    return true
  }
}
