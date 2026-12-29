import { expect, it } from 'vitest'
import { setupRings } from '../tools/quickSetups'
import { setupZones } from './setupDrag'

it('keeps drop targets reachable beside full rings in a narrow landscape viewport', () => {
  const width = 568, height = 320
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
    const x = 92 + i * (width - 184) / 6, y = 92 + j * (height - 184) / 6
    const panel = { left: x - 92, top: y - 92, right: x + 92, bottom: y + 92 } as DOMRect
    const slots = setupRings({ x, y, width, height }, Infinity).map(p => ({ x: x + p.x, y: y + p.y }))
    const zones = setupZones(slots[0], panel, slots, width, height)!
    expect(zones).toBeDefined()
    const { replace, delete: trash, radius } = zones
    expect(Math.hypot(replace.x - trash.x, replace.y - trash.y)).toBeGreaterThan(2 * radius)
    for (const p of [replace, trash]) {
      expect(Math.min(p.x, width - p.x, p.y, height - p.y)).toBeGreaterThanOrEqual(radius)
      expect(Math.hypot(Math.max(0, Math.abs(p.x - x) - 92), Math.max(0, Math.abs(p.y - y) - 92))).toBeGreaterThanOrEqual(radius)
      expect(slots.every(s => Math.hypot(s.x - p.x, s.y - p.y) >= radius + 22)).toBe(true)
    }
  }
})
