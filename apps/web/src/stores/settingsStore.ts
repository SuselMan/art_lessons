import type { Symmetry } from '../engine'
import { create } from 'zustand'

import { isPaperType, type PaperType } from '@grafetto/shared'

import {
  IDENTITY_PRESSURE_CALIBRATION, isPressureCalibration, type PressureCalibration,
} from '../lib/input/pressureCalibration'

import {
  DEFAULT_COLOR_PICKER_MODE,
  isColorPickerMode,
  type ColorPickerMode,
} from '../lib/browser/colorPickerMode'
import {
  DEFAULT_PANEL_LAYOUT, parsePanelLayout, serializePanelLayout, type PanelLayout,
} from '../lib/browser/panelLayout'
import {
  DEVICE_TYPE_STORAGE_KEY, detectDeviceType, isCompactPreference, isDeviceType,
  type CompactPreference, type DeviceType,
} from '../lib/browser/deviceType'
import { getHotkeyBindings, setHotkeyBindings, type HotkeyBinding } from '../lib/input/hotkeys'
import {
  DEFAULT_QUICK_ACTION_MODE, QUICK_ACTION_MODES, type QuickActionMode,
  DEFAULT_FLOATING_PANEL_MODE, DEFAULT_MINIMAL_UI_TAP_MODE, DEFAULT_SOUND_VOLUME, clampSoundVolume,
  isFloatingPanelMode, isHandedness, isMinimalUiTapMode, type Handedness, type FloatingPanelMode, type MinimalUiTapMode,
} from '../lib/browser/uiPreferences'
import { applyTheme, initialTheme, THEME_STORAGE_KEY, type Theme } from '../lib/browser/theme'
import { initialLocale, saveLocale } from '../lib/browser/locale'
import type { Locale } from '../i18n/core/locale'

// App-wide user preferences (#208) — settings that belong to the person, not
// to a drawing: language today, likely theme and similar later.
//
// Deliberately a *separate* store from `roomStore`, even though the project
// otherwise keeps one global store: `resetRoomStore()` replaces the whole
// room-store state on every Room mount (see its own doc comment), which
// would silently reset a preference like the chosen language every time a
// room is opened. These outlive any single room, so they need a container
// that is never reset.
//
// Same `al_` localStorage prefix as every other client-side preference in
// this app (hotkeys, panel position, one-time hints).
const LESSONS_VIEW_STORAGE_KEY = 'al_lessons_view'
const COMPACT_STORAGE_KEY = 'al_compact_layout'
const COLOR_PICKER_MODE_STORAGE_KEY = 'al_color_picker_mode'
const LAST_PAPER_TYPE_STORAGE_KEY = 'al_last_paper_type'
const SOUND_ENABLED_STORAGE_KEY = 'al_sound_enabled'
const SOUND_VOLUME_STORAGE_KEY = 'al_sound_volume'
const MINIMAL_UI_STORAGE_KEY = 'al_minimal_ui'
const MINIMAL_UI_HIDE_HEADER_KEY = 'al_minimal_ui_hide_header'
const MINIMAL_UI_TAP_STORAGE_KEY = 'al_minimal_ui_tap'
const QUICK_ACTIONS_STORAGE_KEY = 'al_quick_actions'
const FLOATING_PANEL_STORAGE_KEY = 'al_floating_panel'
const FLOATING_PANEL_LAYOUT_STORAGE_KEY = 'al_floating_panel_layout'
const HANDEDNESS_STORAGE_KEY = 'al_handedness'
const PRESSURE_CALIBRATION_STORAGE_KEY = 'al_pressure_calibration'

/** How the My Lessons list is laid out: 'grid' = the thumbnail tiles this
 *  page has always used, 'list' = compact horizontal rows with a small
 *  preview, for scanning a long list of rooms rather than recognising one by
 *  its drawing. A per-person preference, not a per-room one, so it lives
 *  here next to the language rather than in `roomStore` (which is wiped on
 *  every Room mount). */
export type LessonsView = 'grid' | 'list'

function isLessonsView(value: unknown): value is LessonsView {
  return value === 'grid' || value === 'list'
}

function initialLessonsView(): LessonsView {
  if (typeof window === 'undefined') return 'grid'
  const raw = localStorage.getItem(LESSONS_VIEW_STORAGE_KEY)
  return isLessonsView(raw) ? raw : 'grid'
}

