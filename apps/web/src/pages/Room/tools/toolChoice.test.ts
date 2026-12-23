import { describe, expect, it } from 'vitest'

import { GLAZE_ID } from '@grafetto/shared'
import { orderedMaterials, drawingGroupToolFor, fallbackToolFor, toggledTool } from './toolChoice'

describe('fallbackToolFor', () => {
  it('is the pencil for an unrestricted room', () => {
    expect(fallbackToolFor(undefined)).toBe('pencil')
  })

  it('is the first material the room offers, never a tool that cannot draw', () => {
    expect(fallbackToolFor(['eyedropper', 'eraser', 'watercolor', 'charcoal'])).toBe('charcoal')
  })
})

describe('drawingGroupToolFor', () => {
  it('follows the last material in hand while the room offers it', () => {
    expect(drawingGroupToolFor('marker', undefined)).toBe('marker')
    expect(drawingGroupToolFor('marker', ['marker', 'pencil'])).toBe('marker')
  })

  it('shows what the room does offer once that material is withdrawn', () => {
    expect(drawingGroupToolFor('pencil', ['eraser', 'liner', 'charcoal'])).toBe('charcoal')
  })
})

describe('toggledTool', () => {
  it('takes the pressed tool when another one is in hand', () => {
    expect(toggledTool('pencil', 'eraser', 'pencil', undefined)).toBe('eraser')
  })

  it('goes back to the drawing tool on a second press', () => {
    expect(toggledTool('eraser', 'eraser', 'charcoal', undefined)).toBe('charcoal')
  })

  it('goes to the fallback when the drawing tool has been switched off since', () => {
    expect(toggledTool('eraser', 'eraser', 'pencil', ['eraser', 'liner'])).toBe('liner')
  })
})

it('interleaves watercolor and native tools, preserving the rest and respecting exclusions', () => {
  const water = `digital:${GLAZE_ID}`
  const order = (values: string[]) => orderedMaterials(values.map(value => ({ value }))).map(o => o.value)
  expect(order(['pencil', 'charcoal', 'liner', 'marker', 'brushPen', 'z', water, 'a']))
    .toEqual(['pencil', 'liner', 'marker', 'brushPen', water, 'charcoal', 'z', 'a'])
  expect(order(['charcoal', 'brushPen'])).toEqual(['brushPen', 'charcoal'])
})
