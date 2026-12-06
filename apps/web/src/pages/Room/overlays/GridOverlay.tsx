import { useId } from 'react'
import { visibleWorldRect } from '../viewport/cameraMath'
import type { Viewport } from '../viewport/useViewport'
import styles from '../Room.module.css'

interface GridSettings {
  cellWidth: number
  cellHeight: number
  color: string
}

interface GridRect {
  x: number
  y: number
  width: number
  height: number
}

/** Repeat a world-aligned grid without creating a DOM node for each line. */
function GridPattern({ cellWidth, cellHeight, color, x, y, width, height }: GridSettings & GridRect) {
  const patternId = useId()
  return (
    <>
      <defs>
        <pattern id={patternId} patternUnits="userSpaceOnUse" width={cellWidth} height={cellHeight}>
          <path
            d={`M ${cellWidth} 0.5 H 0.5 V ${cellHeight}`}
            stroke={color}
            fill="none"
          />
        </pattern>
      </defs>
      <rect x={x} y={y} width={width} height={height} fill={`url(#${patternId})`} opacity={0.45} />
    </>
  )
}

/** Auto uses the original eight square cells across the canvas width. */
export function GridOverlay({ width, height, cellWidth, cellHeight, color }: GridSettings & { width: number; height: number }) {
  const autoSize = width / 8
  return (
    <svg className={styles.gridOverlay} width={width} height={height} aria-hidden="true">
      <GridPattern x={0} y={0} width={width} height={height} cellWidth={cellWidth || autoSize} cellHeight={cellHeight || autoSize} color={color} />
    </svg>
  )
}

/** Auto picks a power of two near 96 screen pixels. Explicit sizes stay
 *  fixed in world coordinates as the canvas pans, zooms and rotates. */
export function InfiniteGridOverlay({ vp, viewportWidth, viewportHeight, cellWidth, cellHeight, color }: GridSettings & {
  vp: Viewport
  viewportWidth: number
  viewportHeight: number
}) {
  const { minX, minY, maxX, maxY } = visibleWorldRect(vp, viewportWidth, viewportHeight)
  const autoSize = 2 ** Math.round(Math.log2(96 / vp.zoom))

  return (
    <svg className={styles.gridOverlayInfinite} aria-hidden="true">
      <GridPattern
        x={minX} y={minY} width={maxX - minX} height={maxY - minY}
        cellWidth={cellWidth || autoSize} cellHeight={cellHeight || autoSize} color={color}
      />
    </svg>
  )
}