/** Which control scheme to lay the interface out for (#331, ADR #318): an
 *  explicit earlier choice if there is one, otherwise whatever the hardware
 *  suggests. Like the language, detection only ever decides the *first*
 *  visit — once a person has picked, nothing overrides it.
 *
 *  Stored per browser and deliberately never synced through the account: the
 *  same teacher runs a lesson from a PC and reviews the work from a tablet,
 *  so an account-wide setting would mean a choice made on one device breaks
 *  the interface on the other. This describes the hardware in front of you,
 *  not the person using it. */
function initialDeviceType(): DeviceType {
  if (typeof window === 'undefined') return 'desktop'
  const raw = localStorage.getItem(DEVICE_TYPE_STORAGE_KEY)
  return isDeviceType(raw) ? raw : detectDeviceType()
}

/** (#512) Unlike `deviceType`, this defaults to `auto` rather than to a
 *  detected value frozen at first load: screen size is the one property here
 *  that genuinely changes during a session — rotate the phone, split the
 *  screen — so the live answer has to stay live unless someone overrides it.
 *  See useCompactLayout. */
function initialCompactPreference(): CompactPreference {
  if (typeof window === 'undefined') return 'auto'
  const raw = localStorage.getItem(COMPACT_STORAGE_KEY)
  return isCompactPreference(raw) ? raw : 'auto'
}

/** Which shape the color picker takes (#337). A habit built over years in
 *  another editor, so it belongs to the person and outlives any room — but
 *  stored per browser rather than on the account, for the same reason the
 *  device type is: it costs a server-side user-settings model we don't have,
 *  to sync something nobody misses across devices. */
function initialColorPickerMode(): ColorPickerMode {
  if (typeof window === 'undefined') return DEFAULT_COLOR_PICKER_MODE
  const raw = localStorage.getItem(COLOR_PICKER_MODE_STORAGE_KEY)
  return isColorPickerMode(raw) ? raw : DEFAULT_COLOR_PICKER_MODE
}

/** (#345) The paper the last room this browser opened was drawn on — read at
 *  launch to decide which ~4 MB texture to start downloading before anyone
 *  has opened anything (see prefetchPaper).
 *
 *  A preference in the weak sense: nobody sets it and nobody sees it. It lives
 *  here rather than in `roomStore` for the usual reason — `resetRoomStore()`
 *  wipes that on every Room mount, and a value whose entire purpose is to
 *  outlive the room that produced it cannot live somewhere that is cleared
 *  when a room opens.
 *
 *  Seeded with CreateRoom's own default so a browser that has never opened a
 *  room still guesses the same paper a new room would be created with, rather
 *  than downloading nothing and paying full price on the first join. */
const DEFAULT_LAST_PAPER: PaperType = 'fine'

function initialLastPaperType(): PaperType {
  if (typeof window === 'undefined') return DEFAULT_LAST_PAPER
  const raw = localStorage.getItem(LAST_PAPER_TYPE_STORAGE_KEY)
  return raw !== null && isPaperType(raw) ? raw : DEFAULT_LAST_PAPER
}

function readStoredBoolean(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback
  const raw = localStorage.getItem(key)
  return raw === 'true' ? true : raw === 'false' ? false : fallback
}

/** (#321) Sound and interface preferences, moved here out of the developer
 *  feature-flag list they grew up in: they belong to the person, apply while
 *  the app is running, and have nothing to do with the room being drawn in.
 *
 *  All of them are read through a store subscription rather than at mount, so
 *  changing one takes effect immediately — the flag list they came from needed
 *  a page reload for every change, which is exactly what made it a developer
 *  instrument rather than a setting.
 *
 *  Nothing migrates the old `featureFlag:*` / `pencilSoundVariant` keys into
 *  these. That was a deliberate call (#321): the product has no live users
 *  yet, so a migration would be code written for three of our own devices and
 *  then never removed. */
function initialSoundVolume(): number {
  if (typeof window === 'undefined') return DEFAULT_SOUND_VOLUME
  const stored = localStorage.getItem(SOUND_VOLUME_STORAGE_KEY)
  const raw = stored === null ? DEFAULT_SOUND_VOLUME : Number(stored)
  return Number.isFinite(raw) ? clampSoundVolume(raw) : DEFAULT_SOUND_VOLUME
}

function initialFloatingPanel(): FloatingPanelMode {
  if (typeof window === 'undefined') return DEFAULT_FLOATING_PANEL_MODE
  const raw = localStorage.getItem(FLOATING_PANEL_STORAGE_KEY)
  return isFloatingPanelMode(raw) ? raw : DEFAULT_FLOATING_PANEL_MODE
}

