import { describe, expect, it } from 'vitest'

import { brushPhoto, TOOL_PHOTOS } from './toolTypeImages'

// The keys are cut out of glob paths by prefix length, so a move of this file
// that fixes the glob but not the prefix leaves every photo under a mangled
// key and the rail silently without pictures (#650 nearly shipped that).
describe('TOOL_PHOTOS', () => {
  it('is keyed by tool id', () => {
    expect(Object.keys(TOOL_PHOTOS)).toEqual(expect.arrayContaining(['pencil', 'charcoal', 'watercolor']))
  })
})

it('keeps the watercolor photo without overriding the original Krita preset', () => {
  expect(brushPhoto('brush:imported-0f6613dcb06e426cbc165a4b@31')).toBe(TOOL_PHOTOS.watercolor)
  expect(brushPhoto('brush:imported-982177a1a1f445dc3f773b5f@27')).toBeUndefined()
  expect(brushPhoto('native:pencil')).toBe(TOOL_PHOTOS.pencil)
})
