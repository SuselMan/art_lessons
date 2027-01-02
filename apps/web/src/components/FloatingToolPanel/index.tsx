import { isToolEnabledInRoom } from '@grafetto/shared'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { type ToggleableTool } from '@grafetto/shared'

import { BUTTON_DRAG_THRESHOLD_PX } from '../../lib/input/tapThreshold'
import { useDraggablePosition } from '../../lib/input/useDraggablePosition'
import { useLongPress } from '../../lib/input/useLongPress'
import { useT, type TranslationKey } from '../../i18n'
import { TooltipButton } from '../Tooltip'
import { Icon } from '../Icon'
import { OptionPopup } from '../OptionPicker/OptionPopup'
import { usePopupAnchor } from '../../lib/input/usePopupAnchor'
import { ColorWell } from '../ColorWell'
import type { ColorPairControls } from '../ColorFlyout'
import { hexToRgb } from '../../lib/browser/color'
import {
  clampPanelPosition, savePanelPosition, PANEL_SIZE, PANEL_DOM_ID, type PanelPosition,
} from './panelPosition'
import { layoutFlyoutItems, paletteFlyoutActions, type PaletteFlyoutAction, type RayLayoutConfig } from './colorFlyout'
import {
  SLOT_CHOICES, assignSlot, isGroupWithdrawn, sameSlotContent, slotChoiceKey, slotChoiceLabelKey,
  slotFace, slotOffset, resolveSlotTool,
  type PanelGroups, type PanelLayout, type SlotAction, type SlotChoice, type SlotGroup,
} from './slots'
import type { IconName } from '../../icons/iconNames'
import type { FloatingPanelTool } from './tools'
import styles from './FloatingToolPanel.module.css'

// Palette flyout (#190 follow-up) tuning constants — kept as plain numbers
// here, not a settings-panel toggle, so they're quick to hand-tune while
// figuring out what actually feels right on a real device.
// How many palette colors the flyout shows at once (plus one more slot for
// the "open full picker" button) — the full palette can be much bigger than
// this; it's still reachable via that button, so this only bounds how far
// the flyout ever has to grow, not how many colors exist.
const COLOR_FLYOUT_MAX = 32
const FLYOUT_SWATCH_SIZE = 40
const FLYOUT_GAP = 8
const HISTORY_REPEAT_WINDOW_MS = 300
const HISTORY_HIT_RADIUS_STEP = 6
// With a 22px button radius, 18px of padding leaves each adjacent slot's
// center reachable, even when both Undo and Redo sit next to each other.
const HISTORY_HIT_RADIUS_CAP = 18

/** Which of the panel's mutually-exclusive fans is out, if any: the palette
 *  under the color dot, or the chooser held out of one particular slot. One
 *  value rather than a flag each because they all share the same annulus
 *  around the panel — two open at once would overlap item for item, and
 *  "close the others first" is a rule that only has to hold if the state lets
 *  it be broken.
 *
 *  The slot case carries an index rather than there being one variant per
 *  slot: which slot was held decides only which slot the chosen entry lands
 *  in, and the fan itself is written once.
 *
 *  (#544) `group` is the third: the members of the group a slot holds, fanned
 *  out by a second tap on that slot. It carries the slot index for the same
 *  reason `slot` does — the fan hangs off the button that opened it — and it
 *  is a separate kind rather than a flag on `slot` because the two answer
 *  different questions about the same button. `slot` asks what this button
 *  should *be*; `group` asks which of its members you want *now*. */
export type PanelFlyout =
  | { kind: 'palette' }
  | { kind: 'slot'; index: number }
  | { kind: 'group'; index: number }

const PALETTE_ACTION_ICONS: Record<PaletteFlyoutAction, IconName> = {
  picker: 'palette',
  swap: 'swap_horiz',
  none: 'block',
}

const PALETTE_ACTION_LABEL_KEYS: Record<PaletteFlyoutAction, TranslationKey> = {
  picker: 'palette.openPicker',
  swap: 'room.shape.swap',
  none: 'room.shape.none',
}

const FLYOUT_LAYOUT: RayLayoutConfig = {
  // Ring 1 sits just outside the *whole panel's* own edge (radius
  // PANEL_SIZE/2 = 92), not just the small center dot — orbiting the dot
  // alone put ring 1 uncomfortably close to it. Its circumference fits
  // around sixteen items before ring 2 kicks in (see computeRayCount) —
  // COLOR_FLYOUT_MAX (32) colors, or the twenty entries in the slot
  // chooser, spill into a ring or two further out.
  baseRadius: PANEL_SIZE / 2 + FLYOUT_GAP + FLYOUT_SWATCH_SIZE / 2,
  ringSpacing: FLYOUT_SWATCH_SIZE + 6,
  raySpacing: FLYOUT_SWATCH_SIZE + 6,
  swatchRadius: FLYOUT_SWATCH_SIZE / 2,
}

