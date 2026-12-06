import { clamp } from 'lodash-es'

import type { Viewport } from '../../../stores/slices/viewportSlice'
import { clientToCanvas, type CanvasSize } from './pointerTransform'

// #143: world<->screen conversion for infinite-canvas rooms' overlay
// components (PeerCursors/GridOverlay/RulerOverlay/TransformGizmo), which
// for bounded rooms lean entirely on canvasWrap's
// own CSS transform (see useViewport's `canvasTransform`) to pan/zoom/
// rotate along with the canvas — a transform infinite rooms don't have
// (the canvas element never moves; the engine redraws its contents under a
// camera instead, see engine.setInfiniteCamera). These are the two
// directions of that camera mapping, expressed purely in terms of Room's
// own `vp` state — the same {cx, cy, zoom, angle} the bounded/CSS-pan path
// already uses (see useViewport's docstring for why (cx, cy) means "screen
// position of whatever's under it" in both modes) — and screen coordinates
// relative to the *viewport container's own top-left* (i.e.
// `clientX - rect.left`, not window-absolute, and never the actual canvas
// backing-buffer size the way bounded's `clientToCanvas` uses one).
//
// Derivation/verification: Room's viewport->engine sync effect already
// hand-solved "the world point at screen CENTER" from vp to feed
// setInfiniteCamera — screenToWorld below is that same formula generalized
// to an arbitrary screen point, not just the center (confirmed to agree
// with the old hand-solved version at screen point (hw, hh); that call
// site now just calls this instead of re-deriving it inline). worldToScreen
// is its algebraic inverse, and was independently cross-checked against the
// engine's own world->screen convention (see PencilEngine's
// _finishInfiniteComposite and the engine's frameEdgeX/Y doc comments): forward
// mapping is screen = (vp.cx, vp.cy) + R(vp.angle) * vp.zoom * world, which
// is exactly what worldToScreen computes.

// Ceiling on the DPR this file will size the infinite canvas's backing
// store to — see deviceNativeZoom's own comment for why an *uncapped* DPR
// is a real perf problem, not just a quality knob. Found empirically
// on-device (Ilya's own tablet, DPR ~2.75): 1.5 and 1.25 both still felt
// laggy drawing on an infinite canvas; 1 (no DPR upscale at all — the
// pre-#154 backing-store size) was the first value that felt normal again.
// Effectively reverts #154's sharpness fix on any DPR>1 device — a
// deliberate trade Ilya chose after confirming smaller caps didn't recover
// enough headroom; a real fix that keeps both #154's sharpness *and*
// tablet performance would need to cut the per-pointermove/composite cost
// itself (e.g. dirty-rect tip/preview updates) rather than the resolution.
const MAX_BACKING_STORE_DPR = 1

/** The CSS zoom at which one world unit covers exactly one physical device
 *  pixel — 1 on a classic 96-dpi display, 1/2 on a 2x-scaled tablet, etc.,
 *  clamped to `MAX_BACKING_STORE_DPR` (see its own comment).
 *
 *  Infinite-canvas world units are document pixels (a stroke's world-space
 *  width is device-independent and shared by every peer), and tiles store
 *  content at one texel per world unit — so this zoom, not CSS 1.0, is
 *  where the drawing appears at its native 1:1 resolution. It's what an
 *  infinite room's zoom UI presents as "100%" (see Room's zoom label), what
 *  fit/reset resets to (see useViewport), and the factor between `vp.zoom`
 *  (CSS px per world unit, what all overlay/CSS math wants) and the zoom
 *  the engine renders at (physical canvas px per world unit — Room's
 *  viewport→engine sync divides by this, matching the DPR-sized canvas
 *  backing store its ResizeObserver sets up). Without this distinction,
 *  "100%" on a 2.8x-DPR tablet showed every tile texel blown up across
 *  ~2.8 physical pixels — the whole drawing (most visibly the paper grain
 *  baked into strokes) read ~2.8x coarser than its native resolution.
 *
 *  #154 sized the backing store to the *uncapped* DPR, which fixed that
 *  blur but scales the canvas's pixel count — and therefore the per-
 *  pointermove tip/preview-buffer clear+paint and every _display() full-
 *  canvas composite pass's GPU cost — with DPR². Invisible on a desktop
 *  GPU's huge fill-rate margin; on a real tablet (found on-device: DPR
 *  2.75, an otherwise-modest 1400x900 viewport ballooning to a 9.5-
 *  megapixel backing store, bigger than even an A2 bounded room's fixed
 *  2480x3508) it made drawing on an infinite canvas feel unusably laggy.
 *  Capping here (see MAX_BACKING_STORE_DPR) trades away that sharpness gain
 *  on any DPR>1 device for keeping per-frame cost bounded — confirmed on
 *  the same tablet that only a full revert to DPR-independent sizing
 *  actually fixed the lag (see the constant's own comment).
 *
 *  Read live (not cached) — devicePixelRatio changes with browser zoom and
 *  monitor moves. */
