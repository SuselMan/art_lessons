import { describe, expect, it } from 'vitest'

import {
  DEFAULT_MINIMAL_UI_TAP_MODE, clampSoundVolume, DEFAULT_FLOATING_PANEL_MODE, FLOATING_PANEL_MODES,
  floatingPanelVisible, isFloatingPanelMode, isMinimalUiTapMode, minimalUiActive,
  minimalUiAvailable, minimalUiTapsRequired,
} from './uiPreferences'

describe('minimal UI availability', () => {
  it('exists on tablets only', () => {
    expect(minimalUiAvailable('tablet')).toBe(true)
    expect(minimalUiAvailable('desktop')).toBe(false)
  })

  it('stays inactive on a desktop even when the stored setting is on', () => {
    // The setting is stored per browser, not per device family, so a value
    // set on a tablet can be read on a PC — where the mode has no way in and
    // no way out (#384).
    expect(minimalUiActive(true, 'tablet')).toBe(true)
    expect(minimalUiActive(true, 'desktop')).toBe(false)
    expect(minimalUiActive(false, 'tablet')).toBe(false)
  })
})

describe('minimal UI tap mode (#189)', () => {
  it('takes two taps by default', () => {
    expect(DEFAULT_MINIMAL_UI_TAP_MODE).toBe('double')
    expect(minimalUiTapsRequired(DEFAULT_MINIMAL_UI_TAP_MODE)).toBe(2)
    expect(minimalUiTapsRequired('single')).toBe(1)
  })

  it('accepts only the two known modes', () => {
    expect(isMinimalUiTapMode('single')).toBe(true)
    expect(isMinimalUiTapMode('double')).toBe(true)
    expect(isMinimalUiTapMode('triple')).toBe(false)
    expect(isMinimalUiTapMode(null)).toBe(false)
  })
})

describe('floating panel', () => {
  it('offers the same three options on every device and defaults to minimal', () => {
    expect(FLOATING_PANEL_MODES).toEqual(['always', 'minimal', 'never'])
    expect(DEFAULT_FLOATING_PANEL_MODE).toBe('minimal')
  })

  it.each([true, false])('follows the chrome state for both keyboard and touch (hidden=%s)', hidden => {
    expect(floatingPanelVisible('never', hidden)).toBe(false)
    expect(floatingPanelVisible('always', hidden)).toBe(true)
    expect(floatingPanelVisible('minimal', hidden)).toBe(hidden)
  })
})

describe('stored value guards', () => {
  it('accepts only the three known modes', () => {
    expect(isFloatingPanelMode('always')).toBe(true)
    expect(isFloatingPanelMode('minimal')).toBe(true)
    expect(isFloatingPanelMode('never')).toBe(true)
    expect(isFloatingPanelMode('sometimes')).toBe(false)
    expect(isFloatingPanelMode(null)).toBe(false)
  })

  it('clamps volume into the gain multiplier range', () => {
    expect(clampSoundVolume(0.5)).toBe(0.5)
    expect(clampSoundVolume(-1)).toBe(0)
    expect(clampSoundVolume(4)).toBe(1)
  })
})
