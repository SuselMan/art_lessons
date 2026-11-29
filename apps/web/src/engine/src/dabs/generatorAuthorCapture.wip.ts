import type { GeneratorInput264, GeneratorInputOperations264 } from '../../../../../../packages/shared/src/generatorInputOperations.wip'

/** Experimental capture: batches preserve input boundaries, including inputs
 * that produce no dabs. Drain only after the caller has accepted ownership. */
export class GeneratorAuthorCapture264 {
  private readonly batches: GeneratorInputOperations264[] = []
  private current: GeneratorInput264[] = []
  private count = 0
  private transferring = false
  append(input: GeneratorInput264): void {
    if(this.transferring)throw Error('Generator input transfer is in progress')
    // Bounded until the author transport can drain accepted operations.
    if (this.count >= 65536) throw Error('Generator input capture exceeds experimental limit')
    if (this.current.length === 1024) {
      this.batches.push({version:1,operations:this.current})
      this.current = []
    }
    this.current.push({...input})
    this.count++
  }
  /** Transfer exactly the oldest batch after its consumer accepts it. */
  drain(accept: (batch: GeneratorInputOperations264) => void): boolean {
    if(this.transferring)throw Error('Generator input transfer is in progress')
    const batch=this.batches[0] ?? (this.current.length ? {version:1 as const,operations:this.current} : undefined)
    if(!batch)return false
    const copy:GeneratorInputOperations264={version:1,operations:batch.operations.map(input=>({...input}))}
    this.transferring=true
    try{accept(copy)}finally{this.transferring=false}
    if(this.batches.length)this.batches.shift()
    else this.current=[]
    this.count-=batch.operations.length
    return true
  }
  snapshot(): GeneratorInputOperations264[] {
    return [...this.batches, ...(this.current.length ? [{version:1 as const,operations:this.current}] : [])]
      .map(batch => ({version:1 as const,operations:batch.operations.map(input=>({...input}))}))
  }
}
