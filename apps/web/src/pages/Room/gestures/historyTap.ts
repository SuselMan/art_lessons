/** A short chord of stationary fingertips, recognised only after the last release. */
export class HistoryTap {
  private contacts = new Map<number, { x: number; y: number }>()
  private started = 0
  private count = 0
  private invalid = false

  down(id: number, x: number, y: number, time: number, size: number) {
    if (!this.contacts.size) {
      this.started = time
      this.count = 0
      this.invalid = false
    }
    if (this.contacts.size !== this.count || size > 35 || time - this.started > 130) this.invalid = true
    this.contacts.set(id, { x, y })
    this.count++
  }

  move(id: number, x: number, y: number) {
    const start = this.contacts.get(id)
    if (start && Math.hypot(start.x - x, start.y - y) > 5) this.invalid = true
  }

  up(id: number, x: number, y: number, time: number) {
    this.move(id, x, y)
    if (!this.contacts.delete(id) || this.contacts.size || this.invalid || time - this.started > 260) return
    if (this.count === 2) return 'undo'
    if (this.count === 3) return 'redo'
  }

  cancel() {
    this.contacts.clear()
    this.invalid = true
  }
}