interface Props {
  children?: React.ReactNode
  /** The tool actually in hand, or null while it is something no slot can
   *  name (the annotation tools, which only exist in the compact shell this
   *  panel is hidden in). Drives which slots are lit, and nothing else: what
   *  each slot *displays* comes from `layout` plus the two fields below. */
  tool: FloatingPanelTool | null
  /** (#544) What each group stands for right now, and what its chooser offers.
   *
   *  Resolved by Room rather than here for the reason the two roles this
   *  replaced were: the answer comes from tool state, and components/ does not
   *  import from stores/. Room also filters the members by the room's toolset,
   *  which is why a group with nothing left in it is a state this component
   *  has to draw (see isGroupWithdrawn). */
  groups: PanelGroups
  /** Picking one member out of a group's chooser. Two very different things
   *  underneath — taking a tool, or writing a tool setting — and deliberately
   *  one prop: the panel does not know which, and does not need to. */
  onSelectGroupMember: (group: SlotGroup, value: string) => void
  onSetTool: (tool: FloatingPanelTool) => void
  undoAtLimit?: boolean
  redoAtLimit?: boolean
  onUndo: () => void
  onRedo: () => void
  /** What is in each of the eight slots. Owned by the caller (settingsStore,
   *  via Room) rather than kept local: it is a preference that outlives the
   *  room, and this component is the same presentational thing it has always
   *  been — it renders a layout and reports edits to it. */
  layout: PanelLayout
  onLayoutChange: (layout: PanelLayout) => void
  /** (#542) The colour glyph at the panel's centre — the same ColorWell the
   *  tool rail pins at its top, so the colour looks the same whichever chrome
   *  state is up. Tap it to fan out the room palette (see the flyout state
   *  below). The four props are what that glyph takes: core colour, ring
   *  colour (absent for the tools that carry one), which of the two is in
   *  hand, and the name of it. */
  wellFill: [number, number, number] | null
  wellStroke?: [number, number, number] | null
  wellHighlight: 'outer' | 'core' | null
  wellLabel: string
  /** The caller anchors its colour flyout to this. Held there rather than here
   *  because the same flyout hangs off the rail's well too, and which one it
   *  opened from is decided at the moment of opening. */
  wellRef?: React.Ref<HTMLButtonElement>
  /** (#542/#529) Present only while a tool carrying two colours is in hand.
   *  Swapping them and switching one off ride in the palette fan rather than
   *  in the glyph: fan items are 40px and sit in open space, where the glyph's
   *  own ring is 8px and this is a touch-first surface. */
  pair?: ColorPairControls
  /** Room palette (#190) — the flyout shows up to COLOR_FLYOUT_MAX of these. */
  palette: string[]
  onSaveColor?: (rgb: [number, number, number]) => void
  onSelectColor: (rgb: [number, number, number]) => void
  /** Tapping the flyout's picker button: show full UI + open the Color tab,
   *  same escape hatch as before this fan existed, for anything beyond the
   *  capped flyout (the rest of the palette, the full HSV picker, etc). */
  onOpenColorPicker: (side?: 'stroke' | 'fill') => void
  /** Which fan is out, if any. Controlled from Room rather than kept local
   *  because the fans' rings share the exact annulus around this panel that
   *  ChiselAngleDial's ring lives in — Room hides that dial while this is
   *  non-null, so the two can never overlap. */
  flyout: PanelFlyout | null
  onFlyoutChange: (flyout: PanelFlyout | null) => void
  roomId: string
  position: PanelPosition | null
  onPositionChange: (position: PanelPosition) => void
  /** Bounds the drag/clamp against — the editor root, same element the
   *  panel itself is positioned absolute within. */
  containerRef: React.RefObject<HTMLElement | null>
  /** True while #99's tap-to-hide minimal-UI mode is *inactive*, i.e. the
   *  full header/toolbar/side-panel chrome is showing — pass `!uiHidden`,
   *  not `uiHidden` (see this component's own doc comment for why the
   *  relationship is inverted from every other piece of chrome). */
  hidden?: boolean
  /** Hotkey hints for the Undo/Redo slots' tooltips, formatted by the caller
   *  (see lib/input/hotkeys.ts's formatHotkeyLabel) — this component stays decoupled
   *  from the hotkeys registry itself, same as it already is for every other
   *  piece of Room state it's handed as props. They are the only two slot
   *  contents with a shortcut worth naming: a tool's hotkey belongs on the
   *  toolbar button that is always in the same place, not on a slot that
   *  moved here because somebody put it here. */
  undoHotkeyLabel: string
  redoHotkeyLabel: string
  /** (#548) The room's toolset, or `undefined` while it offers everything. A
   *  tool the room does not offer is dropped from the chooser, and a slot
   *  someone pinned it to before it was switched off goes quiet rather than
   *  disappearing — the slot is still theirs, it just has nothing to hand over
   *  right now, and emptying it would lose an arrangement they would have to
   *  rebuild if the tool came back. */
  enabledTools?: readonly ToggleableTool[]
}