/** What is in each of the floating panel's eight slots (see
 *  FloatingToolPanel/slots.ts).
 *
 *  Global rather than per room — unlike the panel's *position*, which lives
 *  in that room's own settings (panelPosition.ts). The two look alike and are
 *  not: where the panel sits depends on the drawing under it and on the screen
 *  it is being drawn on, while which tools are within reach is a property of
 *  the hand. Laying the panel out again in every new room would be a
 *  punishment for having laid it out once.
 *
 *  Validated on the way out by parsePanelLayout rather than trusted, for the
 *  reason the pressure calibration below gives — and for one more that is
 *  specific to this: a stored layout outlives the tool list, so a tool dropped
 *  in a later release has to degrade to an empty slot rather than to a button
 *  with no icon. */
function initialFloatingPanelLayout(): PanelLayout {
  if (typeof window === 'undefined') return DEFAULT_PANEL_LAYOUT
  return parsePanelLayout(localStorage.getItem(FLOATING_PANEL_LAYOUT_STORAGE_KEY))
}

function initialMinimalUiTapMode(): MinimalUiTapMode {
  if (typeof window === 'undefined') return DEFAULT_MINIMAL_UI_TAP_MODE
  const raw = localStorage.getItem(MINIMAL_UI_TAP_STORAGE_KEY)
  return isMinimalUiTapMode(raw) ? raw : DEFAULT_MINIMAL_UI_TAP_MODE
}

/** The pen calibration stored for this browser (#475), or none.
 *
 *  Per browser rather than per account, and for a sharper version of the
 *  reason `deviceType` gives: this one describes not just the machine but the
 *  stylus plugged into it and the driver curve configured on it. The same
 *  teacher's account on a tablet and on a PC with a graphics tablet needs two
 *  different calibrations, and syncing one over the other would break the
 *  device it wasn't measured on.
 *
 *  Validated on the way out rather than trusted: this is user-writable text
 *  that survives deploys, and a NaN reaching the input path would blank the
 *  pressure of every stroke drawn afterwards. */
function initialPressureCalibration(): PressureCalibration {
  if (typeof window === 'undefined') return IDENTITY_PRESSURE_CALIBRATION
  const raw = localStorage.getItem(PRESSURE_CALIBRATION_STORAGE_KEY)
  if (raw === null) return IDENTITY_PRESSURE_CALIBRATION
  try {
    const parsed: unknown = JSON.parse(raw)
    return isPressureCalibration(parsed) ? parsed : IDENTITY_PRESSURE_CALIBRATION
  } catch {
    return IDENTITY_PRESSURE_CALIBRATION
  }
}

function initialHandedness(): Handedness {
  if (typeof window === 'undefined') return 'right'
  const raw = localStorage.getItem(HANDEDNESS_STORAGE_KEY)
  return isHandedness(raw) ? raw : 'right'
}