export function deviceNativeZoom(): number {
  return 1 / Math.min(window.devicePixelRatio || 1, MAX_BACKING_STORE_DPR)
}

/** Canvas backing-store megapixels a bounded room may use.
 *
 *  The number comes from what the render path holds per canvas pixel: the
 *  canvas and _compositeFBO at 4 bytes each, plus the three padded squares
 *  (_assemblyFBO and the two split-cache halves) whose side is the canvas's
 *  diagonal — about six canvas-areas between them. Eight buffers' worth, 32
 *  bytes a pixel, so 4 MP is roughly 128 MiB: comfortably under the ~256 MiB
 *  that was killing iPad tabs, and chosen so a tablet viewport (roughly
 *  1080x810 CSS)
 *  gets its full 2x DPR, which is the whole point of this. A large desktop
 *  window on a retina display lands under 2x instead, which costs nothing
 *  anyone can see at that physical density. */
const MAX_BACKING_STORE_MEGAPIXELS = 4

/** The backing-store scale a bounded room renders at, as a `deviceNativeZoom`
 *  style divisor (CSS px per physical px).
 *
 *  MAX_BACKING_STORE_DPR exists for infinite rooms, where #154 found that
 *  sizing the store to an uncapped DPR made drawing unusably laggy on a
 *  2.75x tablet. That trade never applied to a bounded room, because its
 *  canvas *was* its sheet: the page rendered at its own full resolution and
 *  the browser's compositor took it down to the display at real device
 *  pixels. Viewport rendering (#470) put bounded rooms on the same canvas as
 *  infinite ones and so, silently, under the same cap — which on a 2x iPad
 *  meant rendering the whole editor at half the screen's resolution. That is
 *  what "мутно" was, and no amount of filter tuning was ever going to fix it.
 *
 *  The performance argument does not carry over either: a tablet viewport at
 *  2x is ~3.5 MP a frame, where the same room used to redraw its whole
 *  4096x4096 sheet — 16.8 MP — every frame. Full density here is several
 *  times cheaper than what it replaced.
 *
 *  What does need a limit is a very large window, which is why this is a
 *  pixel budget rather than a DPR number: the cost that matters is total
 *  backing-store pixels, not the ratio that produced them. */
export function boundedBackingStoreZoom(viewW: number, viewH: number): number {
  const dpr = window.devicePixelRatio || 1
  const cssPixels = Math.max(1, viewW * viewH)
  const affordable = Math.sqrt((MAX_BACKING_STORE_MEGAPIXELS * 1e6) / cssPixels)
  // Never below 1: a store smaller than the CSS box would be worse than the
  // cap this replaces, and no device benefits from it.
  return 1 / Math.max(1, Math.min(dpr, affordable))
}

/** The backing-store scale for either kind of room — see the two functions
 *  above for why they differ. */
export function backingStoreZoom(infinite: boolean, viewW: number, viewH: number): number {
  return infinite ? deviceNativeZoom() : boundedBackingStoreZoom(viewW, viewH)
}

