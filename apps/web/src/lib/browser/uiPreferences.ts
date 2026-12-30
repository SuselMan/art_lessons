import type { DeviceType } from './deviceType'

/** Where the floating tool cluster (#157) is allowed to appear:
 *  - `always` — visible whether or not the rest of the chrome is showing,
 *  - `minimal` — only while minimal UI has hidden the chrome (its original
 *    behaviour, when it was the replacement toolkit for that mode and nothing
 *    else),
 *  - `never`.
 *
 *  The keyboard shortcut can hide the chrome on desktop too. */
export type FloatingPanelMode = 'always' | 'minimal' | 'never'

export const FLOATING_PANEL_MODES: readonly FloatingPanelMode[] = ['always', 'minimal', 'never']

/** Today's behaviour, kept as the default on purpose (#321): before this
 *  setting existed the panel appeared only in minimal UI, and minimal UI was
 *  an off-by-default experiment — so a browser that has never touched these
 *  settings behaves exactly as it did. */
export const DEFAULT_FLOATING_PANEL_MODE: FloatingPanelMode = 'minimal'

export const QUICK_ACTION_MODES = ['everywhere', 'floating', 'off'] as const
export type QuickActionMode = typeof QUICK_ACTION_MODES[number]
export const DEFAULT_QUICK_ACTION_MODE: QuickActionMode = 'floating'

export const DEFAULT_SOUND_VOLUME = 0.7

export function isFloatingPanelMode(value: unknown): value is FloatingPanelMode {
  return FLOATING_PANEL_MODES.includes(value as FloatingPanelMode)
}

export function clampSoundVolume(volume: number): number {
  return Math.min(1, Math.max(0, volume))
}

/** Only the canvas tap gesture is tablet-specific. */
export function minimalUiAvailable(deviceType: DeviceType): boolean {
  return deviceType === 'tablet'
}

/** Is the tap gesture enabled on this device? */
export function minimalUiActive(minimalUi: boolean, deviceType: DeviceType): boolean {
  return minimalUi && minimalUiAvailable(deviceType)
}

/** How many taps on the canvas it takes to toggle minimal UI (#189).
 *
 *  `double` is the default and `single` is the old behaviour, kept as a
 *  choice rather than removed: a single tap is the cheaper gesture and some
 *  people never trip it, but it is also what the drawing hand produces by
 *  accident — a resting knuckle that happens to lift without sliding is a
 *  tap by every measure this app can take, and it made the whole chrome
 *  disappear mid-stroke. */
export type MinimalUiTapMode = 'single' | 'double'

export const MINIMAL_UI_TAP_MODES: readonly MinimalUiTapMode[] = ['single', 'double']

export const DEFAULT_MINIMAL_UI_TAP_MODE: MinimalUiTapMode = 'double'

export function isMinimalUiTapMode(value: unknown): value is MinimalUiTapMode {
  return value === 'single' || value === 'double'
}

/** The tap count the recognizer has to see before it toggles anything. */
export function minimalUiTapsRequired(mode: MinimalUiTapMode): number {
  return mode === 'double' ? 2 : 1
}

/** The one place that decides whether the floating panel is on screen.
 *  `uiHidden` is the live minimal-UI state (chrome currently hidden), not the
 *  setting. */
export function floatingPanelVisible(
  mode: FloatingPanelMode,
  uiHidden: boolean,
): boolean {
  if (mode === 'never') return false
  if (mode === 'always') return true
  return uiHidden
}

/** Preferred dock layout, stored per browser rather than per room (#836). */
export type Handedness = 'right' | 'left'

export const HANDEDNESS_OPTIONS: readonly Handedness[] = ['right', 'left']

export function isHandedness(value: unknown): value is Handedness {
  return value === 'right' || value === 'left'
}
