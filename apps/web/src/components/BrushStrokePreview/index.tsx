import { brushPreviewUrl } from '../../lib/api/brushPreviewUrl'
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { Skeleton } from '../Skeleton'
import styles from './BrushStrokePreview.module.css'

export function BrushStrokePreview({ src, className }: { src?: string; className: string }) {
  return (
    <span className={clsx(className, styles.preview)} aria-hidden="true">
      {src ? <StrokeImage key={src} src={brushPreviewUrl(src)} /> : <Skeleton className={styles.stroke} />}
    </span>
  )
}

function StrokeImage({ src }: { src: string }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [retried, setRetried] = useState(false)

  useEffect(() => {
    if (status !== 'failed' || retried) return
    const timer = setTimeout(() => {
      setRetried(true)
      setStatus('loading')
    }, 1200)
    return () => clearTimeout(timer)
  }, [status, retried])

  return <>
    {status !== 'ready' && <Skeleton className={styles.stroke} animated={status !== 'failed' || !retried} />}
    {status !== 'failed' && <img className={clsx(styles.image, status === 'ready' && styles.ready)}
      src={src} alt="" loading="lazy" decoding="async" onLoad={() => setStatus('ready')} onError={() => setStatus('failed')} />}
  </>
}