/** Upper zoom limit, shared by every gesture and control that can change
 *  zoom (wheel, pinch, the header's drag-to-adjust readout). Same for both
 *  room modes — magnifying costs nothing extra, it's zooming *out* that
 *  multiplies work (see minZoom). */
export const ZOOM_MAX = 20

/** (#440) Multiplier per press of the keyboard zoom keys. The wheel and the
 *  pinch are continuous and read their step off the gesture itself; a keypress
 *  has no magnitude, so it needs one chosen. 1.25 is what browsers themselves
 *  step their own zoom ladder by (100 → 125 → 150), which is what these keys
 *  used to do before we took them over — the same press should not suddenly
 *  move a noticeably different amount. */
export const ZOOM_KEY_STEP = 1.25

// (#363) How far an infinite room may zoom out, as a fraction of its own
// "100%" (deviceNativeZoom, see above) — i.e. what the header readout shows,
// not a raw `vp.zoom`. Deliberately 10x tighter than a bounded room's limit,
// because the two modes pay completely different costs for the same number:
// a bounded room composites one fixed page no matter how small it's drawn,
// while an infinite room composites one draw call per visible 1024x1024 tile,
// so its per-frame cost grows with 1/zoom². At the old 0.04 a 1920x1080
// viewport spans ~3100 tiles; at 0.1 it spans ~576. Neither is cheap — this
// is a ceiling on the damage, not a fix (that's the LOD work #363 defers) —
// but it's the difference between "slow" and "allocates gigabytes".
const INFINITE_MIN_ZOOM_FRACTION = 0.1

// A bounded room's own floor, unchanged since before #363: its cost doesn't
// scale with zoom-out, so the only thing this guards is the viewport turning
// into an unusable speck.
const BOUNDED_MIN_ZOOM = 0.04

/** Lower zoom limit for `vp.zoom` in this room's mode — the counterpart to
 *  ZOOM_MAX, and the one every zoom control must clamp to so they can't
 *  disagree about how far out is too far.
 *
 *  Returned in `vp.zoom`'s own units (CSS px per world unit), which is why
 *  the infinite branch scales by deviceNativeZoom() rather than returning a
 *  bare fraction: an infinite room's "100%" is deviceNativeZoom(), not 1
 *  (see its doc comment), so a fixed `vp.zoom` floor would mean a different
 *  on-screen percentage — and a different tile count, which is the thing
 *  actually being limited — on a device whose DPR is below 1. */
export function minZoom(infinite: boolean): number {
  return infinite ? INFINITE_MIN_ZOOM_FRACTION * deviceNativeZoom() : BOUNDED_MIN_ZOOM
}

/** (#458) The rotation lock, as the pure rule the two viewport write paths in
 *  useViewport both run every update through: while `locked`, no update may
 *  change the angle, whoever asked and by whatever route.
 *
 *  Everything else in the update survives — a locked canvas still pans and
 *  zooms; only the one field is pinned. Gestures whose pan is *derived* from
 *  their rotation (the two-finger twist, the shift-drag) have to drop the
 *  rotation at the source instead of relying on this, or they'd keep the
 *  sideways carry of a turn that never happened; see their call sites. This is
 *  the backstop that makes "locked" true for every other route, including ones
 *  written later. */
export function holdAngle(prev: Viewport, next: Viewport, locked: boolean): Viewport {
  if (!locked || next.angle === prev.angle) return next
  return { ...next, angle: prev.angle }
}

/** Breathing room left around the canvas by "fit" — the page never touches the
 *  viewport edges. */
const FIT_MARGIN = 0.88

/** The zoom at which a `canvas`-sized page fits inside a `viewW` x `viewH`
 *  viewport when the view is turned by `angle`.
 *
 *  Fits the *rotated* page's axis-aligned bounding box, not the page itself.
 *  At angle 0 that is the same `min(viewW/w, viewH/h)` this always computed;
 *  it starts to matter once fit can be asked for at a non-zero angle, which
 *  the rotation lock (#458) is what introduced — a 30° page needs ~1.37x the
 *  width and height of an upright one, so fitting the upright numbers pushes
 *  its corners off-screen and calls it a fit. */
