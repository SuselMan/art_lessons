import type { GeneratorInput264 } from '../../../../../../packages/shared/src/generatorInputOperations.wip'

/** Input-index watermark for one transient generator gesture. The confirmed
 * stream must match the live prefix before it can claim already painted ink. */
export class GeneratorLiveReconcile264 {
  private readonly inputs: GeneratorInput264[] = []
  private confirmed = 0
  private live = 0
  private desynced = false

  appendLive(start: number, inputs: readonly GeneratorInput264[]): boolean {
    return this.claimLive(start, inputs) !== undefined
  }

  /** Number of inputs already painted by confirmed operations. The caller
   * paints only the suffix, through the same sampler as confirmed input. */
  claimLive(start: number, inputs: readonly GeneratorInput264[]): number | undefined {
    if (this.desynced || start !== this.live || !Number.isSafeInteger(start + inputs.length)) {
      this.desynced = true
      return undefined
    }
    const overlap = this.record(start, inputs)
    if (overlap === undefined) return undefined
    this.live += inputs.length
    return overlap
  }

  private record(start: number, inputs: readonly GeneratorInput264[]): number | undefined {
    let overlap = 0
    while (overlap < inputs.length && start + overlap < this.inputs.length) {
      const a = this.inputs[start + overlap], b = inputs[overlap]
      const keys = new Set([...Object.keys(a), ...Object.keys(b)])
      if ([...keys].some(key => a[key as keyof GeneratorInput264] !== b[key as keyof GeneratorInput264])) {
        this.desynced = true
        return undefined
      }
      overlap++
    }
    this.inputs.push(...inputs.slice(overlap).map(input => ({ ...input })))
    return overlap
  }

  /** Returns how many confirmed inputs were already painted, or undefined
   * when replay must be rebuilt because the two streams disagree. */
  claimConfirmed(inputs: readonly GeneratorInput264[]): number | undefined {
    if (this.desynced) return undefined
    if (!Number.isSafeInteger(this.confirmed + inputs.length)) { this.desynced = true; return undefined }
    const overlap = this.record(this.confirmed, inputs)
    if (overlap === undefined) return undefined
    this.confirmed += inputs.length
    return overlap
  }
}
