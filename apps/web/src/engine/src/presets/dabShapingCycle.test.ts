import { shapingForTool } from './dabShaping'

import { describe, expect, it } from 'vitest'

describe('#489 shapingForTool with no angle config', () => {
  it('every tool builds without one', () => {
    for (const tool of ['pencil', 'marker', 'brushPen', 'digitalBrush', 'charcoal', 'liner'] as const) {
      expect(() => shapingForTool(tool, undefined)).not.toThrow()
    }
  })
})