export function fitZoom(
  viewW: number, viewH: number, canvas: CanvasSize, angle: number,
): number {
  const cos = Math.abs(Math.cos(angle))
  const sin = Math.abs(Math.sin(angle))
  const w = canvas.width * cos + canvas.height * sin
  const h = canvas.width * sin + canvas.height * cos
  return Math.min(viewW / w, viewH / h) * FIT_MARGIN
}

export function worldToScreen(worldX: number, worldY: number, vp: Viewport): { x: number; y: number } {
  if ((vp.mirror ?? 0) & 1) worldX = -worldX
  if ((vp.mirror ?? 0) & 2) worldY = -worldY
  const cos = Math.cos(vp.angle)
  const sin = Math.sin(vp.angle)
  return {
    x: vp.cx + (worldX * cos - worldY * sin) * vp.zoom,
    y: vp.cy + (worldX * sin + worldY * cos) * vp.zoom,
  }
}

export function screenToWorld(screenX: number, screenY: number, vp: Viewport): { x: number; y: number } {
  const dx = screenX - vp.cx
  const dy = screenY - vp.cy
  const cos = Math.cos(vp.angle)
  const sin = Math.sin(vp.angle)
  return {
    x: (dx * cos + dy * sin) / vp.zoom * ((vp.mirror ?? 0) & 1 ? -1 : 1),
    y: (-dx * sin + dy * cos) / vp.zoom * ((vp.mirror ?? 0) & 2 ? -1 : 1),
  }
}

/** The world point sitting at the centre of the viewport — what the engine's
 *  camera is aimed at, and (#521) where a paste carried in from another room
 *  is centred.
 *
 *  (#470) Two conventions meet here, and the offset between them is exactly
 *  half a sheet. `vp.cx/cy` is where the *canvas centre* sits on screen — that
 *  is what the CSS transform this replaced meant by it (`... scale(zoom)
 *  translate(-w/2,-h/2)`), and every gesture in useViewport still produces it.
 *  `screenToWorld` inverts that about (cx,cy), so what it returns for a
 *  bounded room is the offset from the sheet's centre, not a world point. The
 *  rotation drops out: the half translate happens before scale and rotate, so
 *  this correction is a plain addition at any angle.
 *
 *  `pageW`/`pageH` are the sheet in world units, `undefined` for a room with
 *  no sheet at all. Note that an infinite room is *not* that case today — it
 *  gets a placeholder finite size (see Room's
 *  PLACEHOLDER_INFINITE_CANVAS_SIZE), so both kinds of room take the same
 *  branch, which is precisely why this must be computed in one place rather
 *  than re-derived per call site.
 *
 *  `viewW`/`viewH` are the viewport container's own CSS size. */
export function viewCentreWorld(
  viewW: number, viewH: number, vp: Viewport,
  pageW: number | undefined, pageH: number | undefined,
): { x: number; y: number } {
  const { x, y } = screenToWorld(viewW / 2, viewH / 2, vp)
  return {
    x: pageW === undefined ? x : x + pageW / 2,
    y: pageH === undefined ? y : y + pageH / 2,
  }
}

/** CSS transform string for a wrapper that carries *only* the overlay layer
 *  in an infinite room — never the `<canvas>` itself, which the engine
 *  already draws camera-relative content directly into (setInfiniteCamera);
 *  wrapping that too would visually double-move it. The infinite-mode
 *  counterpart of useViewport's own `transformFor`/`canvasTransform` for
 *  bounded rooms, minus the trailing `translate(-width/2,-height/2)`: world
 *  (0,0) already plays the role bounded's canvas-center does, so there's no
 *  separate size-based recentering to fold in here. Whatever element this
 *  is applied to must set `transform-origin: 0 0` (see `.worldOverlayWrap`
 *  in Room.module.css), matching `.canvasWrap`'s own transform-origin for
 *  the same reason. */
export function cameraTransformCss(vp: Viewport): string {
  return `translate(${vp.cx}px,${vp.cy}px) rotate(${vp.angle}rad) scale(${vp.zoom})${vp.mirror ? ` scale(${vp.mirror & 1 ? -1 : 1},${vp.mirror & 2 ? -1 : 1})` : ''}`
}

