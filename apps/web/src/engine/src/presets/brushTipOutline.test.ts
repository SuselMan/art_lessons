import { expect, it } from 'vitest'

import { brushTipOutline } from './brushTipOutline'
import { DIGITAL_BRUSHES } from './digitalBrushPresets'
import { installBrushLibrary, installBrushPixels } from './importedBrushes'

it('uses the loaded packed tip shape, preserving its transparent corner and centered aspect', () => {
  const mask = `asset:${'b'.repeat(64)}` as const
  const descriptor = {
    ...DIGITAL_BRUSHES[0],
    id: 'imported-bbbbbbbbbbbbbbbb',
    tip: {
      ...DIGITAL_BRUSHES[0].tip,
      kind: 'bitmap' as const,
      mask,
      packedImage: { width: 4, height: 2 },
    },
  }
  installBrushLibrary({
    schemaVersion: 1, assets: [], skipped: [],
    brushes: [{ descriptor, name: 'L-shaped tip', source: 'qa', warnings: [] }],
  })
  const preset = `brush:${descriptor.id}@${descriptor.version}`
  expect(brushTipOutline(preset)).toBe('')
  installBrushPixels(mask, new Uint8Array([
    255, 0, 0, 0,
    255, 255, 255, 255,
    0, 0, 0, 0,
    0, 0, 0, 0,
  ]))

  const outline = brushTipOutline(preset)
  expect(outline).toContain('M0 12h1')
  expect(outline).toContain('M12 24h1')
  expect(outline).toContain('M47 36h1')
  expect(outline).not.toContain('M47 12h1')
  expect(outline).not.toContain('M0 0h1')
})
