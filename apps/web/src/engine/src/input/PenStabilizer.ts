import type { PointerData } from './PointerInput'

/** One filter per pen stroke. Keep the hardware pressure, tilt and speed samples. */
export class PenStabilizer {
  private raw: PointerData
  private previous: PointerData
  private readonly strength: number

  constructor(previous: PointerData, strength: number) {
    this.previous = previous
    this.strength = strength
    this.raw = previous
  }

  move(sample: PointerData): PointerData {
    this.raw = sample
    const prev = this.previous
    const dt = Math.max(1, sample.timeStamp - prev.timeStamp)
    const weight = -Math.expm1(-dt / (this.strength * 0.35))
    this.previous = { ...sample, x: prev.x + weight * (sample.x - prev.x), y: prev.y + weight * (sample.y - prev.y) }
    return this.previous
  }

  endpoint() {
    if (this.raw.x !== this.previous.x || this.raw.y !== this.previous.y) return this.raw
  }
}