/** The world-space rect currently visible in the viewport — used by the
 *  infinite-room grid variant (see GridOverlay.tsx) to know how far to draw
 *  lines. Deliberately mirrors the engine's own `Camera.visibleWorldRect` (a
 *  generous axis-aligned bounding box of the rotated viewport rect, padded
 *  to the half-diagonal rather than tightened to the exact rotated quad) —
 *  the grid only needs to *at least* cover what's actually visible, and
 *  matching the engine's own padding keeps this from needing its own,
 *  possibly-inconsistent, notion of "visible". */
export function visibleWorldRect(
  vp: Viewport, viewportWidth: number, viewportHeight: number,
): { minX: number; minY: number; maxX: number; maxY: number } {
  const { x: wx, y: wy } = screenToWorld(viewportWidth / 2, viewportHeight / 2, vp)
  const halfW = viewportWidth / 2 / vp.zoom
  const halfH = viewportHeight / 2 / vp.zoom
  const halfDiag = Math.hypot(halfW, halfH)
  return { minX: wx - halfDiag, minY: wy - halfDiag, maxX: wx + halfDiag, maxY: wy + halfDiag }
}

/** Single branch point for "where did this client-space pointer event land,
 *  in whatever space this room's overlays/tools are defined in" — bounded
 *  rooms answer in canvas-pixel space (`clientToCanvas`, unchanged),
 *  infinite rooms answer in genuine world space (`screenToWorld` above).
 *  Room's ruler/transform drag handlers and the #37 cursor
 *  broadcast used to call `clientToCanvas` unconditionally, even for
 *  infinite rooms — since `config.width/height` there is only the
 *  PLACEHOLDER_INFINITE_CANVAS_SIZE placeholder (see Room/index.tsx), not
 *  the real camera position, that produced numbers that don't correspond
 *  to any real position. Harmless while those overlays/the ruler's engine
 *  guide were unconditionally not shown/used for infinite rooms, but wrong
 *  the moment they are (#143) — `getContentBounds`'s bounds (real world
 *  space) and this point (the old placeholder space) would otherwise be
 *  mixed in the same drag computation. */
export function clientToRoomPoint(
  clientX: number, clientY: number, rect: DOMRect, vp: Viewport,
  config: { infinite: boolean } & CanvasSize,
): { x: number; y: number } {
  if (config.infinite) return screenToWorld(clientX - rect.left, clientY - rect.top, vp)
  return clientToCanvas(
    clientX, clientY,
    { cx: rect.left + vp.cx, cy: rect.top + vp.cy, zoom: vp.zoom, angle: vp.angle },
    config,
  )
}

/** Turning the view around a fixed screen point (#319, ADR 007 §4).
 *
 *  Changing `angle` alone pivots around `(cx, cy)` — the canvas centre's own
 *  screen position in bounded rooms, the camera origin in infinite ones —
 *  which at working zoom is usually somewhere off-screen, so the drawing
 *  swings out of view instead of turning under the cursor. Carrying `(cx, cy)`
 *  the same way around `anchor` cancels that exactly: whatever the anchor was
 *  over stays there, and everything else turns around it — the single-pointer
 *  equivalent of what a two-finger twist does about the midpoint between the
 *  fingers.
 *
 *  `anchor` is in viewport-container coordinates (`clientX - rect.left`), the
 *  same space `cx`/`cy` live in. */
export function rotateViewportAround(
  vp: Viewport, anchorX: number, anchorY: number, dAngle: number,
): Viewport {
  const cos = Math.cos(dAngle)
  const sin = Math.sin(dAngle)
  const rx = vp.cx - anchorX
  const ry = vp.cy - anchorY
  return {
    ...vp,
    angle: vp.angle + dAngle,
    cx: anchorX + rx * cos - ry * sin,
    cy: anchorY + rx * sin + ry * cos,
  }
}

