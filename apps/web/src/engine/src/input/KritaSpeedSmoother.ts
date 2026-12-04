/** Krita's default view-space speed estimator, driven by recorded browser
 * event timestamps. A duplicate position leaves the previous speed intact. */
export class KritaSpeedSmoother {
  private intervals: number[] = []
  private distances: number[] = []
  private previous: { x: number; y: number; time: number } | undefined
  private speed = 0

  start(x: number, y: number, time: number): void {
    this.previous = { x, y, time }
    this.distances = [0]
    this.speed = 0
  }

  update(x: number, y: number, time: number): number {
    const previous = this.previous
    if (!previous) {
      this.start(x, y, time)
      return 0
    }

    const distance = Math.hypot(x - previous.x, y - previous.y)
    if (distance <= 1e-12 || time < previous.time) return this.speed
    this.previous = { x, y, time }
    this.intervals.push(time - previous.time)
    if (this.intervals.length > 200) this.intervals.shift()
    this.distances.push(distance)
    if (this.distances.length > 512) this.distances.shift()

    let travelled = 0
    let events = 0
    for (let i = this.distances.length - 1; i >= 0; i--) {
      travelled += this.distances[i]
      events++
      if (events > 3 && travelled > 5) break
    }
    if (travelled <= 5) return this.speed

    const sorted = this.intervals.slice().sort((a, b) => a - b)
    const retained = Math.max(1, Math.round(sorted.length * 0.8))
    const lower = Math.round((sorted.length - retained) / 2)
    let intervalSum = 0
    for (let i = lower; i < lower + retained; i++) intervalSum += sorted[i]
    const elapsed = events * (intervalSum / retained)
    if (elapsed > 0) this.speed = travelled / elapsed
    return this.speed
  }

  fork(): KritaSpeedSmoother {
    const copy = new KritaSpeedSmoother()
    copy.intervals = this.intervals.slice()
    copy.distances = this.distances.slice()
    copy.previous = this.previous
    copy.speed = this.speed
    return copy
  }
}