/** A draggable circular cluster of the actions most reached for while drawing
 *  (#157), independent of the header/left-toolbar (both stay as they are).
 *  Position persists per room (see panelPosition.ts) so it doesn't reset to a
 *  default corner on every visit once someone's moved it somewhere that suits
 *  their hand/device.
 *
 *  When it is visible is the caller's decision, not this component's — it
 *  takes `hidden` and nothing else. Through #99 that decision was fixed: the
 *  panel was the *inverse* of minimal UI, appearing only once the header/
 *  toolbar/side-panel had faded away, because it was the replacement toolkit
 *  for that mode rather than another thing the mode hides. A real consequence
 *  was that anyone with minimal UI off never saw this panel at all.
 *
 *  (#321) That is now a setting — always / only in minimal UI / never (see
 *  lib/browser/uiPreferences and Room's own use of it). "Always" means it can sit on
 *  top of the full chrome, duplicating the header's Undo/Redo and the
 *  toolbar's pencil/eraser: deliberate, since the point of the cluster is
 *  that it is wherever the hand already is.
 *
 *  ── eight slots the user lays out ──
 *
 *  It began as four fixed things — a drawing tool, an eraser, undo, redo —
 *  and grew fans so that one slot could stand for a whole set. That fixed
 *  four was the ceiling on how far it could stand in for the left toolbar:
 *  the ruler, the fill and the hand were reachable from nowhere but the
 *  toolbar, so minimal UI could not offer them at all.
 *
 *  So the compass has eight positions now (slots.ts), every one of them holds
 *  anything the toolbar holds, and the layout belongs to the user. The four
 *  new ones are the diagonals, empty by default and drawn as dots. Nothing
 *  moved: the default layout reproduces the old panel exactly, so a user who
 *  never opens a chooser sees no change.
 *
 *  Two gestures, and the split is the same one this panel has always used:
 *  a tap does what the slot holds, a hold (useLongPress) edits what it holds.
 *  An empty slot has nothing to do on tap, so it does nothing: filling one is
 *  the same hold that changes a filled one — see tapSlot for why the tap that
 *  used to open its chooser had to go.
 *
 *  A slot can also hold a *role* rather than a tool — "the drawing tool I have
 *  no button for". That is what the top and bottom buttons already were before
 *  any of this, and keeping it as something you can put in a slot is what
 *  stops the hand-laid panel from losing the one thing the fixed panel was
 *  good at: paint in watercolor, switch to minimal UI, and the watercolor is
 *  there. A group slot wears a corner mark to indicate its chooser. The
 *  drawing group keeps the pencil icon as its selected brush changes. */