/** One frame of a two-finger pan/zoom/rotate, as one transform about the
 *  fingers (#442). `scale` and `dAngle` are what the finger pair did between
 *  `prevMid` and `currMid` (see useViewport's touch branch, which measures
 *  them); all four are in viewport-container coordinates, the space `cx`/`cy`
 *  live in.
 *
 *  The whole gesture has to pivot on the midpoint between the fingers, and
 *  every component needs saying so separately, because `Viewport` is not
 *  expressed about that point: `zoom` and `angle` both act about `(cx, cy)` —
 *  the canvas centre's screen position in bounded rooms, the camera origin in
 *  infinite ones. The zoom part was always anchored here; the rotation part
 *  used to be a bare `angle + dAngle`, which pivots about that centre instead.
 *  Harmless while the whole drawing is in view — the centre is then a few
 *  hundred px from the fingers — but at working zoom it sits far off-screen,
 *  and the same twist threw the drawing sideways by (distance to centre) x the
 *  angle rather than turning it between the fingers. Which is exactly what
 *  `rotateViewportAround` already existed to prevent on the shift-drag path.
 *
 *  Order matters and is the order the fingers act in: scale about where the
 *  midpoint *was*, translate the midpoint to where it now *is*, then turn about
 *  it there. */
export function pinchViewport(
  vp: Viewport,
  prevMid: { x: number; y: number },
  currMid: { x: number; y: number },
  scale: number,
  dAngle: number,
  zoomFloor: number,
): Viewport {
  const zoom = clamp(vp.zoom * scale, zoomFloor, ZOOM_MAX)
  // The zoom the viewport actually took, not the one the fingers asked for: at
  // either limit `scale` keeps growing while `zoom` stops, and the requested
  // factor would then keep sliding the view sideways under fingers that are
  // visibly no longer changing the size of anything.
  const applied = zoom / vp.zoom
  return rotateViewportAround(
    {
      ...vp,
      zoom,
      cx: prevMid.x + (vp.cx - prevMid.x) * applied + (currMid.x - prevMid.x),
      cy: prevMid.y + (vp.cy - prevMid.y) * applied + (currMid.y - prevMid.y),
    },
    currMid.x, currMid.y, dAngle,
  )
}

/** (#470) How much of the sheet must stay on screen, in CSS px. Small enough
 *  that you can still work right up against an edge with the rest of the page
 *  off-view, big enough that there is always something to grab and drag back. */
export const PAGE_KEEP_ON_SCREEN_PX = 96

/** Holds the sheet within reach of the viewport.
 *
 *  New with viewport rendering, and needed because of it: while the canvas
 *  element *was* the sheet, panning moved a DOM element that the browser kept
 *  laying out, and the sheet could be pushed away but never truly lost. The
 *  camera has no such backstop — nothing stops `cx` growing until the page is
 *  a hundred screens away with no way back but Fit.
 *
 *  `vp.cx/cy` is the screen position of the sheet's *centre* (see
 *  useViewport's transformFor), so the sheet spans cx ± halfW. The half
 *  extents are the rotated bounding box's, the same shape fitZoom measures, so
 *  a turned page is held by what it actually covers rather than by its
 *  unrotated width. */
export function clampToPage(
  vp: Viewport, viewW: number, viewH: number, page: CanvasSize,
): Viewport {
  const cos = Math.abs(Math.cos(vp.angle))
  const sin = Math.abs(Math.sin(vp.angle))
  const halfW = (page.width * cos + page.height * sin) / 2 * vp.zoom
  const halfH = (page.width * sin + page.height * cos) / 2 * vp.zoom
  // Never ask for more than the page has: a sheet smaller than the margin
  // would otherwise be clamped to a range with its ends crossed over.
  const keepX = Math.min(PAGE_KEEP_ON_SCREEN_PX, halfW)
  const keepY = Math.min(PAGE_KEEP_ON_SCREEN_PX, halfH)
  return {
    ...vp,
    cx: clamp(vp.cx, keepX - halfW, viewW - keepX + halfW),
    cy: clamp(vp.cy, keepY - halfH, viewH - keepY + halfH),
  }
}
