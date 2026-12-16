import { useEffectEvent, useLayoutEffect, type RefObject } from 'react'

import type { PencilEngineAPI } from '../../engine'
import { backingStoreZoom, viewCentreWorld } from './viewport/cameraMath'
import type { Viewport } from './viewport/useViewport'

export interface CanvasViewportInput {
  engineRef: RefObject<PencilEngineAPI | null>
  /** Advances after deferred engine creation, including board changes. */
  engineEpoch: number
  /** The gesture layer's live viewport — see useViewport. */
  vp: Viewport
  /** The element the gestures and overlays are measured against. */
  vpEl: HTMLDivElement | null
  /** The sheet's size in world units; `undefined` for an infinite room. */
  pageW: number | undefined
  pageH: number | undefined
}

export function useCanvasViewport(
  { engineRef, engineEpoch, vp, vpEl, pageW, pageH }: CanvasViewportInput,
): void {
  // Overlays use a viewport-relative origin, whereas the engine camera
  // needs the world point at the centre of its current drawing surface.
  const syncCamera = useEffectEvent((width: number, height: number) => {
    const { x, y } = viewCentreWorld(width, height, vp, pageW, pageH)
    const nz = backingStoreZoom(width, height)
    engineRef.current?.setInfiniteCamera(x, y, vp.zoom / nz, vp.angle, vp.zoom, vp.mirror)
  })

  useLayoutEffect(() => {
    if (!vpEl) return
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = vpEl
      const engine = engineRef.current
      if (!engine || !width || !height) return
      const nz = backingStoreZoom(width, height)
      engine.resizeCanvas(Math.round(width / nz), Math.round(height / nz))
      syncCamera(width, height)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(vpEl)
    resize()
    return () => observer.disconnect()
  }, [vpEl, engineEpoch, engineRef])

  useLayoutEffect(() => {
    if (vpEl?.clientWidth && vpEl.clientHeight) syncCamera(vpEl.clientWidth, vpEl.clientHeight)
  }, [vpEl, vp, pageW, pageH])
}
