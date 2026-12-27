import { describe, expect, it } from 'vitest'
import { defaultToolSettings } from '../../../lib/tools/toolSchemas'
import { parseSetups, SETUP_COUNT, setupOffset, setupPreview } from './quickSetups'

describe('quick setups', () => {
  it('shows saved paint on the size ring, including zero opacity and liner widths', () => {
    expect(setupPreview({ tool: 'pencil', slot: 0, values: { size: 400, color: [1, 1, 1], opacity: 0 } }))
      .toMatchObject({ fill: [1, 1, 1], size: '400', opacity: 0, fraction: 1 })
    expect(setupPreview({ tool: 'liner', slot: 1, values: { size: '0.05' } })?.size).toBe('0.05')
    expect(setupPreview({ tool: 'hand', slot: 2, values: {} })).toBeNull()
  })
  it('tracks the logarithmic slider from minimum to midpoint and maximum', () => {
    const fraction = (size: number) => setupPreview({ tool: 'pencil', slot: 0, values: { size } })?.fraction
    expect(fraction(1)).toBe(0)
    expect(fraction(20)).toBeCloseTo(0.5)
    expect(fraction(400)).toBe(1)
  })
  it('honours disabled stroke and ignores the hidden fill on a line', () => {
    const values = { ...defaultToolSettings().shape, fillOn: true }
    expect(setupPreview({ tool: 'shape', slot: 0, values: { ...values, kind: 'line' } }))
      .toMatchObject({ stroke: values.strokeColor, fill: null, size: '4' })
    expect(setupPreview({ tool: 'shape', slot: 0, values: { ...values, kind: 'rectangle', strokeOn: false } }))
      .toMatchObject({ stroke: null, fill: values.fillColor, size: '', fraction: 1 })
  })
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