export interface SettingsStore {
  handedness: Handedness
  setHandedness: (handedness: Handedness) => void
  locale: Locale
  setLocale: (locale: Locale) => void
  lastPaperType: PaperType
  setLastPaperType: (type: PaperType) => void
  lessonsView: LessonsView
  setLessonsView: (view: LessonsView) => void
  deviceType: DeviceType
  setDeviceType: (deviceType: DeviceType) => void
  /** (#512) Whether to show the compact, annotation-only shell. `auto` follows
   *  the screen; the other two are the manual override detection will
   *  eventually need for somebody. */
  compactPreference: CompactPreference
  setCompactPreference: (preference: CompactPreference) => void
  /** (#426) Which palette the interface is painted in. See `lib/browser/theme.ts` for
   *  why this is an accessibility setting rather than a cosmetic one. */
  theme: Theme
  setTheme: (theme: Theme) => void
  colorPickerMode: ColorPickerMode
  setColorPickerMode: (mode: ColorPickerMode) => void
  /** One switch for every sound the app makes — graphite on paper and the
   *  interface's own clicks alike (#321). They were two independent settings
   *  and nobody wants one of them. */
  soundEnabled: boolean
  setSoundEnabled: (enabled: boolean) => void
  /** 0..1, multiplied into every sound source's output gain. */
  soundVolume: number
  setSoundVolume: (volume: number) => void
  symmetry: Symmetry
  setSymmetry: (value: Symmetry) => void
  holdShapes: boolean
  setHoldShapes: (enabled: boolean) => void
  penStabilization: number
  setPenStabilization: (strength: number) => void
  historyTaps: boolean
  setHistoryTaps: (enabled: boolean) => void
  minimalUi: boolean
  setMinimalUi: (enabled: boolean) => void
  minimalUiHideHeader: boolean
  setMinimalUiHideHeader: (enabled: boolean) => void
  /** (#189) Whether one tap on the canvas toggles minimal UI or it takes two.
   *  Two by default — see MinimalUiTapMode for what a single tap costs. */
  minimalUiTapMode: MinimalUiTapMode
  setMinimalUiTapMode: (mode: MinimalUiTapMode) => void
  quickActions: QuickActionMode
  setQuickActions: (mode: QuickActionMode) => void
  floatingPanel: FloatingPanelMode
  setFloatingPanel: (mode: FloatingPanelMode) => void
  /** The floating panel's own slot layout. See initialFloatingPanelLayout
   *  above for why this is global while the panel's position is per room. */
  floatingPanelLayout: PanelLayout
  setFloatingPanelLayout: (layout: PanelLayout) => void
  /** (#278) Whether the marker's chisel angle is a canvas-space value that
   *  rotates with the canvas, or stays visually fixed on screen. */
  /** (#475) How this device's stylus reports pressure, and how that report is
   *  shaped before any tool sees it. `IDENTITY_PRESSURE_CALIBRATION` means
   *  uncalibrated — the pre-#475 behaviour, and what every new device starts
   *  on. Pushed into the engine from `Room` (`setPressureCalibration`), which
   *  is the single place it is ever applied. */
  pressureCalibration: PressureCalibration
  setPressureCalibration: (calibration: PressureCalibration) => void
  /** (#174) Keyboard bindings by action id. The registry, the codec and the
   *  conflict rules stay in `lib/input/hotkeys`; this is only where the current
   *  values live, so that rebinding one reaches the editor's own keydown
   *  handler without the page reload the settings panel used to need. */
  hotkeys: Record<string, HotkeyBinding>
  setHotkeys: (bindings: Record<string, HotkeyBinding>) => void
}

