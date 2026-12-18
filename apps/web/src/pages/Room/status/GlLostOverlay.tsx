import { useEffect, useState, type RefObject } from 'react'

import * as Sentry from '@sentry/react'
import type { PencilEngineAPI } from '../../../engine'
import { RoomFailureOverlay } from './RoomFailureOverlay'

/** How long a lost WebGL context may take to come back on its own before the
 *  room says so. Chrome usually restores within a second when it can. */
const GL_LOST_GRACE_MS = 3000

/** (#536, ADR 011 §17.50) Whether the canvas's WebGL context is lost and has
 *  stayed lost. Found on a Surface (Intel Iris Xe, D3D11) during a
 *  four-device test: the GPU was reset under load, the context never came
 *  back, and the room went on "working" — every stroke a no-op on a frozen
 *  picture, with nothing on screen to say why. The engine keeps its own flag;
 *  this listens to the same canvas events for the one thing the engine
 *  cannot do, telling the person. */
export function useGlContextLost(canvasRef: RefObject<HTMLCanvasElement | null>, engineEpoch: number, engineRef: RefObject<PencilEngineAPI | null>): boolean {
  const [lost, setLost] = useState(false)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    // The driver no longer exposes the renderer once the context is lost.
    const gpu = engineRef.current?.gpuInfo()
    let timer = 0
    let lostAt: number | undefined
    const report = (state: 'restored' | 'stalled') => {
      if (lostAt === undefined) return
      Sentry.captureMessage('WebGL context lost', {
        level: state === 'stalled' ? 'error' : 'warning',
        tags: { webgl_recovery: state, gpu_renderer: gpu?.renderer ?? 'unknown' },
        extra: { elapsedMs: Math.round(performance.now() - lostAt), width: canvas.width, height: canvas.height },
      })
      lostAt = undefined
    }
    const onLost = (): void => {
      clearTimeout(timer)
      lostAt = performance.now()
      timer = window.setTimeout(() => { setLost(true); report('stalled') }, GL_LOST_GRACE_MS)
    }
    const onRestored = (): void => { clearTimeout(timer); setLost(false); report('restored') }
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)
    return () => {
      clearTimeout(timer)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
    }
  // Re-run whenever the engine is (re)created: the canvas is not mounted yet
  // on the first render (the join form comes first).
  }, [canvasRef, engineEpoch, engineRef])
  return lost
}

/** The screen for it: the drawing is on the server, a reload brings it back. */
export function GlLostOverlay(): React.JSX.Element {
  return (
    <RoomFailureOverlay
      icon="error"
      titleKey="room.glLost.title"
      bodyKey="room.glLost.body"
      retryKey="room.glLost.retry"
      onRetry={() => { location.reload() }}
    />
  )
}
