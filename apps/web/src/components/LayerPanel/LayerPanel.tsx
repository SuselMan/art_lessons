import { memo, useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { TooltipButton } from '../Tooltip'
import type { Dispatch, SetStateAction } from 'react'
import clsx from 'clsx'
import { newLayerId } from './newLayerId'
import {
  DndContext,
  closestCenter,
  pointerWithin,
  DragOverlay,
  useSensor,
  useSensors,
  MouseSensor,
  TouchSensor,
  type CollisionDetection,
  type DragStartEvent,
  type DragOverEvent,
  type DragMoveEvent,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { LayerState, OperationDraft } from '@grafetto/shared'
import { LAYER_BLEND_MODES, BACKGROUND_LAYER_ID } from '@grafetto/shared'
import { useT } from '../../i18n'
import { hexToRgb, rgbToHex } from '../../lib/browser/color'
import { localAuthor } from '../../lib/browser/localAuthor'
import { readPaperColors, rememberPaperColor } from '../../lib/browser/paperColors'
import { OptionSelect } from '../OptionPicker'
import { Button } from '../Button'
import { Modal } from '../Modal'
import { ColorPicker } from '../ColorPicker'
import { Icon } from '../Icon'
import { PrecisionSlider } from '../PrecisionSlider'
import { useConfirmDialog } from '../ConfirmDialog/useConfirmDialog'
import { LayerRow } from './LayerRow'
import { buildFlatList, buildDropZoneMap, reconstructHierarchy, S_BOT } from './flatList'
import {
  toggleSelection, toggleSelectAll, isAllSelected, shouldExitOnEmpty, beyondTolerance,
} from './selection'
import { patchItem } from './utils'
import { buildDuplicateOps } from './duplicate'
import { rollUpDrawerColors } from './drawerColors'
import {
  isFolder, parentOf, getVisibleOrder, collectDescendants, computeMergeOrder,
  placementAbove, normalizeMoveSet, isLockedByAncestor, soloKeepSet,
} from '../../lib/layers/layers'
import { readImageFile } from '../../lib/browser/image'
import styles from './LayerPanel.module.css'

export interface LayerPanelProps {
  initialBackgroundColor: string
  layerState: LayerState
  /** Local per-user view state only: selection, collapse, local lock. */
  onChange:   Dispatch<SetStateAction<LayerState>>
  /** Shared content changes go through the operation log (ADR 002). */
  onOp:       (draft: OperationDraft) => void
  // (#254/#260) Whether the current viewer is this room's owner — gates the
  // owner-lock toggle (toolbar button + LayerRow's own badge). Everyone
  // still *sees* an owner-locked layer's indicator; only the owner can
  // flip it.
  offline?: boolean
  isOwner:    boolean
  // (#263) Engine-backed read-only check — does this layer currently have
  // any painted content? Gates handleDelete's confirm() the same way
  // Clear-layer's own confirm (#171) is gated, except per-layer rather than
  // always-on: an empty layer/selection still deletes with no prompt.
  captureReview?: () => () => number | undefined
  hasLayerContent: (layerId: string) => boolean
  /** (#557) The viewer's solo — local view state that lives beside
   *  `layerState` rather than in it (see the store slice for why), so it
   *  arrives as its own prop instead of through `onChange`. Empty = off. */
  soloIds: readonly string[]
  onSoloChange: (ids: string[]) => void
  /** (#574) Opens the filter dialog on a layer. The dialog lives in the Room,
   *  not here: its preview draws on the canvas, which this panel never owns. */
  onOpenFilters?: (layerId: string) => void
  /** Layer id → the colours of the peers drawing into it right now. Each such
   *  row gets an outline in those colours; a collapsed folder takes on the
   *  colours of everything inside it, since its rows are not on screen. */
  drawerColors?: Readonly<Record<string, readonly string[]>>
  /** (#608) Decodes a raster ahead of its `image_import`, so the op paints
   *  synchronously instead of on a later frame — see handleImportImageChange. */
  preloadImage?: (src: string) => Promise<void>
  /** (#608) An import has landed on its new layer, which is now active: hand
   *  the user the tool that moves it. The Room decides whether it may. */
  onImageImported?: () => void
}

// (#411) How long a still finger has to rest on a row to open selection mode,
// and how far it may drift while doing so. The tolerance matters more than it
// looks: the row is scrollable again now that dragging moved to the grip, so
// without it a slow scroll would cross the threshold and drop the user into a
// mode they never asked for.
const LONG_PRESS_MS = 500
const LONG_PRESS_TOLERANCE_PX = 8

/** How long a finger must rest on a row before it may drag it. Shorter than
 *  `LONG_PRESS_MS` on purpose: on touch the drag arms first and the release
 *  decides what the gesture was, so this is the point where "still holding"
 *  becomes committed, not where anything is decided. */
const TOUCH_DRAG_DELAY_MS = 400

// Preserve hold-to-drag on the row, where a swipe must remain free to scroll.
// A touch starting on the grip can claim the drag as soon as the finger moves.
class LayerTouchSensor extends TouchSensor {
  constructor(props: ConstructorParameters<typeof TouchSensor>[0]) {
    const target = props.event.target
    const onGrip = target instanceof Element && target.closest('[data-layer-drag-grip]')
    super(onGrip ? { ...props, options: { ...props.options, activationConstraint: { distance: 5 } } } : props)
  }
}

// Wrapped in memo (#127): Room re-renders far more often than layerState/
// onChange/onOp actually change (e.g. every pointermove while panning, #126)
// — without this, the whole DndContext + N LayerRow tree below re-renders
// and re-diffs on every one of those. Safe because all three props are
// already stable across unrelated Room re-renders: onChange is Room's
// setLayerState (a setState setter, stable by React's own guarantee) and
// onOp is Room's dispatchOp, itself useCallback'd off syncFromLog, which
// has an empty dependency array — see Room/index.tsx. hasLayerContent
// (#263) is the same shape as onOp: a useCallback'd wrapper over
// engineRef.current with an empty dependency array, stable for the same
// reason.
export const LayerPanel = memo(function LayerPanel({
  initialBackgroundColor, layerState, onChange, onOp, isOwner, offline = false, captureReview, hasLayerContent, soloIds, onSoloChange, onOpenFilters,
  drawerColors, preloadImage, onImageImported,
}: LayerPanelProps) {
  const t = useT()
  const { items, rootOrder, activeId, selectedIds } = layerState
  const activeItem = items[activeId]
  const backgroundColor = layerState.backgroundColor ?? initialBackgroundColor
  const [backgroundDraft, setBackgroundDraft] = useState<[number, number, number] | null>(null)
  const [recentColors, setRecentColors] = useState<string[]>([])
  const openBackgroundColor = useCallback(() => {
    setRecentColors(readPaperColors(localAuthor()).colors)
    setBackgroundDraft(hexToRgb(backgroundColor))
  }, [backgroundColor])

  const flatList = useMemo(() => buildFlatList(layerState), [layerState])
  const flatIds  = useMemo(() => flatList.map(f => f.id), [flatList])
  const rowDrawerColors = useMemo(
    () => (drawerColors ? rollUpDrawerColors(layerState, drawerColors) : {}),
    [layerState, drawerColors],
  )
  const dropZone = useMemo(() => buildDropZoneMap(flatList), [flatList])

  const [dragId, setDragId]                     = useState<string | null>(null)
  /** Whether the armed drag has actually gone anywhere yet. On touch the drag
   *  arms while the finger is still resting, and the release may turn out to
   *  have meant "select" — so nothing may *look* picked up until it moves, or
   *  every long press would show a row lifting and dropping back. */
  const [dragMoved, setDragMoved]               = useState(false)
  /** The same fact as `dragMoved`, readable synchronously. `onDragEnd` has to
   *  know whether the gesture went anywhere, and it cannot ask the state
   *  (stale inside the callback) nor the event: `DragEndEvent.delta` is derived
   *  from the ending event's coordinates, and a `touchend` carries no touch
   *  point — it reported zero travel for drags that plainly had travelled. */
  const dragMovedRef                            = useRef(false)
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null)
  // (#310) Which row's name is being edited in place. Lifted out of LayerRow
  // so the row menu's Rename can start the same inline edit a double-click
  // starts — it used to open a window.prompt instead.
  const [editingId, setEditingId]               = useState<string | null>(null)

  const { confirm } = useConfirmDialog()

  const longPressRef = useRef<{ id: string; timer: number; x: number; y: number } | null>(null)

  /** Set when a long press fires, cleared by `handleSuppressedClick`. */
  const suppressClickRef = useRef(false)

  /**
   * Swallows the `click` that lifting the finger produces at the end of a long
   * press (#411 follow-up).
   *
   * Not merely redundant — actively destructive, and not only on the row it
   * started from. Opening the mode inserts the selection bar above the list,
   * so everything below shifts down by its height while the finger is still
   * on the glass; the click is then hit-tested against the *new* layout and
   * lands on whatever slid under it. Emulating a tablet, a long press on the
   * top row released onto the freshly-drawn "Select all" button and selected
   * every layer in the panel.
   *
   * Hence the capture phase on the panel as a whole rather than a check inside
   * the row handler: the click cannot be relied on to arrive anywhere in
   * particular, so the only safe thing to know about it is that it belongs to
   * a gesture already fully answered.
   */
  const handleSuppressedClick = useCallback((e: React.MouseEvent) => {
    if (!suppressClickRef.current) return
    suppressClickRef.current = false
    e.stopPropagation()
    e.preventDefault()
  }, [])

  /** Clears the suppression on any fresh press anywhere in the panel.
   *
   *  The flag means "throw away the click belonging to the gesture that just
   *  ended", and a new press is proof that gesture is over. Without this it
   *  could outlive its own gesture: on touch the release after a long press
   *  does not always produce a click at all, and the flag then ate the *next*
   *  tap instead — reproduced as a dead first press on the toolbar right after
   *  entering selection mode with a finger. */
  const handlePanelPointerDownCapture = useCallback(() => {
    suppressClickRef.current = false
  }, [])

  // (#411) Selection mode. Panel-local rather than store state, same as
  // `dragId` and `editingId` above: it is a property of this panel's current
  // interaction, not of the room. What it produces — `selectedIds` — does live
  // in the store, and deliberately outlives the mode, because selecting layers
  // and *then* reaching for the transform tool is the whole point.
  const [selectionMode, setSelectionMode] = useState(false)

  // The mouse uses its own sensor so it cannot claim touch swipes. Touches
  // on the rest of the row keep the delay: a swipe scrolls, a hold and move
  // reorders, and a hold without moving opens selection mode.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(LayerTouchSensor, { activationConstraint: { delay: TOUCH_DRAG_DELAY_MS, tolerance: 5 } }),
  )

  // ── item mutations ───────────────────────────────────────────────────────────

  /** (#412) What a panel-level action applies to: the selection when there is
   *  one, otherwise the active row. The same rule `handleDelete` has followed
   *  since multi-select existed — stated once here so the mass actions cannot
   *  drift from it. The background is never a target.
   *
   *  Note this holds whether or not selection mode is *open*: the selection
   *  outlives the mode on purpose (#411), and it would be strange for a
   *  selection the panel still visibly highlights to stop being what actions
   *  act on. */
  const actionTargets = useCallback((state: LayerState): string[] => (
    (state.selectedIds.length > 0 ? state.selectedIds : [state.activeId])
      .filter(id => id && id !== BACKGROUND_LAYER_ID && state.items[id])
  ), [])

  const targets = useMemo(() => actionTargets(layerState), [actionTargets, layerState])

  const handleOpacity = useCallback((id: string, v: number) => {
    // One operation for the whole selection, not one per layer: N operations
    // would take N undos to reverse and would reach other participants as a
    // visible sequence rather than a single change.
    const ids = targets.length > 0 ? targets : [id]
    onOp({ type: 'layer_opacity', layerIds: ids, opacity: v })
  }, [targets, onOp])

  // (#488) An operation now, not a local patch. The lock is shared and has to
  // survive a reload, and nothing outside the log can: a reload has no earlier
  // state to carry a local flag over from. Anyone may flip this one — that is
  // what separates it from the owner lock below.
  //
  // The background's lock isn't anyone's to flip (see isLayerLocked) — its own
  // row renders the button disabled, and this ignores it either way.
  const handleToggleLock = useCallback((id: string) => {
    if (id === BACKGROUND_LAYER_ID) return
    const item = items[id]
    if (item) onOp({ type: 'layer_lock', layerId: id, locked: !item.locked })
  }, [items, onOp])

  /** Mixed selections resolve one way: the control reports "are they all on?"
   *  and setting it makes them all the opposite. Anything else (per-item
   *  flipping) leaves a mixed set mixed, which is the one outcome nobody
   *  presses a mass toggle hoping for. */
  const handleToggleVisibleMass = useCallback(() => {
    if (targets.length === 0) return
    const allVisible = targets.every(id => layerState.items[id]?.visible)
    onOp({ type: 'layer_visibility', layerIds: targets, visible: !allVisible })
  }, [targets, layerState, onOp])

  /** (#488) One operation per target rather than one naming them all. Unlike
   *  `layer_visibility`, `layer_lock` names a single layer on purpose — see its
   *  own doc comment — so a mass toggle is a handful of entries, which is what
   *  a handful of rows should cost. */
  const handleToggleLockMass = useCallback(() => {
    if (targets.length === 0) return
    const allLocked = targets.every(id => layerState.items[id]?.locked)
    for (const id of targets) {
      if (id === BACKGROUND_LAYER_ID) continue
      onOp({ type: 'layer_lock', layerId: id, locked: !allLocked })
    }
  }, [targets, layerState, onOp])

  // (#254/#260) Unlike handleToggleLock above (a purely local view-state
  // patch), this goes through the operation log — ownerLocked must be
  // synchronized to every participant and enforced server-side (#258), not
  // just a client-side gate. Server-side, non-owner senders of this op type
  // are rejected outright (see socketHandlers.ts's isOperationAllowed), so
  // this is never actually wired to a control a non-owner can reach — but
  // stays independent of `isOwner` itself so it doesn't silently no-op if
  // that ever changes.
  const handleToggleOwnerLock = useCallback((id: string) => {
    const item = items[id]
    if (item) onOp({ type: 'layer_owner_lock', layerId: id, locked: !item.ownerLocked })
  }, [items, onOp])

  // The row's own eye stays per-row even with a selection open: it names its
  // target by sitting on it, and the mass version has its own button.
  const handleToggleVisible = useCallback((id: string) => {
    const item = items[id]
    if (item) onOp({ type: 'layer_visibility', layerIds: [id], visible: !item.visible })
  }, [items, onOp])

  const handleToggleCollapse = useCallback((id: string) =>
    onChange(patchItem(id, prev => isFolder(prev) ? { collapsed: !prev.collapsed } : {}))
  , [onChange])

  // ── solo (#557) ──────────────────────────────────────────────────────────────

  /** What the solo keeps on screen, re-derived from the live tree; `null`
   *  when no solo is on — including when every soloed layer has since been
   *  deleted, which is why `soloActive` reads this and not `soloIds.length`. */
  const soloKeep = useMemo(() => soloKeepSet(layerState, soloIds), [layerState, soloIds])
  const soloActive = soloKeep !== null

  /** The row's own solo: this layer alone, or out of the solo if this row is
   *  the one soloed. A single raster layer also becomes the active one — the
   *  reason to look at one layer alone is nearly always to work on it, and a
   *  solo that left the hand on a layer it just put out of view would be a
   *  silent refusal to draw (the hidden-layer gate, #359). A folder is not
   *  activated: it holds no pixels to draw on. */
  const handleSolo = useCallback((id: string) => {
    if (soloIds.includes(id)) {
      onSoloChange([])
      return
    }
    onSoloChange([id])
    const item = items[id]
    if (item && item.kind === 'layer' && id !== BACKGROUND_LAYER_ID) {
      onChange(p => ({ ...p, activeId: id }))
    }
  }, [soloIds, items, onSoloChange, onChange])

  /** The toolbar's version: one button that reads as a switch. Off → solo the
   *  panel's current targets (the selection when one is open, else the active
   *  row, the #412 rule); on → end the solo, whatever it was. */
  const handleSoloToolbar = useCallback(() => {
    if (soloActive) onSoloChange([])
    else onSoloChange(actionTargets(layerState))
  }, [soloActive, onSoloChange, actionTargets, layerState])

  const handleRename = useCallback((id: string, name: string) =>
    onOp({ type: 'layer_rename', layerId: id, name })
  , [onOp])

  // ── selection ────────────────────────────────────────────────────────────────

  /** Adds or removes one row, leaving `activeId` alone (#411).
   *
   *  Leaving it alone is the deliberate part. `activeId` is where strokes
   *  land; if ticking checkboxes moved it, closing the mode would hand the
   *  brush to whichever row happened to be ticked last. The cost is that the
   *  panel shows two different marks at once — one active row, N selected ones
   *  — and they have to stay visually distinct.
   *
   *  Emptying the selection closes the mode. Entering it from the toolbar with
   *  nothing selected does not, or the button could never be used. */
  const toggleSelected = useCallback((id: string) => {
    onChange(p => {
      const next = toggleSelection(p.selectedIds, id)
      if (shouldExitOnEmpty(p.selectedIds, next)) setSelectionMode(false)
      return { ...p, selectedIds: next }
    })
  }, [onChange])

  /** Every row the panel is currently showing, background excluded — "all"
   *  means what is on screen, so a collapsed folder counts as one tick rather
   *  than silently dragging in contents the user cannot see. Nothing is lost
   *  by that: operations resolve a folder's descendants themselves (see
   *  handleDelete's collectDescendants). */
  const selectableIds = useMemo(() => getVisibleOrder(layerState), [layerState])
  const allSelected = isAllSelected(selectableIds, selectedIds)

  /** Deliberately does *not* close the mode when it empties the selection,
   *  unlike unticking the last row by hand (see toggleSelected). Unticking the
   *  last row reads as "done with this"; pressing "Deselect all" reads as
   *  "start over", and throwing the user out of the mode they are mid-way
   *  through using would be the opposite of what they asked for. */
  const handleSelectAll = useCallback(() => {
    onChange(p => ({ ...p, selectedIds: toggleSelectAll(getVisibleOrder(p), p.selectedIds) }))
  }, [onChange])

  const handleExitSelection = useCallback(() => setSelectionMode(false), [])

  // Escape leaves the mode. Kept off the room's global hotkey map on purpose:
  // that one is about the canvas, and this is only meaningful while the panel
  // is in a state the canvas knows nothing about.
  useEffect(() => {
    if (!selectionMode) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelectionMode(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectionMode])

  const handleActivate = useCallback((id: string, e: React.MouseEvent) => {
    // In selection mode a plain tap ticks the row — no modifier to discover,
    // which is the entire reason this mode exists.
    if (selectionMode) {
      toggleSelected(id)
      return
    }

    if (id === BACKGROUND_LAYER_ID) {
      onChange(p => ({ ...p, activeId: id, selectedIds: [] }))
      return
    }

    onChange(p => {
      const prevActive = p.activeId
      const sel = p.selectedIds

      if (e.shiftKey && prevActive && prevActive !== id && prevActive !== BACKGROUND_LAYER_ID) {
        const all = getVisibleOrder(p)
        const i1 = all.indexOf(prevActive)
        const i2 = all.indexOf(id)
        if (i1 < 0 || i2 < 0) return { ...p, activeId: id, selectedIds: [] }
        const range = all.slice(Math.min(i1, i2), Math.max(i1, i2) + 1)
        return { ...p, activeId: id, selectedIds: range }
      }

      if (e.ctrlKey || e.metaKey) {
        return {
          ...p,
          activeId: id,
          selectedIds: sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id],
        }
      }

      return { ...p, activeId: id, selectedIds: [] }
    })
  }, [onChange, selectionMode, toggleSelected])

  /** Opens selection mode with `id` ticked — the single outcome both entry
   *  paths produce, so a mouse and a finger cannot drift apart.
   *
   *  Suppressing the click is part of it, not an afterthought: whichever path
   *  got here, the finger or button is still down, and its release fires a
   *  `click` that would immediately untick the row this just ticked. */
  const openSelectionAt = useCallback((id: string) => {
    if (id === BACKGROUND_LAYER_ID) return // background never joins multi-select
    suppressClickRef.current = true
    setSelectionMode(true)
    onChange(p => ({
      ...p,
      selectedIds: p.selectedIds.includes(id) ? p.selectedIds : [...p.selectedIds, id],
    }))
  }, [onChange])

  /** The mouse's route into selection mode: hold still, and since a still mouse
   *  never arms a drag (PointerSensor wants 5px of travel), nothing competes
   *  for the gesture and a plain timer is enough.
   *
   *  A finger does not come through here — its hold arms the drag first, and
   *  `onDragEnd` decides. The timer is still started on touch and simply loses
   *  the race to `onDragStart`, which cancels it. */
  const handlePointerDown = useCallback((id: string, e: React.PointerEvent) => {
    // Any fresh press starts a new story: a flag left standing by a long press
    // whose click never arrived (the pointer moved, the row unmounted) must not
    // swallow the next real tap.
    suppressClickRef.current = false
    // Mouse only. A finger's route into selection mode is the drag-end path,
    // and running this timer for it as well is not merely redundant — a
    // scrolling finger never delivers the `pointermove` that would cancel it,
    // because the browser fires `pointercancel` the moment it takes the pan
    // and then goes quiet. The timer would survive the swipe and fire into it.
    if (e.pointerType !== 'mouse') return
    if (id === BACKGROUND_LAYER_ID) return
    if (selectionMode) return              // already there; a tap is enough
    if (longPressRef.current) window.clearTimeout(longPressRef.current.timer)
    longPressRef.current = {
      id, x: 0, y: 0,
      timer: window.setTimeout(() => openSelectionAt(id), LONG_PRESS_MS),
    }
  }, [openSelectionAt, selectionMode])

  const handlePointerUp = useCallback(() => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer)
      longPressRef.current = null
    }
  }, [])

  // A finger that travels is scrolling the list, not resting on a row.
  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    const pending = longPressRef.current
    if (!pending) return
    if (pending.x === 0 && pending.y === 0) {
      pending.x = e.clientX
      pending.y = e.clientY
      return
    }
    if (beyondTolerance(pending, { x: e.clientX, y: e.clientY }, LONG_PRESS_TOLERANCE_PX)) {
      handlePointerUp()
    }
  }, [handlePointerUp])

  // ── add / delete ─────────────────────────────────────────────────────────────

  /** Where a newly minted row goes — directly above the active one (#378) —
   *  plus the one side effect that placement implies.
   *
   *  That side effect is opening the folder when the new row landed in one:
   *  `placementAbove` follows the active row inside a folder, and a *collapsed*
   *  folder would then swallow the row whole — the panel's answer to the
   *  click would be no visible change at all, which reads as a broken button.
   *  It costs no operation: `collapsed` is per-user view state and never
   *  enters the log (see overlayLocalFields).
   *
   *  (#410) Shared by every button that creates a row, folders included. A new
   *  folder used to be placed by a second helper, `rootPlacementAbove`, which
   *  existed only because a folder could not be a folder's child and so had to
   *  climb to the active row's root ancestor. That exception is gone, and one
   *  rule now answers for all three buttons.
   */
  const placeAbove = useCallback((): { parentId: string | null; index: number } => {
    const placement = placementAbove(layerState, activeId)
    onChange(p => {
      const parent = placement.parentId === null ? undefined : p.items[placement.parentId]
      return parent && isFolder(parent) && parent.collapsed
        ? patchItem(parent.id, { collapsed: false })(p)
        : p
    })
    return placement
  }, [activeId, layerState, onChange])

  /** Mints a layer above the active row and selects it — shared by the two
   *  buttons that create one, the `+` and a reference import, so they can't
   *  drift into placing layers by different rules. */
  const addLayerAbove = useCallback((newId: string, name: string, maskFor?: string) => {
    onOp({ ...(maskFor && { maskFor }), type: 'layer_add', layerId: newId, name, ...placeAbove() })
    onChange(p => ({ ...p, activeId: newId, selectedIds: [] }))
  }, [placeAbove, onChange, onOp])

  const handleAddLayer = useCallback(() => {
    const count = Object.values(layerState.items).filter(i => i.kind === 'layer').length
    // Names created here are shared content, not local chrome: they ride the
    // operation log to every participant, so a layer created by a Russian UI
    // reads as "Слой 3" for everyone, exactly like a room name does.
    addLayerAbove(newLayerId(), t('layers.defaultLayerName', { n: count + 1 }))
  }, [addLayerAbove, layerState.items, t])

  // Unlike a new layer, a new folder deliberately does not become the active
  // row: `activeId` is where strokes land, and a folder holds no pixels of its
  // own (the same reason its row menu disables Clear — see #329).
  const handleAddFolder = useCallback(() => {
    const folderId = newLayerId()
    const selection = new Set(selectedIds.filter(id => id !== BACKGROUND_LAYER_ID && items[id]))
    // Walk the whole tree, including collapsed folders, so click order never
    // changes stacking order and selected descendants ride with their folder.
    const ordered = rootOrder.flatMap(id => collectDescendants(layerState, id))
    const movingIds = normalizeMoveSet(layerState, ordered.filter(id => selection.has(id)))
    const visibleSeq = movingIds.length ? captureReview?.()() : undefined
    if (movingIds.length && captureReview && visibleSeq === undefined) return
    const placement = movingIds.length > 0
      ? placementAbove(layerState, movingIds[0])
      : placeAbove()
    onOp({
      type: 'folder_add', layerId: folderId, name: t('layers.defaultFolderName'),
      ...placement,
    })
    if (movingIds.length > 0) {
      onOp({ type: 'layer_move', layerIds: movingIds, parentId: folderId, index: 0, beforeId: null, visibleSeq })
      onChange(p => placement.parentId === null
        ? p
        : patchItem(placement.parentId, { collapsed: false })(p))
    }
  }, [captureReview, selectedIds, items, rootOrder, layerState, placeAbove, onOp, onChange, t])

  // Reference image import (#88) — always its own new layer (never onto an
  // existing one), so image_import can assume a blank target with nothing
  // else racing to paint it. layer_add's name reuses the filename since
  // "Reference" for every import would be indistinguishable in the list.
  const importInputRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)

  const handleImportImageClick = useCallback(() => {
    importInputRef.current?.click()
  }, [])

  const handleImportImageChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return

    setImportError(null)
    try {
      const { dataUrl, width, height } = await readImageFile(file)
      // (#608) Decoded before the op, not after: the transform session opened
      // below frames the layer's painted content, and an import the engine
      // still has to decode is not in the layer yet — the frame would fall
      // back to the whole sheet.
      await preloadImage?.(dataUrl)
      const newId = newLayerId()
      addLayerAbove(newId, file.name.replace(/\.[^./]+$/, '') || t('layers.referenceName'))
      onOp({ type: 'image_import', layerId: newId, image: dataUrl, width, height })
      // (#608) People did not find the transform tool on their own, and moving
      // and sizing a reference is nearly always the next thing done with it —
      // the same reasoning that already opens the gizmo on a paste. Only when
      // the pixels really landed: a refused op (room not ready, editing
      // closed) leaves an empty layer, and a gizmo on it would frame nothing.
      if (hasLayerContent(newId)) onImageImported?.()
    } catch (err) {
      setImportError(err instanceof Error ? err.message : t('layers.importFailed'))
    } finally {
      // Reset only once the read has actually finished (success or failure)
      // rather than immediately on change — resetting the input's value
      // doesn't invalidate the already-grabbed File reference by spec, but
      // there's no upside to doing it before the read is done, either.
      input.value = ''
    }
  }, [addLayerAbove, onOp, t, preloadImage, hasLayerContent, onImageImported])

  const handleDelete = useCallback(async (ids?: string[]) => {
    const targets = (ids ?? (selectedIds.length > 0 ? selectedIds : [activeId]))
      .filter(id => id !== BACKGROUND_LAYER_ID)
    if (!targets.length) return

    // Resolve folder children at emission so replay never depends on what the
    // folder contained at other moments in history.
    const idSet = new Set<string>()
    for (const id of targets) {
      for (const d of collectDescendants(layerState, id)) idSet.add(d)
    }

    const reviewed = captureReview?.()
    // (#263) Mirrors Clear-layer's own confirm (#171): only prompt when
    // there's actually something to lose — an empty layer/selection still
    // deletes silently, same as today.
    if ([...idSet].some(hasLayerContent) && !await confirm({
      title: t('layers.deleteLayer'),
      message: t('layers.confirmDelete'),
      confirmLabel: t('common.delete'),
      danger: true,
    })) return

    const visibleSeq = reviewed?.()
    if (reviewed && visibleSeq === undefined) return
    onOp({ type: 'layer_delete', layerIds: [...idSet], visibleSeq })
    onChange(p => ({ ...p, selectedIds: [] }))
  }, [activeId, selectedIds, layerState, onChange, onOp, hasLayerContent, captureReview, t, confirm])

  // ── duplicate (#449) ─────────────────────────────────────────────────────────

  // The result only exists after admission. Keep drawing on a real layer
  // while waiting, and respect a different selection made in the meantime.
  const pendingSelection = useRef<{ id: string; previous: string } | null>(null)
  useEffect(() => {
    const pending = pendingSelection.current
    if (!pending) return
    if (activeId !== pending.previous && items[pending.previous]) {
      pendingSelection.current = null
      return
    }
    if (!items[pending.id]) return
    pendingSelection.current = null
    onChange(p => p.items[pending.id] ? { ...p, activeId: pending.id, selectedIds: [] } : p)
  }, [items, activeId, onChange])

  /** Duplicates one row, placing the copy directly above the original — in the
   *  original's own container, so duplicating something inside a folder keeps
   *  it there rather than ejecting the copy to root (the same rule
   *  handleMergeDown follows for a merge result).
   *
   *  Inserting *at* the original's index is what puts the copy above it: the
   *  original shifts down one. The copy becomes active, since making a copy to
   *  work on it is the entire point of making one. */
  const handleDuplicate = useCallback((id?: string) => {
    const sourceId = id ?? activeId
    const source = sourceId ? items[sourceId] : null
    if (!source || sourceId === BACKGROUND_LAYER_ID) return

    const containerId = parentOf(layerState, sourceId)
    const container = containerId ? items[containerId] : null
    const siblings = container && isFolder(container) ? container.children : rootOrder
    const idx = siblings.indexOf(sourceId)
    if (idx < 0) return

    // Shared content, like every other name minted here: it rides the log to
    // every participant, so a copy made from a Russian UI reads the same for
    // everyone (see handleAddLayer's own note).
    const { ops, newId } = buildDuplicateOps(
      items, sourceId, containerId, idx, t('layers.copyName', { name: source.name }),
    )
    const visibleSeq = captureReview?.()()
    if (captureReview && visibleSeq === undefined) return
    for (const op of ops) onOp(op.type === 'layer_duplicate' ? { ...op, visibleSeq } : op)
    pendingSelection.current = { id: newId, previous: activeId }
  }, [activeId, items, layerState, rootOrder, onOp, t, captureReview])

  // ── merge ────────────────────────────────────────────────────────────────────

  const emitMerge = useCallback((ids: string[], name: string, parentId: string | null, index: number) => {
    const visibleSeq = captureReview?.()()
    if (captureReview && visibleSeq === undefined) return
    const newId = newLayerId()
    onOp({
      type: 'layer_merge', visibleSeq, layerId: newId, name,
      sources: computeMergeOrder(layerState, ids),
      parentId, index,
    })
    pendingSelection.current = { id: newId, previous: activeId }
  }, [layerState, activeId, onOp, captureReview])

  const handleMergeSelected = useCallback(() => {
    const ids = selectedIds.filter(id => id !== BACKGROUND_LAYER_ID && items[id]?.kind === 'layer')
    if (ids.length < 2) return
    // Result lands at the topmost selected layer's own position in its own
    // container, mirroring handleMergeDown below — previously this always
    // inserted at root, ejecting the merge result out of whatever folder it
    // came from (#77).
    const containerId = parentOf(layerState, ids[0])
    const container = containerId ? items[containerId] : null
    const siblings = container && isFolder(container) ? container.children : rootOrder
    const idx = Math.min(...ids.map(id => siblings.indexOf(id)).filter(i => i >= 0))
    emitMerge(ids, t('layers.mergedName'), containerId, idx)
  }, [selectedIds, items, layerState, rootOrder, emitMerge, t])

  const handleMergeDown = useCallback((id?: string) => {
    const sourceId = id ?? activeId
    if (!sourceId || sourceId === BACKGROUND_LAYER_ID) return
    const containerId = parentOf(layerState, sourceId)
    const container = containerId ? items[containerId] : null
    const siblings = container && isFolder(container) ? container.children : rootOrder
    const idx = siblings.indexOf(sourceId)
    const belowId = siblings.slice(idx + 1).find(sid => items[sid]?.kind === 'layer' && sid !== BACKGROUND_LAYER_ID) ?? null
    if (idx < 0 || !belowId) return
    // The merged layer takes the source's slot in its own container. Both
    // removed ids sit at idx or later, so idx is already the post-removal index.
    emitMerge([sourceId, belowId], `${items[sourceId].name} + ${items[belowId].name}`, containerId, idx)
  }, [activeId, layerState, rootOrder, items, emitMerge])

  // ── row menu ─────────────────────────────────────────────────────────────────

  // (#328) The menu itself now lives in the row (shared `Menu`), so the panel
  // only supplies the actions. (#310) Rename starts the row's own inline edit —
  // the same one a double-click on the name starts, and the same in-place shape
  // MyLessons uses for renaming a room.
  const handleStartEditing = useCallback((id: string) => setEditingId(id), [])
  const handleStopEditing = useCallback(() => setEditingId(null), [])

  const handleMenuDelete = useCallback((id: string) => { void handleDelete([id]) }, [handleDelete])

  // (#329) Clearing a layer used to be a "Clear canvas" button in the room
  // header, which was never what it did: it emits `layer_clear` for one layer
  // — the active one, whichever that happened to be. As a row action it says
  // what it means and names its target. Same confirm-only-if-there's-something
  // -to-lose gate as handleDelete above (#263).
  const handleClear = useCallback(async (id: string) => {
    const reviewed = captureReview?.()
    if (hasLayerContent(id) && !await confirm({
      title: t('layers.clearLayer'),
      message: t('layers.confirmClear', { name: items[id]?.name ?? '' }),
      confirmLabel: t('layers.clearLayer'),
      danger: true,
    })) return
    const visibleSeq = reviewed?.()
    if (reviewed && visibleSeq === undefined) return
    onOp({ type: 'layer_clear', layerId: id, visibleSeq })
  }, [items, onOp, hasLayerContent, captureReview, confirm, t])

  // ── DnD ──────────────────────────────────────────────────────────────────────

  // pointerWithin does literal hit-testing (pointer inside rect), so it reliably
  // catches small drop targets (the sentinel) that closestCenter tends to skip in
  // favor of a taller neighboring row. Fall back to closestCenter when the pointer
  // isn't within any droppable (e.g. dragged past the edges of the list).
  const collisionDetection: CollisionDetection = useCallback(args => {
    const hits = pointerWithin(args)
    return hits.length > 0 ? hits : closestCenter(args)
  }, [])

  const dragReview = useRef<(() => number | undefined) | undefined>(undefined)
  const onDragStart = useCallback((e: DragStartEvent) => {
    dragReview.current = captureReview?.()
    handlePointerUp() // a started drag is not a long-press — cancel the pending select
    setDragId(String(e.active.id))
    dragMovedRef.current = false
    setDragMoved(false)
    setDragOverFolderId(null)
  }, [handlePointerUp, captureReview])

  const onDragMove = useCallback((e: DragMoveEvent) => {
    if (Math.hypot(e.delta.x, e.delta.y) <= LONG_PRESS_TOLERANCE_PX) return
    dragMovedRef.current = true
    setDragMoved(true)
  }, [])

  // Build the contiguous block of ids that moves together with `id`. For a
  // folder this is everything from its header to its own sentinel inclusive;
  // for anything else it's just the id itself.
  //
  // (#410) Read as a slice of the flat list rather than assembled from the
  // folder's children, which is what it used to do and what would have needed
  // recursion once folders nest — nested headers and their sentinels are in
  // there too, and reassembling them in the right order is exactly the work
  // buildFlatList already did. Taking the slice also makes a drop inside the
  // dragged folder's own subtree structurally impossible rather than merely
  // rejected: the whole block leaves `remainingIds`, so none of its rows are
  // available as a target while it is in the air.
  const blockFor = useCallback((id: string): string[] => {
    const item = items[id]
    if (!item || !isFolder(item)) return [id]
    const start = flatIds.indexOf(id)
    const end = flatIds.indexOf(`${S_BOT}${id}`)
    if (start < 0 || end < start) return [id]
    return flatIds.slice(start, end + 1)
  }, [items, flatIds])

  /** (#413) What a drag starting on `id` actually carries.
   *
   *  Grabbing a row that is part of the selection takes the whole selection;
   *  grabbing one outside it takes only that row and leaves the selection
   *  alone. The alternative — always dragging the selection — makes an
   *  unrelated row impossible to nudge without first clearing a selection the
   *  user may still want.
   *
   *  Normalised (a folder swallows its selected descendants) and re-ordered
   *  into the panel's own top→bottom order, which is the order the group will
   *  land in. A selection is built by tapping, so its natural order is the
   *  order things were tapped in — meaningless as a layer order, and jarring
   *  if a drop reshuffled the rows to match it. */
  const movingIdsFor = useCallback((id: string): string[] => {
    if (!selectedIds.includes(id)) return [id]
    const normalized = new Set(normalizeMoveSet(layerState, selectedIds))
    const ordered = flatIds.filter(fid => normalized.has(fid))
    return ordered.length > 0 ? ordered : [id]
  }, [selectedIds, layerState, flatIds])

  /** Every row travelling with the current drag (#413) — dnd-kit only knows
   *  about the one under the pointer, so the rest have to be dimmed by hand or
   *  a group drag looks like a single-row drag with four rows left behind. */
  const draggingIds = useMemo(
    () => new Set(dragId && dragMoved ? movingIdsFor(dragId).flatMap(blockFor) : []),
    [dragId, dragMoved, movingIdsFor, blockFor],
  )

  const dragPreview = draggingIds.size === 0
    ? []
    : flatList.filter(entry => entry.kind !== 'sentinel' && draggingIds.has(entry.id))
  const grabbedRowIndex = dragPreview.findIndex(entry => entry.id === dragId)

  // Where would `activeId`'s block land if dropped on `overId` right now?
  // Mirrors dnd-kit's own arrayMove: overId's position is read from the
  // ORIGINAL (pre-removal) list, so dragging down past a target lands after
  // it and dragging up past it lands before it. That directionality is what
  // makes the folder header resolve correctly on its own — hovering it while
  // moving down means "enter as first child", moving up means "stay above,
  // outside" — without needing any pixel/rect math.
  const computeInsertIndex = useCallback((grabbedId: string, overId: string) => {
    const allIds = flatIds
    // (#413) The block is every moving item's own block, concatenated in flat
    // order — one row for a plain drag, several for a group. Everything below
    // already worked on an arbitrary *set* (`remainingIds` is a filter, not a
    // slice), so a non-contiguous selection needs nothing special here.
    const movingIds = movingIdsFor(grabbedId)
    const activeBlock = movingIds.flatMap(blockFor)
    const activeSet = new Set(activeBlock)
    if (activeSet.has(overId)) return null

    // Direction is read from the row under the finger, not from the first
    // member of the block: with a scattered selection the topmost member can
    // be far from where the gesture actually is, and "am I moving up or down"
    // is a question about the gesture.
    const blockStart = allIds.indexOf(grabbedId)
    const overIndexOriginal = allIds.indexOf(overId)
    if (overIndexOriginal < 0) return null

    const remainingIds = allIds.filter(id => !activeSet.has(id))
    const overIndexRemaining = remainingIds.indexOf(overId)
    if (overIndexRemaining < 0) return null

    const insertIndex = overIndexOriginal > blockStart ? overIndexRemaining + 1 : overIndexRemaining
    return { movingIds, activeBlock, remainingIds, insertIndex }
  }, [flatIds, blockFor, movingIdsFor])

  const onDragOver = useCallback((e: DragOverEvent) => {
    const overId    = e.over?.id ? String(e.over.id) : null
    const activeIdD = String(e.active.id)
    if (!overId) { setDragOverFolderId(null); return }

    const overItem = items[overId]
    if (overItem && isFolder(overItem)) {
      // (#410) A folder hovering a folder used to bail out here without a
      // highlight, because it could never enter one. It can now, and the
      // highlight is the only signal that it will.
      const result = computeInsertIndex(activeIdD, overId)
      // Entering means the block ends up right after the header, i.e. at the
      // header's own (post-removal) index + 1.
      const headerIndex = result?.remainingIds.indexOf(overId)
      setDragOverFolderId(result && headerIndex != null && result.insertIndex > headerIndex ? overId : null)
      return
    }
    setDragOverFolderId(dropZone[overId] ?? null)
  }, [items, dropZone, computeInsertIndex])

  const onDragEnd = useCallback((e: DragEndEvent) => {
    setDragId(null)
    const travelled = dragMovedRef.current
    dragMovedRef.current = false
    setDragMoved(false)
    setDragOverFolderId(null)
    const { active, over } = e

    // A hold that armed the drag and then let go without going anywhere was
    // never a reorder — it is the long press. On touch this is the only place
    // it can be recognised, because arming the drag is what cancelled the timer
    // that would otherwise have caught it.
    if (!travelled) {
      openSelectionAt(String(active.id))
      return
    }

    if (!over || active.id === over.id) return

    const activeIdDnD = String(active.id)
    const overId      = String(over.id)

    // Background is immovable.
    if (activeIdDnD === BACKGROUND_LAYER_ID) return

    const activeItemDnD = items[activeIdDnD]
    if (!activeItemDnD) return

    const result = computeInsertIndex(activeIdDnD, overId)
    if (!result) return
    const { movingIds, activeBlock, remainingIds } = result
    let insertIndex = result.insertIndex

    // Prevent dropping below background.
    const bgIndex = remainingIds.indexOf(BACKGROUND_LAYER_ID)
    if (bgIndex >= 0 && insertIndex > bgIndex) insertIndex = bgIndex

    const workingIds = [
      ...remainingIds.slice(0, insertIndex),
      ...activeBlock,
      ...remainingIds.slice(insertIndex),
    ]

    const { rootOrder: nextOrder, items: nextItems } = reconstructHierarchy(workingIds, items)

    // (#410) A guard used to sit here refusing any result in which the dragged
    // folder had become another folder's child. Nesting is the point now, and
    // the one case it still needs to refuse — a folder landing inside its own
    // subtree — cannot be expressed by this gesture at all: `blockFor` lifts
    // that whole subtree out of `remainingIds`, so there is no row belonging to
    // it left on screen to aim at. `applyMove` refuses it anyway, for the
    // operations this panel did not author.

    // Reduce the reconstructed hierarchy to a delta: where did the group land?
    // A delta op keeps concurrent reorders composable — a full order list would
    // let a later reorder swallow another user's undo.
    //
    // (#413) Read off the *first* moving item and taken as the position of the
    // whole run. That holds because the run was spliced into `workingIds`
    // contiguously just above, so its members come back as adjacent siblings of
    // one container — which is also exactly what `applyMove` reconstructs from
    // a single `(parentId, index)`.
    const anchor = movingIds[0]
    let parentId: string | null = null
    let index = nextOrder.indexOf(anchor)
    for (const it of Object.values(nextItems)) {
      if (isFolder(it) && it.children.includes(anchor)) {
        parentId = it.id
        index = it.children.indexOf(anchor)
        break
      }
    }
    const visibleSeq = dragReview.current?.()
    if (captureReview && visibleSeq === undefined) return
    const folder = parentId ? nextItems[parentId] : undefined
    const siblings = folder && isFolder(folder) ? folder.children : nextOrder
    if (index < 0 || !movingIds.every((id, i) => siblings[index + i] === id)) return
    const neighbor = siblings[index + movingIds.length]
    const beforeId = neighbor === BACKGROUND_LAYER_ID ? null : neighbor ?? null
    onOp({ type: 'layer_move', layerIds: movingIds, parentId, index, beforeId, visibleSeq })
  }, [captureReview, items, onOp, computeInsertIndex, openSelectionAt])

  // ── toolbar state ────────────────────────────────────────────────────────────

  // Mixed-state readouts for the two mass toggles — "are they all on?", the
  // question their click answers by setting everything to the opposite.
  const allTargetsVisible = targets.length > 0 && targets.every(id => items[id]?.visible)
  const allTargetsLocked  = targets.length > 0 && targets.every(id => items[id]?.locked)

  /** (#412) The slider reads from whatever it writes to. With a selection open
   *  that is the first selected layer, not the active one — the active row can
   *  sit outside the selection entirely, and a readout that stayed put while
   *  the drag visibly changed other layers would look broken. */
  const opacityItem = items[targets[0]] ?? activeItem

  const canMergeSelected = selectedIds.filter(id => id !== BACKGROUND_LAYER_ID && items[id]?.kind === 'layer').length >= 2
  const canMergeDown     = !canMergeSelected
    && activeItem?.kind === 'layer'
    && activeId !== BACKGROUND_LAYER_ID
  const canMerge        = canMergeSelected || canMergeDown
  const canDelete       = activeId !== BACKGROUND_LAYER_ID || selectedIds.some(id => id !== BACKGROUND_LAYER_ID)
  // (#488) The plain lock's own flag, not isLayerLocked: this button toggles
  // the shared lock, so it has to show that lock's state. isLayerLocked answers
  // a different question — "may I paint here" — which the owner lock also
  // decides, and a button that lit up because of the *other* lock would not
  // open when pressed.
  const isActiveLocked  = activeId === BACKGROUND_LAYER_ID || !!activeItem?.locked
  const isActiveOwnerLocked = !!activeItem?.ownerLocked

  // ── render ────────────────────────────────────────────────────────────────────

  return (
    <div
      className={styles.body}
      onPointerUp={handlePointerUp}
      onPointerDownCapture={handlePanelPointerDownCapture}
      onClickCapture={handleSuppressedClick}
    >
      {activeItem?.kind === 'layer' && activeId !== BACKGROUND_LAYER_ID && !selectedIds.length && !activeItem.maskFor && (
        <div className={styles.styleBar}>
          <OptionSelect label={t('layers.blend')} value={activeItem.blendMode ?? 'normal'}
            options={LAYER_BLEND_MODES.map(value => ({ value, label: t(`layers.blend.${value}`) }))}
            onChange={value => {
              const blendMode = LAYER_BLEND_MODES.find(mode => mode === value)
              if (blendMode) onOp({ type: 'layer_style', layerId: activeId, blendMode })
            }} />
          <button type="button" className={styles.clipButton} aria-pressed={!!activeItem.clipped}
            onClick={() => onOp({ type: 'layer_style', layerId: activeId, clipped: !activeItem.clipped })}>
            {t('layers.clip')}
          </button>
          <button type="button" className={styles.clipButton} aria-pressed={!!activeItem.alphaLocked}
            aria-label={t('layers.alphaLock')} title={t('layers.alphaLock')}
            onClick={() => onOp({ type: 'layer_style', layerId: activeId, alphaLocked: !activeItem.alphaLocked })}>
            α
          </button>
        </div>
      )}
      {activeItem?.kind === 'layer' && activeItem.alphaLocked && !selectedIds.length && (
        <div className={styles.styleBar}>{t('layers.alphaHint')}</div>
      )}
      {activeItem?.kind === 'layer' && activeItem.maskFor && (
        <div className={styles.styleBar}>{t('layers.maskHint')}</div>
      )}
      {opacityItem && (
        <div className={styles.opacityBar}>
          <span className={styles.opacityBarLabel}>{t('layers.opacity')}</span>
          {/* (#390) The last production control that was still a raw
              <input type="range">. It now drags like every other slider in
              the app, including the sideways pull for precision — which this
              field wants more than most, since 100 steps of opacity share a
              panel-width track. The dev-only range inputs (room debug
              overlay, sound tuning) stay as they are on purpose. */}
          <PrecisionSlider
            className={styles.opacityBarSlider}
            orientation="horizontal"
            value={opacityItem.opacity}
            min={0} max={1} step={0.01}
            onChange={v => handleOpacity(activeId, v)}
            formatValue={v => `${Math.round(v * 100)}%`}
            title={t('layers.opacity')}
          />
          <span className={styles.opacityBarValue}>{Math.round(opacityItem.opacity * 100)}%</span>
        </div>
      )}

      {/* One toolbar, two sets of actions (#411 follow-up).
          Selection mode used to add a *second* row here, and that was the
          mistake: it appears while the finger is still on the row that
          summoned it, so the whole list slides down by its height under the
          touch. Swapping the contents of the one row keeps its height fixed and
          nothing moves. Also why entering the mode no longer has a button — the
          long press is the way in, and a control that only exists to open a
          mode was itself part of the crowding. */}
      <div className={styles.listToolbar}>
        {selectionMode ? (
          <>
            <TooltipButton tooltipPlacement="left"
              className={styles.toolbarBtn}
              onClick={handleSelectAll}
              title={t(allSelected ? 'layers.deselectAll' : 'layers.selectAll')}
              aria-label={t(allSelected ? 'layers.deselectAll' : 'layers.selectAll')}>
              <Icon name={allSelected ? 'deselect' : 'select_all'} />
            </TooltipButton>
            <TooltipButton tooltipPlacement="left"
              className={styles.toolbarBtn}
              onClick={handleToggleVisibleMass}
              disabled={targets.length === 0}
              title={t(allTargetsVisible ? 'layers.hide' : 'layers.show')}
              aria-label={t(allTargetsVisible ? 'layers.hide' : 'layers.show')}>
              <Icon name={allTargetsVisible ? 'visibility' : 'visibility_off'} />
            </TooltipButton>
            {/* (#557) Next to the mass eye, for the same reason the row's solo
                sits under Hide/Show: the selection is what gets soloed. */}
            <TooltipButton tooltipPlacement="left"
              className={clsx(styles.toolbarBtn, soloActive && styles.toolbarBtnSolo)}
              onClick={handleSoloToolbar}
              disabled={!soloActive && targets.length === 0}
              aria-pressed={soloActive}
              title={t(soloActive ? 'layers.unsolo' : 'layers.soloSelected')}
              aria-label={t(soloActive ? 'layers.unsolo' : 'layers.soloSelected')}>
              <Icon name={soloActive ? 'center_focus_strong' : 'center_focus_weak'} />
            </TooltipButton>
            {/* Lock, merge and delete keep the places they occupy outside the
                mode — the same buttons, aimed at the selection instead of the
                active row. */}
            <span className={styles.toolbarSpacer} />
            <TooltipButton tooltipPlacement="left"
              className={clsx(styles.toolbarBtn, allTargetsLocked && styles.toolbarBtnLocked)}
              onClick={handleToggleLockMass}
              disabled={targets.length === 0}
              title={t(allTargetsLocked ? 'layers.unlock' : 'layers.lock')}
              aria-label={t(allTargetsLocked ? 'layers.unlock' : 'layers.lock')}>
              <Icon name={allTargetsLocked ? 'lock' : 'lock_open'} />
            </TooltipButton>
            <TooltipButton tooltipPlacement="left"
              className={styles.toolbarBtn}
              disabled={offline || !canMergeSelected}
              onClick={handleMergeSelected}
              title={t('layers.mergeSelected')}
              aria-label={t('layers.mergeSelected')}>
              <Icon name="move_down" />
            </TooltipButton>
            <TooltipButton tooltipPlacement="left"
              className={clsx(styles.toolbarBtn, styles.toolbarBtnDanger)}
              onClick={() => void handleDelete()}
              disabled={offline || !canDelete}
              title={t('layers.deleteSelected')}
              aria-label={t('layers.deleteSelected')}>
              <Icon name="delete" />
            </TooltipButton>
            <TooltipButton tooltipPlacement="left"
              className={clsx(styles.toolbarBtn, styles.toolbarBtnDone)}
              onClick={handleExitSelection}
              title={t('common.done')}
              aria-label={t('common.done')}>
              <Icon name="check" />
            </TooltipButton>
          </>
        ) : (
          <>
            <TooltipButton tooltipPlacement="left" className={styles.toolbarBtn} onClick={handleAddLayer} title={t('layers.addLayer')} aria-label={t('layers.addLayer')}>
              <Icon name="add" />
            </TooltipButton>
            <TooltipButton tooltipPlacement="left" className={styles.toolbarBtn}
              disabled={activeItem?.kind !== 'layer' || !!activeItem.maskFor || !!activeItem.clipped || activeId === BACKGROUND_LAYER_ID}
              onClick={() => addLayerAbove(newLayerId(), t('layers.mask') + ' · ' + activeItem.name, activeId)}
              title={t('layers.addMask')} aria-label={t('layers.addMask')}>
              <Icon name="circle" />
            </TooltipButton>
            <TooltipButton tooltipPlacement="left" className={styles.toolbarBtn} disabled={offline && selectedIds.length > 0} onClick={handleAddFolder} title={t('layers.addFolder')} aria-label={t('layers.addFolder')}>
              <Icon name="create_new_folder" />
            </TooltipButton>
            <TooltipButton tooltipPlacement="left" className={styles.toolbarBtn} onClick={handleImportImageClick} title={t('layers.importImage')} aria-label={t('layers.importImage')}>
              <Icon name="add_photo_alternate" />
            </TooltipButton>
            <input
              ref={importInputRef}
              type="file"
              accept="image/*"
              className={styles.hiddenFileInput}
              onChange={handleImportImageChange}
            />
            <span className={styles.toolbarSpacer} />
            <TooltipButton tooltipPlacement="left"
              className={clsx(styles.toolbarBtn, isActiveLocked && styles.toolbarBtnLocked)}
              onClick={() => handleToggleLock(activeId)}
              disabled={activeId === BACKGROUND_LAYER_ID}
              title={t(isActiveLocked ? 'layers.unlockLayer' : 'layers.lockLayer')}
              aria-label={t(isActiveLocked ? 'layers.unlockLayer' : 'layers.lockLayer')}>
              <Icon name={isActiveLocked ? 'lock' : 'lock_open'} />
            </TooltipButton>
            {isOwner && (
              <TooltipButton tooltipPlacement="left"
                className={clsx(styles.toolbarBtn, isActiveOwnerLocked && styles.toolbarBtnOwnerLocked)}
                onClick={() => handleToggleOwnerLock(activeId)}
                disabled={activeId === BACKGROUND_LAYER_ID}
                title={t(isActiveOwnerLocked ? 'layers.ownerUnlock' : 'layers.ownerLock')}
                aria-label={t(isActiveOwnerLocked ? 'layers.ownerUnlockShort' : 'layers.ownerLockShort')}>
                <Icon name="lock_person" />
              </TooltipButton>
            )}
            {/* (#557) Solo, as a switch: lit while on, and then one press ends
                it wherever it was started from. Here rather than in a banner
                above the list because a banner would appear under a finger
                still resting on the eye that summoned it (the #411 lesson),
                and because this row is the one place the panel already shows
                state at a glance. */}
            <TooltipButton tooltipPlacement="left"
              className={clsx(styles.toolbarBtn, soloActive && styles.toolbarBtnSolo)}
              onClick={handleSoloToolbar}
              disabled={!soloActive && targets.length === 0}
              aria-pressed={soloActive}
              title={t(soloActive ? 'layers.unsolo' : selectedIds.length > 0 ? 'layers.soloSelected' : 'layers.solo')}
              aria-label={t(soloActive ? 'layers.unsolo' : selectedIds.length > 0 ? 'layers.soloSelected' : 'layers.solo')}>
              <Icon name={soloActive ? 'center_focus_strong' : 'center_focus_weak'} />
            </TooltipButton>
            <TooltipButton tooltipPlacement="left"
              className={styles.toolbarBtn}
              disabled={offline || !canMerge}
              onClick={() => canMergeSelected ? handleMergeSelected() : handleMergeDown()}
              title={t(canMergeSelected ? 'layers.mergeSelected' : 'layers.mergeDown')}
              aria-label={t(canMergeSelected ? 'layers.mergeSelected' : 'layers.mergeDown')}>
              <Icon name="move_down" />
            </TooltipButton>
            <TooltipButton tooltipPlacement="left"
              className={clsx(styles.toolbarBtn, styles.toolbarBtnDanger)}
              onClick={() => void handleDelete()}
              disabled={offline || !canDelete}
              title={t(selectedIds.length > 0 ? 'layers.deleteSelected' : 'layers.deleteLayer')}
              aria-label={t(selectedIds.length > 0 ? 'layers.deleteSelected' : 'layers.deleteLayer')}>
              <Icon name="delete" />
            </TooltipButton>
          </>
        )}
      </div>

      {importError && <div className={styles.importError}>{importError}</div>}

      <div className={styles.list}
        onPointerUp={handlePointerUp}
      >
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          onDragStart={onDragStart}
          onDragMove={onDragMove}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
        >
          <SortableContext items={flatIds} strategy={verticalListSortingStrategy}>
            {flatList.map(entry => {
              if (entry.kind === 'sentinel') {
                return <Sentinel key={entry.id} id={entry.id} />
              }
              const item = items[entry.id]
              if (!item) return null
              return (
                <LayerRow
                  key={entry.id}
                  item={item}
                  depth={entry.depth}
                  isActive={activeId === entry.id}
                  isSelected={selectedIds.includes(entry.id)}
                  isDragOverFolder={dragOverFolderId === entry.id}
                  isTravelling={draggingIds.has(entry.id)}
                  offline={offline}
                  isOwner={isOwner}
                  lockedByFolder={isLockedByAncestor(layerState, entry.id, isOwner)}
                  soloTarget={soloIds.includes(entry.id)}
                  drawerColors={rowDrawerColors[entry.id]}
                  soloHidden={soloKeep !== null && !soloKeep.has(entry.id)}
                  onSolo={handleSolo}
                  onActivate={handleActivate}
                  onChooseBackgroundColor={openBackgroundColor}
                  onToggleVisible={handleToggleVisible}
                  onToggleLock={handleToggleLock}
                  onToggleOwnerLock={handleToggleOwnerLock}
                  onRename={handleRename}
                  editing={editingId === entry.id}
                  onStartEditing={handleStartEditing}
                  onStopEditing={handleStopEditing}
                  onToggleCollapse={handleToggleCollapse}
                  onMergeDown={handleMergeDown}
                  onDuplicate={handleDuplicate}
                  onClear={handleClear}
                  onFilters={onOpenFilters}
                  onDelete={handleMenuDelete}
                  onPointerDown={handlePointerDown}
                  onPointerUp={handlePointerUp}
                  onPointerMove={handlePointerMove}
                  selectionMode={selectionMode}
                  onToggleSelected={toggleSelected}
                />
              )
            })}
          </SortableContext>

          <DragOverlay dropAnimation={null}>
            {grabbedRowIndex >= 0 && (
              <div
                aria-hidden="true"
                className={styles.dragOverlay}
                style={{ translate: `0 calc(var(--layer-row-height) * ${-grabbedRowIndex})` }}
              >
                {dragPreview.map(entry => (
                  <div className={styles.dragPreviewRow} key={entry.id}>
                    <span className={styles.typeIcon}><Icon name={entry.kind === 'folder' ? 'folder' : 'brush'} /></span>
                    <span className={styles.dragPreviewName}>{items[entry.id].name}</span>
                  </div>
                ))}
              </div>
            )}
          </DragOverlay>
        </DndContext>
      </div>
      {backgroundDraft && (
        <Modal dismissOnTouch={false} title={t('layers.backgroundColor')} size="sm" onClose={() => setBackgroundDraft(null)}>
          <div className={styles.backgroundColorBody}>
            <ColorPicker value={backgroundDraft} onChange={setBackgroundDraft} recentColors={recentColors} />
          </div>
          <div className={styles.backgroundColorActions}>
            <Button variant="secondary" onClick={() => setBackgroundDraft(null)}>{t('common.cancel')}</Button>
            <Button onClick={() => {
              const color = rgbToHex(backgroundDraft)
              rememberPaperColor(localAuthor(), color)
              if (color !== backgroundColor.toLowerCase()) onOp({ type: 'layer_background_color', color })
              setBackgroundDraft(null)
            }}>{t('common.save')}</Button>
          </div>
        </Modal>
      )}

    </div>
  )
})

// ── small UI helpers ─────────────────────────────────────────────────────────

/** Marks a folder's lower boundary in the flat list. It's a full sortable
 *  participant (gets the same live shift animation as every other row) but
 *  can't be picked up itself — only rows are draggable. */
function Sentinel({ id }: { id: string }) {
  const { setNodeRef, isOver, transform, transition } = useSortable({
    id,
    disabled: { draggable: true, droppable: false },
  })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={styles.sentinel}
      data-over={isOver}
    />
  )
}

