import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { useHref } from 'react-router-dom'
import { Button, IconButton } from '../../../components/Button'
import { useT } from '../../../i18n'
import { useDraggablePosition } from '../../../lib/input/useDraggablePosition'
import styles from './TeacherMonitor.module.css'

const DEFAULT_WIDTH = 360
const MIN_WIDTH = 200

/** Deliberately owns a separate realm: Room and the brush library have one
 * board scope each. Unmounting the iframe releases its socket and renderer. */
export function TeacherMonitor({ lessonId, boardId, open, onClose, onOpenBoard }: {
  lessonId: string; boardId: string; open: boolean; onClose: () => void; onOpenBoard: () => void
}) {
  const t = useT()
  const [shape, setShape] = useState<{ boardId: string; ratio: number }>()
  const ratio = shape?.boardId === boardId ? shape.ratio : 360 / 260
  const [position, setPosition] = useState({ x: 140, y: 76 })
  const [width, setWidth] = useState(DEFAULT_WIDTH)
  const cornerDrag = useRef<{ pointerId: number; x: number; y: number; width: number } | null>(null)
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ distance: number; width: number } | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const panel = useRef<HTMLElement>(null)
  const href = useHref({ pathname: `/room/${encodeURIComponent(boardId)}`, search: `?observe=${encodeURIComponent(lessonId)}` })
  const clamp = useCallback(({ x, y }: { x: number; y: number }) => {
    const bounds = panel.current?.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(x, Math.floor(window.innerWidth - (bounds?.width ?? DEFAULT_WIDTH)))),
      y: Math.max(0, Math.min(y, Math.floor(window.innerHeight - (bounds?.height ?? 48)))),
    }
  }, [])
  const drag = useDraggablePosition(position, { onChange: setPosition, clamp })
  useLayoutEffect(() => {
    const activeTouches = touches.current
    if (!open) return
    const resize = () => setPosition(p => {
      const next = clamp(p)
      return next.x === p.x && next.y === p.y ? p : next
    })
    window.addEventListener('resize', resize)
    const observer = new ResizeObserver(resize)
    if (panel.current) observer.observe(panel.current)
    resize()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', resize)
      activeTouches.clear()
      pinch.current = null
      cornerDrag.current = null
    }
  }, [clamp, open])
  useEffect(() => {
    if (!open) return
    const resizeFrame = ({ origin, source, data }: MessageEvent) => {
      if (origin !== window.location.origin || source !== frame.current?.contentWindow || data?.type !== 'teacher-monitor-aspect') return
      if (Number.isFinite(data.ratio) && data.ratio > 0) setShape({ boardId, ratio: data.ratio })
    }
    window.addEventListener('message', resizeFrame)
    return () => window.removeEventListener('message', resizeFrame)
  }, [boardId, open])

  function resizeTo(next: number) {
    const max = Math.min(window.innerWidth, Math.max(1, window.innerHeight - 48) * ratio)
    setWidth(Math.max(Math.min(MIN_WIDTH, max), Math.min(next, max)))
  }

  function touchDistance() {
    const [first, second] = touches.current.values()
    return first && second ? Math.hypot(first.x - second.x, first.y - second.y) : 0
  }

  function handleTouch(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'touch') return
    if (event.type === 'pointerdown') {
      if (touches.current.size >= 2) return
      event.currentTarget.setPointerCapture(event.pointerId)
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const distance = touchDistance()
      if (distance > 0) pinch.current = { distance, width: panel.current?.offsetWidth ?? width }
    } else if (event.type === 'pointermove' && touches.current.has(event.pointerId)) {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pinch.current) resizeTo(pinch.current.width * touchDistance() / pinch.current.distance)
    } else if (event.type !== 'pointermove' && touches.current.delete(event.pointerId)) {
      pinch.current = null
    }
  }

  return <>
    {open && createPortal(
      <section ref={panel} className={styles.panel} style={{ left: position.x, top: position.y, width: `min(${width}px, 100vw, calc((100dvh - 48px) * ${ratio}))` }} aria-label={t('class.monitor.open')}>
        <div className={styles.header} {...drag}>
          <span>{t('class.teacherBoard')}</span>
          <Button variant="ghost" size="sm" onClick={onOpenBoard}>{t('class.goToInvitation')}</Button>
          <IconButton variant="ghost" size="sm" icon="close" aria-label={t('class.monitor.close')} onClick={onClose} />
        </div>
        <div className={styles.preview} onPointerDown={handleTouch} onPointerMove={handleTouch}
          onPointerUp={handleTouch} onPointerCancel={handleTouch} onLostPointerCapture={handleTouch}>
          <iframe ref={frame} key={boardId} className={styles.frame} src={href} title={t('class.teacherBoard')}
            style={{ aspectRatio: ratio }} tabIndex={-1} sandbox="allow-scripts allow-same-origin" />
        </div>
        <button type="button" className={styles.resize} aria-label={t('class.monitor.resize')}
          onPointerDown={event => {
            if (event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            cornerDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, width: panel.current?.offsetWidth ?? width }
          }}
          onPointerMove={event => {
            const start = cornerDrag.current
            if (start?.pointerId !== event.pointerId) return
            const dx = event.clientX - start.x
            const dy = (event.clientY - start.y) * ratio
            resizeTo(start.width + (Math.abs(dx) >= Math.abs(dy) ? dx : dy))
          }}
          onLostPointerCapture={event => {
            if (cornerDrag.current?.pointerId === event.pointerId) cornerDrag.current = null
          }}
          onKeyDown={event => {
            if (!['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(event.key)) return
            event.preventDefault()
            const step = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -24 : 24
            resizeTo((panel.current?.offsetWidth ?? width) + step)
          }} />
      </section>, document.body)}
  </>
}