export function FloatingToolPanel({
  tool, groups, onSelectGroupMember, onSetTool, undoAtLimit, redoAtLimit, onUndo, onRedo, layout, onLayoutChange,
  wellFill, wellStroke, wellHighlight, wellLabel, wellRef, pair,
  palette, onSaveColor, onSelectColor, onOpenColorPicker,
  roomId, position, onPositionChange, containerRef, hidden, flyout, onFlyoutChange,
  undoHotkeyLabel, redoHotkeyLabel, enabledTools, children,
}: Props) {
  const t = useT()
  // Mount-then-transition: items first render collapsed onto the panel's
  // center (see the `animateIn` className below), then this flips true one
  // frame later so the CSS `transition: transform` on each item's own
  // .flyoutSwatch/.flyoutPickerBtn animates them out to their real
  // position — a plain CSS transition rather than a JS/rAF-driven
  // animation, per the "should render cheaply" ask. Double-rAF (not a
  // single one) because a single rAF can still land in the same paint as
  // the initial commit in some browsers, skipping the transition entirely.
  const [animateIn, setAnimateIn] = useState(false)
  const [historyRepeat, setHistoryRepeat] = useState<{ index: number; action: SlotAction; padding: number } | null>(null)
  const historyRepeatTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(historyRepeatTimer.current), [])

  const stopHistoryRepeat = useCallback(() => {
    window.clearTimeout(historyRepeatTimer.current)
    setHistoryRepeat(null)
  }, [])

  const extendHistoryRepeat = useCallback((index: number, action: SlotAction) => {
    window.clearTimeout(historyRepeatTimer.current)
    setHistoryRepeat(previous => {
      const padding = previous?.index === index && previous.action === action ? previous.padding : 0
      return { index, action, padding: Math.min(padding + HISTORY_HIT_RADIUS_STEP, HISTORY_HIT_RADIUS_CAP) }
    })
    historyRepeatTimer.current = window.setTimeout(stopHistoryRepeat, HISTORY_REPEAT_WINDOW_MS)
  }, [stopHistoryRepeat])
  function saveColor(rgb: [number, number, number]) {
    onSaveColor?.(rgb)
    onFlyoutChange(null)
  }
  const saveSwatch = useLongPress({
    tolerance: BUTTON_DRAG_THRESHOLD_PX,
    onLongPress: element => {
      const hex = element.dataset.color
      if (hex) saveColor(hexToRgb(hex))
    },
  })
  const togglePalette = useCallback(
    () => {
      stopHistoryRepeat()
      onFlyoutChange(flyout?.kind === 'palette' ? null : { kind: 'palette' })
    },
    [flyout, onFlyoutChange, stopHistoryRepeat],
  )

  // One hold handler for all eight slots rather than eight hooks: which slot
  // is under the finger is written down on pointerdown and read back when the
  // press fires. Calling useLongPress in a loop would work today (SLOT_COUNT
  // is a constant, so the hook order is stable) but only by accident of that
  // constant, which is not a thing to leave a rule of hooks resting on.
  const pressedSlotRef = useRef(0)
  const openSlotFlyout = useCallback(
    () => onFlyoutChange({ kind: 'slot', index: pressedSlotRef.current }),
    [onFlyoutChange],
  )
  // (#516) The hold is given the same movement budget a press on one of these
  // buttons gets before it becomes a drag of the panel (see
  // dragThresholdForPress), rather than useLongPress's own standalone default.
  // The two numbers describe one gesture from two sides, and letting them
  // disagree leaves a gap: drift past the hold's tolerance but short of the
  // drag's, and the press cancels the chooser it was opening without becoming
  // anything else — a deliberate hold that quietly does the slot's job instead.
  // The rule worth keeping is that the movement which ends a hold is exactly
  // the movement that starts a drag.
  const { onPointerDown: onSlotHold } =
    useLongPress({ onLongPress: openSlotFlyout, tolerance: BUTTON_DRAG_THRESHOLD_PX })
  const holdSlot = useCallback((index: number, e: React.PointerEvent<HTMLElement>) => {
    pressedSlotRef.current = index
    onSlotHold(e)
  }, [onSlotHold])

  // A tap on a slot: do whatever the slot holds.
  //
  // While this slot's own chooser is out, the tap tucks it back — the same
  // button opened it (by being held), so the same button is where a hand
  // reaches to undo that, and doing the slot's action instead would leave the
  // fan hanging behind whatever just happened.
  //
  // A tap on a *different* slot while some fan is out is an ordinary action,
  // and closes the fan on the way — a fan left fanned out around a panel whose
  // selection just moved is pointing at a decision that has already been made.
  //
  // An empty slot does nothing at all beyond that closing. It used to open its
  // chooser on a tap, reasoning that a dot answering only to a half-second
  // hold is a feature nobody finds — but the panel sits under the drawing
  // hand, and in use the four empty diagonals turned out to be the easiest
  // thing on it to hit by accident: a fan flung open over the canvas by a
  // palm or a stray thumb, from a button whose whole point was that it does
  // nothing yet. Discoverability was the cheaper thing to give up. Both ways
  // in are now the one gesture — hold an empty slot to fill it, hold a filled
  // one to change it — and the empty slot's own tooltip says exactly that.
  //
  // (#544) The one addition: a second tap on a *group* slot whose group is
  // already in hand fans out its members, the same way a second tap on the
  // rail's group button drops its list. This is the gesture that replaced the
  // roles — a role could only hand back a tool you had already picked
  // elsewhere, so on a tablet in minimal UI, where the rail is gone and there
  // are no hotkeys, a material you had not touched this session was simply
  // unreachable. Note it is deliberately *not* the hold: the hold is how a
  // slot's contents are changed, and that is the only way to lay this panel
  // out at all.
  const tapSlot = useCallback((index: number, pointerClick: boolean) => {
    if (flyout && (flyout.kind === 'slot' || flyout.kind === 'group') && flyout.index === index) {
      stopHistoryRepeat()
      onFlyoutChange(null); return
    }
    if (flyout) onFlyoutChange(null)
    const content = layout[index]
    if (content?.kind === 'action') {
      if (pointerClick) extendHistoryRepeat(index, content.action)
      else stopHistoryRepeat()
      if (content.action === 'undo') onUndo()
      else onRedo()
      return
    }
    stopHistoryRepeat()
    if (!content) return
    const resolved = resolveSlotTool(content, groups)
    if (content.kind === 'group' && resolved === tool && groups[content.group].members.length > 1) {
      onFlyoutChange({ kind: 'group', index })
      return
    }
    if (resolved) onSetTool(resolved)
  }, [flyout, onFlyoutChange, layout, onUndo, onRedo, onSetTool, groups, tool, extendHistoryRepeat, stopHistoryRepeat])

  // Picking one member out of a group's fan. Unlike the slot chooser below it
  // changes no layout at all: the slot goes on holding the group, and what
  // moved is which member the group is on.
  const chooseGroupMember = useCallback((group: SlotGroup, value: string) => {
    onSelectGroupMember(group, value)
    onFlyoutChange(null)
  }, [onSelectGroupMember, onFlyoutChange])

  // Picking an entry out of a slot's chooser. Assigning and selecting are one
  // gesture on purpose: someone who just put the ruler in a slot wants the
  // ruler, and making them tap the slot afterwards to actually get it turns
  // one decision into two.
  //
  // Undo and redo are the exception, and it is not an inconsistency: firing
  // them would undo real work as a side effect of arranging a panel. Nothing
  // is lost by it either — they are the two entries whose slot you can tap the
  // instant the fan closes.
  const chooseForSlot = useCallback((index: number, choice: SlotChoice) => {
    onLayoutChange(assignSlot(layout, index, choice))
    onFlyoutChange(null)
    if (choice.kind === 'clear' || choice.kind === 'action') return
    const resolved = resolveSlotTool(choice, groups)
    if (resolved) onSetTool(resolved)
  }, [layout, onLayoutChange, onFlyoutChange, onSetTool, groups])

  // Reset to collapsed on *every* change of which fan is out, not just on
  // closing: swapping one fan straight for the other (holding a slot while the
  // palette is still open — the backdrop sits below the panel, so its buttons
  // stay live) would otherwise inherit the previous fan's already-true
  // animateIn and have the new items appear at full radius with no motion at
  // all. Keyed on the fan's identity rather than the object, so a re-render
  // that hands back an equal-but-new `flyout` doesn't restart the animation.
  const flyoutKey = flyout === null ? ''
    : flyout.kind === 'palette' ? 'palette'
      : `${flyout.kind}:${flyout.index}`
  useEffect(() => {
    setAnimateIn(false)
    if (flyoutKey === '') return
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => { raf2 = requestAnimationFrame(() => setAnimateIn(true)) })
    return () => { cancelAnimationFrame(raf1); cancelAnimationFrame(raf2) }
  }, [flyoutKey])

  const clamp = useCallback((pos: PanelPosition): PanelPosition => {
    const container = containerRef.current
    const size = container
      ? { width: container.clientWidth, height: container.clientHeight }
      : { width: Infinity, height: Infinity }
    return clampPanelPosition(pos, size, PANEL_SIZE)
  }, [containerRef])

  // The same clamp, for the case where the *container* moves instead of the
  // panel: a device orientation flip resizes the editor root, and this panel
  // is pinned inside it in absolute px. Until this, the only clamp ran inside
  // a drag (the callback above, handed to useDraggablePosition), so nothing
  // ever re-checked a position that was in bounds when it was chosen — a panel
  // parked near the right edge in landscape simply sat outside the viewport in
  // portrait, out of reach of the drag that is the only way to bring it back.
  // Also covers opening a room whose stored position came from a bigger
  // screen: ResizeObserver delivers a first observation on observe(), so the
  // check runs once on mount too, which is what loadPanelPosition's "the
  // caller clamps against the current container size" comment always assumed
  // and never actually got.
  //
  // `position` is read through a ref rather than listed as a dependency:
  // onChange fires on every pointermove of a drag, and tearing down and
  // rebuilding an observer each frame — to watch a container size that cannot
  // change mid-drag — is pure churn.
  const positionRef = useRef(position)
  positionRef.current = position
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new ResizeObserver(() => {
      const current = positionRef.current
      // Never dragged: the panel is at its CSS-anchored default corner, which
      // is laid out against the container and follows it by itself.
      if (!current) return
      const { clientWidth, clientHeight } = container
      // A container measuring zero (hidden, mid-teardown) would clamp the
      // panel to {0,0} and persist that — a bound we have no reason to trust.
      if (clientWidth === 0 || clientHeight === 0) return
      const next = clampPanelPosition(current, { width: clientWidth, height: clientHeight }, PANEL_SIZE)
      if (next.x === current.x && next.y === current.y) return
      // Same reasoning as handleChange below: the panel just moved, so any fan
      // still out is pointing along rays computed for where it used to be.
      onFlyoutChange(null)
      onPositionChange(next)
      savePanelPosition(localStorage, roomId, next)
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [containerRef, onFlyoutChange, onPositionChange, roomId])

  // The drag hook needs a concrete starting position on every render, even
  // before the panel has ever been dragged (position === null, rendered at
  // its CSS-anchored default corner instead of an inline left/top). Measure
  // that default corner's actual on-screen position relative to the
  // container the first time it's needed (i.e. right as a drag begins) —
  // after that first drag, `position` is always concrete and this measuring
  // path is never hit again for this panel instance.
  const measureCurrentPosition = useCallback((): PanelPosition => {
    if (position) return position
    const el = document.getElementById(PANEL_DOM_ID)
    const container = containerRef.current
    if (el && container) {
      const panelRect = el.getBoundingClientRect()
      const containerRect = container.getBoundingClientRect()
      return { x: panelRect.left - containerRect.left, y: panelRect.top - containerRect.top }
    }
    return { x: 0, y: 0 }
  }, [position, containerRef])

  const handleChange = useCallback((pos: PanelPosition) => {
    // A real drag (as opposed to a tap — see useDraggablePosition's own doc
    // comment on why onChange never fires for a plain tap) invalidates
    // whatever sector the flyout fanned out into, so close it rather than
    // leave it pointing at empty space relative to the panel's new spot.
    onFlyoutChange(null)
    stopHistoryRepeat()
    onPositionChange(pos)
    savePanelPosition(localStorage, roomId, pos)
  }, [onFlyoutChange, onPositionChange, roomId, stopHistoryRepeat])

  const { onPointerDown } = useDraggablePosition(measureCurrentPosition(), { onChange: handleChange, clamp })

  // Where `count` items land when fanned out around this panel, wherever it
  // currently sits in its container. Shared by both fans so the chooser comes
  // out along the exact same rays the colors do — one geometry, and in
  // particular one answer to "which directions are blocked by the nearest
  // screen edge".
  const layoutAroundPanel = useCallback((count: number) => {
    const container = containerRef.current
    const containerSize = container
      ? { width: container.clientWidth, height: container.clientHeight }
      : { width: Infinity, height: Infinity }
    const panelCenterPos = measureCurrentPosition()
    const panelCenter = { x: panelCenterPos.x + PANEL_SIZE / 2, y: panelCenterPos.y + PANEL_SIZE / 2 }
    return layoutFlyoutItems(count, panelCenter, containerSize, FLYOUT_LAYOUT)
  }, [containerRef, measureCurrentPosition])

  // Both recomputed fresh each time their fan opens (not continuously) — the
  // ray layout only matters at the moment it fans out; the panel's own
  // position effectively freezes for as long as a fan stays open, since
  // handleChange above closes it the instant a real drag starts.
  //
  // measureCurrentPosition changing (i.e. `position` changing) while a fan is
  // still open never actually happens in practice — handleChange flips
  // `flyout` to null in the same call that changes position — but it's cheap
  // to recompute regardless (each guard below bails immediately once the fan
  // is closed), so it's simplest to just list it as a dependency rather than
  // fight the linter over an invariant.
  const paletteItems = useMemo(() => {
    if (flyout?.kind !== 'palette') return []
    const colors = palette.slice(0, COLOR_FLYOUT_MAX)
    // (#542) The fan leads with what is not a colour: the way out to the full
    // picker, and — for a tool carrying two — the swap and the "no colour"
    // toggle. They are here rather than on the glyph because they need a
    // finger-sized target, and a fan item already is one. `swap` is dropped
    // for a shape with no inside (the line): there is nothing to trade with.
    const actions = paletteFlyoutActions(pair)
    return layoutAroundPanel(actions.length + colors.length).map((pos, i) => ({
      ...pos,
      action: i < actions.length ? actions[i] : null,
      color: i < actions.length ? null : colors[i - actions.length],
    }))
  }, [flyout, palette, layoutAroundPanel, pair])

  // The slot chooser: the same fan carrying every entry a slot can hold. One
  // list for all eight slots, since which one was held only decides where the
  // chosen entry lands.
  const choiceItems = useMemo(() => {
    if (flyout?.kind !== 'slot') return []
    // (#548) A tool the room does not offer is not in the fan at all, and
    // neither is a group the room has emptied — Room filters each group's
    // members by the toolset, so an offered group always has something behind
    // it and a withdrawn one has nothing to put in a slot for.
    const choices = SLOT_CHOICES.filter(choice => (
      choice.kind === 'tool' ? isToolEnabledInRoom(enabledTools, choice.tool)
        : choice.kind === 'group' ? !isGroupWithdrawn(choice.group, groups)
          : true
    ))
    return layoutAroundPanel(choices.length).map((pos, i) => ({ ...pos, choice: choices[i] }))
  }, [flyout, layoutAroundPanel, enabledTools, groups])

  // (#544) The third fan: the members of one group. Same ring, same motion,
  // and deliberately the same look as the slot chooser — from the hand's point
  // of view both are "the ring of things this button can be", and only the
  // gesture that opened them differs.
  const memberItems = useMemo(() => {
    if (flyout?.kind !== 'group') return []
    const content = layout[flyout.index]
    if (content?.kind !== 'group' || content.group !== 'shape') return []
    const { members } = groups[content.group]
    return layoutAroundPanel(members.length)
      .map((pos, i) => ({ ...pos, group: content.group, member: members[i] }))
  }, [flyout, layout, groups, layoutAroundPanel])

  // Collapsed onto the panel's own center until animateIn flips true one frame
  // later (see the effect above) — that's the "flies out from under the panel"
  // motion, done as a CSS transition rather than JS-driven.
  const itemTransform = useCallback((item: { x: number; y: number }) => {
    const offset = animateIn ? item : { x: 0, y: 0 }
    return `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`
  }, [animateIn])

  const content = flyout?.kind === 'group' ? layout[flyout.index] : null
  const brushGroup = content?.kind === 'group' && content.group !== 'shape' ? content.group : null
  const picker = usePopupAnchor<HTMLDivElement, HTMLDivElement>(!!brushGroup, () => onFlyoutChange(null),
    { align: 'left', remeasureKey: brushGroup ? groups[brushGroup].members.length : 0 })
  const openSlot = flyout?.kind === 'slot' ? flyout.index : null
  // Which slot has *some* fan hanging off it — the two are drawn as open the
  // same way, since from the outside the button is equally "the one that is
  // showing you a ring right now".
  const fannedSlot = flyout && flyout.kind !== 'palette' ? flyout.index : null

  return (
    <>
      {/* Dismiss on a tap/click anywhere outside the panel — a real element
          covering the whole viewport (not a document-level listener)
          because it must physically intercept the tap before the canvas
          underneath ever sees it. Without this, closing the flyout and
          #99's tap-to-hide-UI toggle both fired off the same tap (the
          canvas's own pointerup, which useTapToggle listens for, doesn't
          care that some *other*, unrelated listener already reacted to the
          same gesture) — the first tap after opening the flyout would
          close it *and* immediately reveal the full chrome in the same
          motion. Sits below the panel (z-index) so its own buttons/flyout
          items stay reachable, above everything else since the flyout can
          only ever be open while the rest of the chrome is already hidden
          (see this component's own doc comment on the `hidden` prop). */}
      {flyout && (
        <div className={styles.flyoutBackdrop} onPointerDown={() => onFlyoutChange(null)} />
      )}
      <div
        ref={picker.triggerRef}
        id={PANEL_DOM_ID}
        inert={hidden}
        className={clsx(
          styles.panel,
          !position && styles.panelDefaultCorner,
          hidden && styles.uiHidden,
          styles.strokeBlockable,
        )}
        style={position ? { left: position.x, top: position.y } : undefined}
        onPointerDown={onPointerDown}
        title={t('palette.dragPanel')}
      >
        {!hidden && children}
        {/* (#542) 44px, matching the eight slots around it. It was 32 — the
            smallest target on a panel built for a finger, below this project's
            own 40-48px floor, and the only control here that was. The room was
            always there: the slots sit at radius 62 and are 44 wide, so their
            inner edge is 40 from the centre and the free disc is 80 across;
            44 leaves 18px of air. */}
        <ColorWell
          ref={wellRef}
          onHoldColor={onSaveColor && saveColor}
          className={styles.colorDot}
          fill={wellFill}
          stroke={wellStroke}
          highlight={wellHighlight}
          size={44}
          onClick={side => {
            if (side) { onFlyoutChange(null); onOpenColorPicker(side) }
            else togglePalette()
          }}
          title={wellLabel}
          label={t(flyout?.kind === 'palette' ? 'palette.closeLabel' : 'palette.openLabel')}
          expanded={flyout?.kind === 'palette'}
        />

        {/* The eight slots. Positioned from slotOffset rather than from eight
            CSS classes so the compass radius has one home (slots.ts, where
            the arithmetic that pins it down is written out) instead of being
            spread across a stylesheet that cannot see PANEL_SIZE. */}
        {layout.map((content, index) => {
          const offset = slotOffset(index)
          const face = slotFace(content, groups)
          const resolved = resolveSlotTool(content, groups)
          // Empty slots and action slots are never "current". A group slot and
          // a fixed slot holding the same tool are both lit at once, which is
          // the honest answer: both of them would hand you that tool.
          const active = resolved !== null && resolved === tool
          const historyPadding = !flyout && content?.kind === 'action'
            && historyRepeat?.index === index && historyRepeat.action === content.action
            ? historyRepeat.padding : 0
          // (#548) A slot pinned to a tool this room no longer offers, or to a
          // group it has emptied. Drawn dim and inert; pressing it would be
          // refused upstream anyway (see Room's selectTool), and a button that
          // looks live and does nothing is worse than one that says it cannot.
          const withdrawn = content?.kind === 'action'
            ? content.action === 'undo' ? undoAtLimit : content.action === 'redo' && redoAtLimit
            : content?.kind === 'tool'
            ? !isToolEnabledInRoom(enabledTools, content.tool)
            : content?.kind === 'group' && isGroupWithdrawn(content.group, groups)
          const label = face ? t(face.labelKey) : t('palette.slotEmpty')
          // The tooltip names the slot and then says how to change it. For
          // undo/redo it names the shortcut too, which is the form those two
          // tooltips have always had. A group slot says the extra thing it can
          // do — the second tap — because that gesture has nothing else on the
          // panel to be learned from.
          const titleItem = content?.kind === 'action'
            ? content.action === 'undo'
              ? t('room.undoTitle', { hotkey: undoHotkeyLabel })
              : t('room.redoTitle', { hotkey: redoHotkeyLabel })
            : label
          const title = !face ? t('palette.slotEmptyHold')
            : content?.kind === 'group' && !withdrawn
              ? t('palette.slotGroupHold', { item: titleItem })
              : t('palette.slotHold', { item: titleItem })
          return (
            <TooltipButton
              holdTooltip={false}
              key={index}
              data-slot={index}
              className={clsx(
                styles.btn, active && styles.btnActive, fannedSlot === index && styles.btnOpen,
                withdrawn && styles.btnWithdrawn, historyPadding > 0 && styles.historyRepeat,
              )}
              style={{
                transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)`,
                '--history-hit-padding': `${historyPadding}px`,
              } as React.CSSProperties}
              aria-disabled={withdrawn || undefined}
              onClick={event => { if (!withdrawn) tapSlot(index, event.detail > 0) }}
              onPointerDown={e => holdSlot(index, e)}
              title={title}
              aria-label={label}
              aria-pressed={active}
            >
              {face ? (
                <>
                  <Icon name={face.icon} />
                  {/* (#544) The same corner mark the rail's group buttons wear,
                      saying the same thing: there is more than one tool behind
                      this one. Marked aria-hidden — the button's own label
                      already names the group, so a reader announcing the mark
                      would say it twice. */}
                  {face.isGroup && <span className={styles.groupMark} aria-hidden="true" />}
                </>
              ) : (
                <span className={styles.emptyDot} aria-hidden="true" />
              )}
            </TooltipButton>
          )
        })}

        {flyout?.kind === 'palette' && (
          <div className={styles.flyout}>
            {paletteItems.map(item => (
              item.color ? (
                <button
                  key={item.color}
                  data-color={item.color}
                  onPointerDown={onSaveColor && saveSwatch.onPointerDown}
                  className={styles.flyoutSwatch}
                  style={{ background: item.color, transform: itemTransform(item) }}
                  title={item.color}
                  aria-label={t('palette.selectColor', { color: item.color })}
                  onClick={() => { onSelectColor(hexToRgb(item.color!)); onFlyoutChange(null) }}
                />
              ) : (
                <button
                  key={item.action!}
                  className={styles.flyoutPickerBtn}
                  style={{ transform: itemTransform(item) }}
                  title={t(PALETTE_ACTION_LABEL_KEYS[item.action!])}
                  aria-label={t(PALETTE_ACTION_LABEL_KEYS[item.action!])}
                  // Swapping and switching a colour off leave the fan open:
                  // both are things done *to* the pair while looking at it, and
                  // a fan that shut after each one would have to be reopened to
                  // see what it did. Opening the full picker closes it, because
                  // that is a move to another surface.
                  onClick={() => {
                    if (item.action === 'picker') { onOpenColorPicker(); onFlyoutChange(null); return }
                    if (item.action === 'swap') pair?.onSwap()
                    if (item.action === 'none') pair?.onToggleActive()
                  }}
                >
                  <Icon name={PALETTE_ACTION_ICONS[item.action!]} />
                </button>
              )
            ))}
          </div>
        )}

        {/* The same fan, carrying what a slot can hold instead of colors. Every
            entry is shown, including the one already in the slot and the tool
            already in hand, both marked: a chooser that hides what you have
            makes you work out which of the rest you are holding. */}
        {openSlot !== null && (
          <div className={styles.flyout}>
            {choiceItems.map(({ choice, ...pos }) => {
              const face = slotFace(choice, groups)
              const labelKey = slotChoiceLabelKey(choice)
              const assigned = choice.kind !== 'clear'
                ? sameSlotContent(layout[openSlot], choice)
                : layout[openSlot] === null
              return (
                <button
                  key={slotChoiceKey(choice)}
                  data-choice={slotChoiceKey(choice)}
                  className={clsx(styles.flyoutToolBtn, assigned && styles.flyoutToolBtnActive)}
                  style={{ transform: itemTransform(pos) }}
                  title={labelKey ? t(labelKey) : undefined}
                  aria-label={labelKey ? t(labelKey) : undefined}
                  aria-pressed={assigned}
                  onClick={() => chooseForSlot(openSlot, choice)}
                >
                  {face ? (
                    <>
                      <Icon name={face.icon} />
                      {face.isGroup && <span className={styles.groupMark} aria-hidden="true" />}
                    </>
                  ) : (
                    <Icon name="close" />
                  )}
                </button>
              )
            })}
          </div>
        )}

        {/* (#544) And the same fan again, carrying one group's members. The
            current one is marked rather than hidden, for the reason the slot
            chooser above gives: a chooser that hides what you have makes you
            work out which of the rest you are holding. */}
        {flyout?.kind === 'group' && !brushGroup && (
          <div className={styles.flyout}>
            {memberItems.map(({ group, member, ...pos }) => {
              const current = member.value === groups[group].value
              return (
                <button
                  key={member.value}
                  data-member={member.value}
                  className={clsx(styles.flyoutToolBtn, current && styles.flyoutToolBtnActive)}
                  style={{ transform: itemTransform(pos) }}
                  title={member.label}
                  aria-label={member.label}
                  aria-pressed={current}
                  onClick={() => chooseGroupMember(group, member.value)}
                >
                  <Icon name={member.icon} />
                </button>
              )
            })}
          </div>
        )}
      </div>
      {brushGroup && <OptionPopup options={groups[brushGroup].members.map(member => ({ ...member, icon: member.action ? member.icon : undefined }))} value={groups[brushGroup].value}
        onSelect={value => chooseGroupMember(brushGroup, value)} onDismiss={() => onFlyoutChange(null)}
        label={t(brushGroup === 'drawing' ? 'tool.drawing' : brushGroup === 'eraser' ? 'tool.eraser' : 'tool.smudge')}
        popupRef={picker.popupRef} style={picker.style} />}
    </>
  )
}
