import { perspectiveGuides } from '../../../engine/src/input/rulerSnap'
import { useRoomStore } from '../../../stores/roomStore'
import type { RulerPoint } from '../../../stores/slices/layerSlice'
import styles from '../Room.module.css'

// (#650) The point type lives with the store field that holds the ruler (layerSlice's
// rulerLine); re-exported here for the overlay's own callers.
export type { RulerPoint } from '../../../stores/slices/layerSlice'

interface RulerOverlayProps {
  a: RulerPoint
  b: RulerPoint
  /** Drives the distance label's counter-scale/rotate so it stays upright
   *  and a constant screen size regardless of the viewer's zoom/rotation —
   *  same trick as the old MeasureOverlay's label used (#195: Measure was
   *  deleted, its distance-bubble display absorbed into Ruler here, since
   *  the two tools were redundant with each other — see #170). */
  zoom: number
  angle: number
  /** (#448) Whether the distance bubble is on screen. True only while a ruler
   *  gesture is actually running — laying a new line, sliding the whole one,
   *  or swinging an end. A measurement is read *while measuring*: left up
   *  permanently it is a number floating over the drawing for as long as the
   *  ruler is there, which since #445 can be under every other tool. */
  showDistance: boolean
}

const ENDPOINT_RADIUS = 7

/** Ruler tool (#89): a persistent straight-edge guide — a pencil stroke drawn
 *  near it snaps to its line while snapping is on (see engine.setRuler /
 *  engine/src/input/rulerSnap.ts for the actual snapping math, applied in the
 *  pointer pipeline before dabs are generated, not here).
 *
 *  (#405) Purely presentational, and now *entirely* so: it used to own the
 *  drag surface for repositioning (fat invisible hit shapes reporting which
 *  handle was grabbed), which made the ruler draggable under any tool and left
 *  no way to lay a second line over an existing one. Both gestures moved to a
 *  single catcher in Room, present only while the ruler is the selected tool,
 *  which asks `rulerGestureAt` per press what it means. So this draws the
 *  line, its endpoints and the distance label, and nothing here takes a
 *  pointer event — including when a locked ruler (#445) is on screen under
 *  another tool, where a draggable one would be exactly what #405 removed.
 *
 *  Same placement convention as PeerCursors/GridOverlay, for both
 *  bounded rooms (a sibling of `<canvas>` inside `canvasWrap`, which
 *  carries the viewport's own CSS transform) and infinite rooms (#143 — a
 *  sibling inside Room's `.worldOverlayWrap`, carrying the equivalent
 *  camera transform instead — see PeerCursors' own docstring for the full
 *  reasoning) — either way, drawing at raw (a, b) coordinates inside that
 *  transformed ancestor automatically tracks pan/zoom/rotation with no
 *  inverse-transform math here. */
export function RulerOverlay({ a, b, zoom, angle, showDistance }: RulerOverlayProps) {
  const perspective = useRoomStore(s => s.toolSettings.ruler.perspective)
  const distance = Math.hypot(b.x - a.x, b.y - a.y)
  const midX = (a.x + b.x) / 2
  const midY = (a.y + b.y) / 2
  const counterScale = 1 / (zoom || 1)

  return (
    <div className={styles.rulerLayer}>
      <svg className={styles.rulerSvg}>
        {!!perspective && <g opacity=".35">{perspectiveGuides({ a, b }).map((line, i) =>
          <line vectorEffect="non-scaling-stroke" style={{ strokeWidth: 1 }} key={i} x1={line.a.x} y1={line.a.y} x2={line.b.x} y2={line.b.y} className={styles.rulerLine} />)}</g>}
        <line vectorEffect="non-scaling-stroke" x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={styles.rulerLine} />
        <circle cx={a.x} cy={a.y} vectorEffect="non-scaling-stroke" r={ENDPOINT_RADIUS * counterScale} className={styles.rulerEndpoint} />
        <circle cx={b.x} cy={b.y} vectorEffect="non-scaling-stroke" r={ENDPOINT_RADIUS * counterScale} className={styles.rulerEndpoint} />
      </svg>
      {showDistance && (
        <div
          className={styles.rulerDistanceLabel}
          style={{ transform: `translate(${midX}px, ${midY}px) scale(${counterScale}) rotate(${-angle}rad) translate(-50%, -150%)` }}
        >
          {Math.round(distance)} px
        </div>
      )}
    </div>
  )
}
