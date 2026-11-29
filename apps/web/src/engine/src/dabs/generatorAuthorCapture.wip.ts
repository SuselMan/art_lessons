import type { GeneratorInput264, GeneratorInputOperations264 } from '../../../../../../packages/shared/src/generatorInputOperations.wip'

/** Experimental capture: batches preserve input boundaries, including inputs
 * that produce no dabs. Drain only after the caller has accepted ownership. */
export class GeneratorAuthorCapture264 {
  private readonly batches: GeneratorInputOperations264[] = []
  private current: GeneratorInput264[] = []
  private count = 0
  append(input: GeneratorInput264): void {
    // Bounded until the author transport can drain accepted operations.
    if (this.count >= 65536) throw Error('Generator input capture exceeds experimental limit')
    if (this.current.length === 1024) {
      this.batches.push({version:1,operations:this.current})
      this.current = []
    }
    this.current.push({...input})
    this.count++
  }
  snapshot(): GeneratorInputOperations264[] {
    return [...this.batches, ...(this.current.length ? [{version:1 as const,operations:this.current}] : [])]
      .map(batch => ({version:1 as const,operations:batch.operations.map(input=>({...input}))}))
  }
}
