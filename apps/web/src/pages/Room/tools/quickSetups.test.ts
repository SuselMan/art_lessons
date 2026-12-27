import { describe, expect, it } from 'vitest'
import { defaultToolSettings } from '../../../lib/tools/toolSchemas'
import { parseSetups, SETUP_COUNT, setupOffset } from './quickSetups'

describe('quick setups', () => {
  it('keeps hidden colors and explicit temporary modes after a round trip', () => {
    const defaults = defaultToolSettings()
    const items = [
      { slot: 2, tool: 'shape', values: { ...defaults.shape, kind: 'line', fillColor: [0.2, 0.6, 0.7] } },
      { slot: 1, tool: 'transform', values: { ...defaults.transform, keepProportions: false } },
    ]
    expect(parseSetups(JSON.stringify(items))).toEqual(items)
    expect(parseSetups(JSON.stringify([{ ...items[0], name: 'Line' }, items[1]]))).toEqual(items)
  })
  it('keeps imported brush diameters until the brush catalog is ready', () => {
    const values = { brush: 'imported-abcdef01', size: 0.6 }
    const items = parseSetups(JSON.stringify([
      { tool: 'digitalBrush', slot: 0, values },
      { tool: 'digitalBrush', slot: 1, values: { ...values, size: 0, sprayZeroDiameter: true } },
    ]))
    expect(items[0].values).toMatchObject(values)
    expect(items[1].values).toMatchObject({ ...values, size: 0, sprayZeroDiameter: true })
  })
  it('isolates annotations and skips corrupt or duplicate entries', () => {
    const item = { slot: 1, tool: 'pencil', values: {} }
    expect(parseSetups('{')).toEqual([])
    expect(parseSetups(JSON.stringify([
      null, { ...item, tool: 'unknown' }, { ...item, slot: 5 }, item, item, { ...item, tool: 'annotatePen' },
    ])).map(s => s.tool)).toEqual(['pencil', 'annotatePen'])
  })
  it('keeps five separate touch targets in bounds at every corner', () => {
    for (const x of [92, 160, 228]) for (const y of [92, 240, 388]) {
      const points = Array.from({ length: SETUP_COUNT }, (_, i) => setupOffset(i, x, y, 320, 480))
      points.forEach((point, index) => {
        expect(Math.abs(x + point.x - 160)).toBeLessThanOrEqual(136)
        expect(Math.abs(y + point.y - 240)).toBeLessThanOrEqual(216)
        for (const other of points.slice(0, index)) {
          expect(Math.hypot(point.x - other.x, point.y - other.y)).toBeGreaterThan(48)
        }
      })
    }
  })
})