export const useSettingsStore = create<SettingsStore>()(set => ({
  handedness: initialHandedness(),
  setHandedness: handedness => {
    localStorage.setItem(HANDEDNESS_STORAGE_KEY, handedness)
    set({ handedness })
  },
  locale: initialLocale(),
  setLocale: locale => {
    saveLocale(locale)
    set({ locale })
  },
  lastPaperType: initialLastPaperType(),
  setLastPaperType: type => {
    localStorage.setItem(LAST_PAPER_TYPE_STORAGE_KEY, type)
    set({ lastPaperType: type })
  },
  lessonsView: initialLessonsView(),
  setLessonsView: view => {
    localStorage.setItem(LESSONS_VIEW_STORAGE_KEY, view)
    set({ lessonsView: view })
  },
  compactPreference: initialCompactPreference(),
  setCompactPreference: preference => {
    localStorage.setItem(COMPACT_STORAGE_KEY, preference)
    set({ compactPreference: preference })
  },
  deviceType: initialDeviceType(),
  setDeviceType: deviceType => {
    localStorage.setItem(DEVICE_TYPE_STORAGE_KEY, deviceType)
    document.documentElement.dataset.device = deviceType
    set({ deviceType })
  },
  theme: initialTheme(),
  setTheme: theme => {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
    applyTheme(theme)
    set({ theme })
  },
  colorPickerMode: initialColorPickerMode(),
  setColorPickerMode: mode => {
    localStorage.setItem(COLOR_PICKER_MODE_STORAGE_KEY, mode)
    set({ colorPickerMode: mode })
  },
  soundEnabled: readStoredBoolean(SOUND_ENABLED_STORAGE_KEY, false),
  setSoundEnabled: enabled => {
    localStorage.setItem(SOUND_ENABLED_STORAGE_KEY, String(enabled))
    set({ soundEnabled: enabled })
  },
  soundVolume: initialSoundVolume(),
  setSoundVolume: volume => {
    const clamped = clampSoundVolume(volume)
    localStorage.setItem(SOUND_VOLUME_STORAGE_KEY, String(clamped))
    set({ soundVolume: clamped })
  },
  symmetry: { axis: 'off', percent: 50 },
  setSymmetry: symmetry => set({ symmetry }),
  holdShapes: typeof window !== 'undefined' && localStorage.getItem('grafetto.holdShapes') === '1',
  setHoldShapes: holdShapes => {
    localStorage.setItem('grafetto.holdShapes', holdShapes ? '1' : '0')
    set({ holdShapes })
  },
  penStabilization: typeof window === 'undefined' ? 0
    : Math.max(0, Math.min(100, Number(localStorage.getItem('grafetto.penStabilization')) || 0)),
  setPenStabilization: strength => {
    localStorage.setItem('grafetto.penStabilization', String(strength))
    set({ penStabilization: strength })
  },
  historyTaps: readStoredBoolean('grafetto.historyTaps', false),
  setHistoryTaps: enabled => {
    localStorage.setItem('grafetto.historyTaps', String(enabled))
    set({ historyTaps: enabled })
  },
  minimalUi: readStoredBoolean(MINIMAL_UI_STORAGE_KEY, true),
  setMinimalUi: enabled => {
    localStorage.setItem(MINIMAL_UI_STORAGE_KEY, String(enabled))
    set({ minimalUi: enabled })
  },
  minimalUiHideHeader: readStoredBoolean(MINIMAL_UI_HIDE_HEADER_KEY, true),
  setMinimalUiHideHeader: enabled => {
    localStorage.setItem(MINIMAL_UI_HIDE_HEADER_KEY, String(enabled))
    set({ minimalUiHideHeader: enabled })
  },
  minimalUiTapMode: initialMinimalUiTapMode(),
  setMinimalUiTapMode: mode => {
    localStorage.setItem(MINIMAL_UI_TAP_STORAGE_KEY, mode)
    set({ minimalUiTapMode: mode })
  },
  quickActions: QUICK_ACTION_MODES.find(mode => typeof window !== 'undefined' &&
    mode === localStorage.getItem(QUICK_ACTIONS_STORAGE_KEY)) ?? DEFAULT_QUICK_ACTION_MODE,
  setQuickActions: mode => {
    localStorage.setItem(QUICK_ACTIONS_STORAGE_KEY, mode)
    set({ quickActions: mode })
  },
  floatingPanel: initialFloatingPanel(),
  setFloatingPanel: mode => {
    localStorage.setItem(FLOATING_PANEL_STORAGE_KEY, mode)
    set({ floatingPanel: mode })
  },
  floatingPanelLayout: initialFloatingPanelLayout(),
  setFloatingPanelLayout: layout => {
    localStorage.setItem(FLOATING_PANEL_LAYOUT_STORAGE_KEY, serializePanelLayout(layout))
    set({ floatingPanelLayout: layout })
  },
  pressureCalibration: initialPressureCalibration(),
  setPressureCalibration: calibration => {
    localStorage.setItem(PRESSURE_CALIBRATION_STORAGE_KEY, JSON.stringify(calibration))
    set({ pressureCalibration: calibration })
  },
  // Own storage key and codec (`lib/input/hotkeys`), unlike the plain values above:
  // bindings are validated per action against the registry on read, so a
  // renamed or dropped action can't leave a dead entry behind.
  hotkeys: typeof window === 'undefined' ? {} : getHotkeyBindings(localStorage),
  setHotkeys: bindings => {
    setHotkeyBindings(localStorage, bindings)
    set({ hotkeys: bindings })
  },
}))

/** Puts the starting language on `<html lang>` (the index.html literal is
 *  only a static default). Called once from main.tsx rather than as a
 *  module-level side effect, so importing this store stays free of DOM
 *  writes. */
export function syncDocumentLanguage(): void {
  document.documentElement.lang = useSettingsStore.getState().locale
}

/** Puts the starting palette on `<html>` before the first paint, so nothing
 *  renders in one theme and then swaps. Same shape as the two syncs around it:
 *  called once from main.tsx, kept current afterwards by `setTheme`. */
export function syncThemeAttribute(): void {
  applyTheme(useSettingsStore.getState().theme)
}

/** Publishes the chosen control scheme as `<html data-device>` so stylesheets
 *  can branch on it (`:root[data-device='tablet'] .foo { … }`) without every
 *  component that only differs in spacing having to subscribe to the store.
 *  Components that differ in *behaviour* still read `deviceType` directly.
 *
 *  Same shape as `syncDocumentLanguage`: called once from main.tsx rather
 *  than as a module-level side effect, and kept current afterwards by
 *  `setDeviceType`. */
export function syncDeviceTypeAttribute(): void {
  document.documentElement.dataset.device = useSettingsStore.getState().deviceType
}
