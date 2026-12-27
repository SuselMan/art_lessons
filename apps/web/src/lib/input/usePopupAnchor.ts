import { useLayoutEffect, useRef, useState } from 'react'

import { useDismissOnOutside } from './useDismissOnOutside'
import { placePopup } from './popupPlacement'

/** Distance kept between the popup and the viewport edges when clamping. */
const VIEWPORT_MARGIN = 8

/** Gap between the trigger and the popup hanging off it. */
const ANCHOR_GAP = 4

interface PopupAnchorOptions<T extends HTMLElement> {
  /** Keep input popups anchored while the software keyboard opens or closes. */
  followViewport?: boolean
  passive?: boolean
  dismissOnTouch?: boolean
  /** Which of the trigger's edges the popup lines up with. Only the preferred
   *  alignment — the clamp below overrides it when the popup wouldn't fit
   *  either way. */
  align?: 'left' | 'right' | 'center'
  /** (#542) Hang the popup off an element the caller already holds, instead of
   *  the ref this hook would hand back. The colour flyout is one surface with
   *  two triggers — the well pinned in the tool rail and the one in the middle
   *  of the floating panel — and which of them it opened from is decided at the
   *  moment of opening, not at the moment the popup is written. Without this,
   *  "one flyout, two anchors" needs two mounted copies of the flyout. */
  triggerRef?: React.RefObject<T | null>
  /** (#542) Where the popup sits relative to the trigger. `below` is what a
   *  dropdown does and stays the default. `right` is for a trigger in a
   *  vertical rail against the edge of the screen: dropping below it there
   *  covers the rest of the rail, so the colour flyout would hide the tool it
   *  is setting the colour for. Flips to the trigger's other side when the
   *  preferred one has no room, exactly as `below` flips above. */
  placement?: 'below' | 'above' | 'right' | 'left' | 'auto'
  /** Give the popup at least the trigger's own width. What a `<select>`-style
   *  dropdown wants (the list reads as an extension of the closed field) and
   *  what an icon-button's menu does not. */
  matchTriggerWidth?: boolean
  /** Anything that changes the popup's own measured size while it stays open
   *  (e.g. the number of items) — position is measured once per open, so a
   *  content change has to ask for a re-measure explicitly. */
  remeasureKey?: unknown
  /** Keep the popup open when a separate scroll container moves. */
  dismissOnUnrelatedScroll?: boolean
}

interface PopupAnchor<T extends HTMLElement, P extends HTMLElement> {
  triggerRef: React.RefObject<T | null>
  popupRef: React.RefObject<P | null>
  /** Spread onto the portaled popup element. Before the first measurement it
   *  parks the popup at the origin and hides it, so the frame it's measured in
   *  isn't visible as a jump. */
  style: React.CSSProperties
}

/** Anchors a portaled popup (dropdown menu, select list) to its trigger in
 *  viewport coordinates, clamped to stay on screen, and closes it on an
 *  outside pointerdown, Escape, scroll or resize.
 *
 *  (#335) Extracted from `Menu`, which grew this after `LayerPanel` had
 *  already grown its own copy (#328) — the tool-type pickers would have been
 *  the third. `Menu` keeps its own action-list semantics; this hook is only
 *  the geometry and the open/close plumbing under it.
 *
 *  Everything the popup is positioned against — the trigger's box and the
 *  viewport — is read once per open rather than tracked, so an open popup is
 *  pinned where it was placed; a scroll or resize underneath it closes it
 *  instead, which is what a dropdown does everywhere else. */
export function usePopupAnchor<T extends HTMLElement, P extends HTMLElement>(
  open: boolean,
  onDismiss: () => void,
  {
    followViewport = false, passive = false, dismissOnTouch = true, align = 'right', matchTriggerWidth = false, remeasureKey,
    triggerRef: externalTriggerRef, placement = 'below', dismissOnUnrelatedScroll = true,
  }: PopupAnchorOptions<T> = {},
): PopupAnchor<T, P> {
  const ownTriggerRef = useRef<T>(null)
  const triggerRef = externalTriggerRef ?? ownTriggerRef
  const popupRef = useRef<P>(null)
  const [pos, setPos] = useState<{ top: number; left: number; minWidth: number; maxHeight: number } | null>(null)
  // Read through a ref so a call site can pass an inline arrow without
  // re-registering the scroll/resize listeners on every render (same reason
  // useDismissOnOutside does it).
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss

  useDismissOnOutside(open, [triggerRef, popupRef], onDismiss, { passive, dismissOnTouch })

  useLayoutEffect(() => {
    if (!open) { setPos(null); return }
    const popupEl = popupRef.current
    const triggerEl = triggerRef.current
    if (!popupEl || !triggerEl) return

    const visual = followViewport ? window.visualViewport : null
    const measure = () => {
      const rect = triggerEl.getBoundingClientRect()
      const box = popupEl.getBoundingClientRect()
      const x = visual?.offsetLeft ?? 0
      const y = visual?.offsetTop ?? 0
      const viewport = { width: visual?.width ?? window.innerWidth, height: visual?.height ?? window.innerHeight }
      // Clamp in visual viewport coordinates, then convert back to fixed CSS positions.
      const { top, left } = placePopup(
        { left: rect.left - x, right: rect.right - x, top: rect.top - y, bottom: rect.bottom - y,
          width: rect.width, height: rect.height },
        { width: box.width, height: followViewport ? Math.max(box.height, popupEl.scrollHeight) : box.height },
        viewport, { placement, align, margin: VIEWPORT_MARGIN, gap: ANCHOR_GAP },
      )
      setPos({ top: top + y, left: left + x, minWidth: matchTriggerWidth ? rect.width : 0,
        maxHeight: Math.max(0, viewport.height - 2 * VIEWPORT_MARGIN) })
    }
    measure()
    if (!followViewport) return
    let frame = 0
    const schedule = (event: Event) => {
      if (event.target instanceof Node && popupEl.contains(event.target)) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, true)
    visual?.addEventListener('resize', schedule)
    visual?.addEventListener('scroll', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule, true)
      visual?.removeEventListener('resize', schedule)
      visual?.removeEventListener('scroll', schedule)
    }
  }, [open, align, matchTriggerWidth, remeasureKey, triggerRef, placement, followViewport])

  useLayoutEffect(() => {
    if (!open || followViewport) return
    // Capture phase: the scroll that matters is usually an inner container's
    // (the layer list, the settings panel), and those don't bubble to window.
    // The popup's *own* scroll is the exception — it doesn't move the popup
    // relative to anything, and closing on it made a scrollable list
    // impossible to scroll at all (#335 follow-up: neither wheel nor dragging
    // its scrollbar survived a single event).
    const onScroll = (e: Event) => {
      const target = e.target
      if (target instanceof Node) {
        if (popupRef.current?.contains(target)) return
        if (!dismissOnUnrelatedScroll && !target.contains(triggerRef.current)) return
      }
      onDismissRef.current()
    }
    const close = () => onDismissRef.current()
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
    }
  }, [open, dismissOnUnrelatedScroll, triggerRef, followViewport])

  return {
    triggerRef,
    popupRef,
    style: pos
      ? { top: pos.top, left: pos.left, minWidth: pos.minWidth || undefined, maxHeight: pos.maxHeight }
      : { top: 0, left: 0, visibility: 'hidden' },
  }
}
