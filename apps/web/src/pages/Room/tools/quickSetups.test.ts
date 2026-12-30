import { describe, expect, it } from 'vitest'
import { defaultToolSettings } from '../../../lib/tools/toolSchemas'
import { parseSetups, reorder, sameShortcut, setupRings, setupPreview, sliderSnapshot, sliderTarget } from './quickSetups'

describe('quick setups', () => {
  it('shows saved paint separately from size, including zero opacity and liner widths', () => {
    expect(setupPreview({ tool: 'pencil', slot: 0, values: { size: 400, color: [1, 1, 1], opacity: 0 } }))
      .toMatchObject({ fill: [1, 1, 1], size: '400', opacity: 0 })
    expect(setupPreview({ tool: 'liner', slot: 1, values: { size: '0.05' } })?.size).toBe('0.05')
    expect(setupPreview({ tool: 'hand', slot: 2, values: {} })).toBeNull()
  })
  it('keeps the numeric size independent of the slider scale and omits paint for erasers', () => {
    expect(setupPreview({ tool: 'eraser', slot: 1, values: { size: 20 } }))
      .toEqual({ fill: null, stroke: null, size: '20', opacity: 1 })
  })
  it('honours disabled stroke and ignores the hidden fill on a line', () => {
    const values = { ...defaultToolSettings().shape, fillOn: true }
    expect(setupPreview({ tool: 'shape', slot: 0, values: { ...values, kind: 'line' } }))
      .toMatchObject({ stroke: values.strokeColor, fill: null, size: '4' })
    expect(setupPreview({ tool: 'shape', slot: 0, values: { ...values, kind: 'rectangle', strokeOn: false } }))
      .toMatchObject({ stroke: null, fill: values.fillColor, size: '' })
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
      null, { ...item, tool: 'unknown' }, { ...item, slot: -1 }, item, item, { ...item, tool: 'annotatePen' },
    ])).map(s => s.tool)).toEqual(['pencil', 'annotatePen'])
  })
  it('validates colors and shares slots only across different modes', () => {
    const color = { slot: 1, tool: 'color', values: { color: [0, .35, 1] }, annotations: false }
    const annotation = { ...color, annotations: true }
    expect(parseSetups(JSON.stringify([
      { ...color, values: { color: [0, -1, 0] } }, { ...color, values: { color: [1, 1] } },
      color, { slot: 1, tool: 'pencil', values: {} }, annotation, color,
    ]))).toEqual([color, annotation])
  })
  it('inserts in visual order and keeps gaps and settings intact', () => {
    const items = parseSetups(JSON.stringify([
      { slot: 0, tool: 'pencil', values: {} },
      { slot: 2, tool: 'color', values: { color: [1, 0, 0] }, annotations: false },
      { slot: 3, tool: 'hand', values: {} },
    ]))
    expect(reorder(items, 0, 3).map(s => [s.slot, s.tool])).toEqual([[3, 'pencil'], [2, 'color'], [0, 'hand']])
    expect(reorder(items, 2, 3, [3, 0, 2]).map(s => [s.slot, s.tool])).toEqual([[3, 'color'], [0, 'hand'], [2, 'pencil']])
    expect(reorder(items, 2, 3, [0, 2, 3]).map(s => [s.slot, s.tool])).toEqual([[0, 'pencil'], [2, 'hand'], [3, 'color']])
    expect(items[1].values.color).toEqual([1, 0, 0])
  })
  it('ignores slot and key order, but compares the complete shortcut', () => {
    const a = { tool: 'pencil' as const, slot: 1, values: { size: 12, color: [0, 0, 0] as [number, number, number] } }
    expect(sameShortcut(a, { ...a, slot: 2, values: { color: [0, 0, 0], size: 12 } })).toBe(true)
    expect(sameShortcut(a, { ...a, values: { ...a.values, opacity: 0.5 } })).toBe(false)
    const slider = sliderSnapshot('pencil', 'size', { ...defaultToolSettings().pencil, size: 12 }, 0)!
    expect(sameShortcut(slider, { ...slider, slot: 4 })).toBe(true)
    expect(sameShortcut(slider, { ...slider, values: { ...slider.values, value: 13 } })).toBe(false)
    expect(sameShortcut(slider, a)).toBe(false)
  })
  it('freezes slider positions and applies only compatible values', () => {
    const defaults = defaultToolSettings()
    const size = sliderSnapshot('pencil', 'size', { ...defaults.pencil, size: 20 }, 0)!
    const opacity = sliderSnapshot('pencil', 'opacity', { ...defaults.pencil, opacity: 0 }, 1)!
    const liner = sliderSnapshot('liner', 'size', defaults.liner, 2)!
    expect(size.values.position).toBeCloseTo(.5)
    expect(opacity.values.position).toBe(0)
    expect(sliderTarget(size, 'eraser', defaults.eraser)).toBe(true)
    expect(sliderTarget(size, 'liner', defaults.liner)).toBe(false)
    expect(sliderTarget(liner, 'pencil', defaults.pencil)).toBe(false)
    expect(sliderTarget(opacity, 'liner', defaults.liner)).toBe(true)
    const grade = sliderSnapshot('pencil', 'grade', { ...defaults.pencil, grade: '2B' }, 3)!
    expect(grade.values.text).toBe('2B')
    expect(sliderTarget(grade, 'colorPencil', defaults.colorPencil)).toBe(true)
    expect(sliderTarget(grade, 'eraser', defaults.eraser)).toBe(false)
    expect(parseSetups(JSON.stringify([grade]))).toEqual([grade])
    expect(parseSetups(JSON.stringify([size, opacity, liner]))).toEqual([size, opacity, liner])
  })
  it('rejects invalid slider fields, positions and types on reload', () => {
    const item = sliderSnapshot('pencil', 'opacity', defaultToolSettings().pencil, 0)!
    expect(parseSetups(JSON.stringify([
      { ...item, key: 'color' }, { ...item, source: 'other' },
      { ...item, values: { ...item.values, position: 2 } },
      { ...item, values: { ...item.values, value: '1' } },
    ]))).toEqual([])
  })
  it('restores large collections without a slot limit', () => {
    const entries = Array.from({ length: 1000 }, (_, slot) => ({
      tool: 'color', slot, annotations: false, values: { color: [slot / 1000, 0, 0] },
    }))
    expect(parseSetups(JSON.stringify(entries))).toEqual(entries)
  })
  it('decreases the angular step to keep the same spacing between rings and neighbours', () => {
    const points = setupRings({ x: 600, y: 600, width: 1200, height: 1200 }, 27)
    for (const ring of [0, 1, 2]) {
      const layer = points.filter(p => p.ring === ring).sort((a, b) => a.angle - b.angle)
      expect(layer).toHaveLength(7 + 2 * ring)
      for (const [i, p] of layer.entries()) {
        expect(Math.hypot(p.x, p.y)).toBeCloseTo(120 + 49 * ring)
        if (i) expect(Math.hypot(p.x - layer[i - 1].x, p.y - layer[i - 1].y)).toBeCloseTo(49, 0)
      }
    }
  })
  it('keeps seven separate touch targets in bounds at every corner', () => {
    for (const x of [92, 160, 228]) for (const y of [92, 240, 388]) {
      const points = setupRings({ x, y, width: 320, height: 480 }, 7)
      expect(points).toHaveLength(7)
      expect(points.every(p => p.ring === 0)).toBe(true)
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
