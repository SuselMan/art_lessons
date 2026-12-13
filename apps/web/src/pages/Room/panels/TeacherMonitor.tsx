import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useHref } from 'react-router-dom'
import { Button, IconButton } from '../../../components/Button'
import { useT } from '../../../i18n'
import { useDraggablePosition } from '../../../lib/input/useDraggablePosition'
import styles from './TeacherMonitor.module.css'

/** Deliberately owns a separate realm: Room and the brush library have one
 * board scope each. Unmounting the iframe releases its socket and renderer. */
export function TeacherMonitor({ lessonId, boardId, open, onClose, onOpenBoard }: {
  lessonId: string; boardId: string; open: boolean; onClose: () => void; onOpenBoard: () => void
}) {
  const t = useT()
  const [shape, setShape] = useState<{ boardId: string; ratio: number }>()
  const ratio = shape?.boardId === boardId ? shape.ratio : 360 / 260
  const [position, setPosition] = useState({ x: 140, y: 76 })
  const frame = useRef<HTMLIFrameElement>(null)
  const panel = useRef<HTMLElement>(null)
  const href = useHref({ pathname: `/room/${encodeURIComponent(boardId)}`, search: `?observe=${encodeURIComponent(lessonId)}` })
  const clamp = useCallback(({ x, y }: { x: number; y: number }) => ({
    x: Math.max(0, Math.min(x, window.innerWidth - (panel.current?.offsetWidth ?? 320))),
    y: Math.max(0, Math.min(y, window.innerHeight - (panel.current?.offsetHeight ?? 44))),
  }), [])
  const drag = useDraggablePosition(position, { onChange: setPosition, clamp })
  useEffect(() => {
    const resize = () => setPosition(p => clamp(p))
    window.addEventListener('resize', resize)
    resize()
    return () => window.removeEventListener('resize', resize)
  }, [clamp, open, ratio])
  useEffect(() => {
    if (!open) return
    const resizeFrame = ({ origin, source, data }: MessageEvent) => {
      if (origin !== window.location.origin || source !== frame.current?.contentWindow || data?.type !== 'teacher-monitor-aspect') return
      if (Number.isFinite(data.ratio) && data.ratio > 0) setShape({ boardId, ratio: data.ratio })
    }
    window.addEventListener('message', resizeFrame)
    return () => window.removeEventListener('message', resizeFrame)
  }, [boardId, open])
  return <>
    {open && createPortal(
      <section ref={panel} className={styles.panel} style={{ left: position.x, top: position.y, width: `min(360px, 100vw, ${ratio * 60}vh)` }} aria-label={t('class.monitor.open')}>
        <div className={styles.header} {...drag}>
          <span>{t('class.teacherBoard')}</span>
          <Button variant="ghost" size="sm" onClick={onOpenBoard}>{t('class.goToInvitation')}</Button>
          <IconButton variant="ghost" size="sm" icon="close" aria-label={t('class.monitor.close')} onClick={onClose} />
        </div>
        <iframe ref={frame} key={boardId} className={styles.frame} src={href} title={t('class.teacherBoard')}
          style={{ aspectRatio: ratio }} tabIndex={-1} sandbox="allow-scripts allow-same-origin" />
      </section>, document.body)}
  </>
}
