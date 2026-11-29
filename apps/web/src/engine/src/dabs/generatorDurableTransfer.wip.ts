import type { StrokeOperation } from '../../../../../../packages/shared/src/stroke'
import type { GeneratorInputOperations264 } from '../../../../../../packages/shared/src/generatorInputOperations.wip'
import type { GeneratorAuthorCapture264 } from './generatorAuthorCapture.wip'

/** One gesture owns this transfer until all target-layer writes succeed. */
export class GeneratorDurableTransfer264 {
  private ids = new Map<number, Map<string, string>>()
  private accepted = new Map<number, Set<string>>()
  constructor(private readonly capture: GeneratorAuthorCapture264, private readonly base: StrokeOperation,
    private readonly layers: readonly string[], private readonly makeId: () => string,
    private readonly send: (op: StrokeOperation) => Promise<void>) {}

  async drain(): Promise<void> {
    while (await this.capture.drainDurable(batch => this.sendBatch(batch))) { /* ownership moves only on durable acceptance */ }
  }
  private async sendBatch(batch: GeneratorInputOperations264): Promise<void> {
    if (batch.sequence === undefined) throw Error('generator transfer: missing sequence')
    const n = batch.sequence
    let ids = this.ids.get(n), accepted = this.accepted.get(n)
    if (!ids) { ids = new Map(); this.ids.set(n, ids) }
    if (!accepted) { accepted = new Set(); this.accepted.set(n, accepted) }
    for (const layerId of this.layers) {
      if (accepted.has(layerId)) continue
      let id = ids.get(layerId)
      if (!id) { id = this.makeId(); ids.set(layerId, id) }
      const end = batch.operations.at(-1)?.kind === 'end'
      await this.send({ ...this.base, id, layerId, generatorInput264: batch, ...(end ? { strokeEnd: true } : {}) })
      accepted.add(layerId)
    }
    this.ids.delete(n)
    this.accepted.delete(n)
  }
}
