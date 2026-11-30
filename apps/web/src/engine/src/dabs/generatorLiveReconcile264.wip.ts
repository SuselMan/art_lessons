import type { GeneratorInput264 } from '../../../../../../packages/shared/src/generatorInputOperations.wip'

/** Input-index watermark for one transient generator gesture. The confirmed
 * stream must match the live prefix before it can claim already painted ink. */
export class GeneratorLiveReconcile264 {
  private readonly inputs: GeneratorInput264[] = []
  private confirmed = 0
  private desynced = false

  appendLive(start: number, inputs: readonly GeneratorInput264[]): boolean {
    if (this.desynced || start !== this.inputs.length || this.inputs.length + inputs.length > 65537) {
      this.desynced = true
      return false
    }
    this.inputs.push(...inputs.map(input => ({ ...input })))
    return true
  }

  /** Returns how many confirmed inputs were already painted, or undefined
   * when replay must be rebuilt because the two streams disagree. */
  claimConfirmed(inputs: readonly GeneratorInput264[]): number | undefined {
    if (this.desynced) return undefined
    let overlap = 0
    while (overlap < inputs.length && this.confirmed + overlap < this.inputs.length) {
      const a = this.inputs[this.confirmed + overlap], b = inputs[overlap]
      const keys = new Set([...Object.keys(a), ...Object.keys(b)])
      if ([...keys].some(key => a[key as keyof GeneratorInput264] !== b[key as keyof GeneratorInput264])) {
        this.desynced = true
        return undefined
      }
      overlap++
    }
    this.confirmed += inputs.length
    // Confirmed data may overtake live. Later live packets cannot safely be
    // painted against the old watermark; the owner must use canonical replay.
    if (this.confirmed > this.inputs.length) this.desynced = true
    return overlap
  }
}
