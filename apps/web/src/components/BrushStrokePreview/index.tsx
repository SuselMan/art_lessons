import { useState } from 'react'
import clsx from 'clsx'
import { Skeleton } from '../Skeleton'
import styles from './BrushStrokePreview.module.css'

export function BrushStrokePreview({ src, className }: { src?: string; className: string }) {
  const [loaded, setLoaded] = useState<string>()
  const [failed, setFailed] = useState<string>()
  const ready = Boolean(src && loaded === src)

  return (
    <span className={clsx(className, styles.preview)} aria-hidden="true">
      {!ready && <Skeleton className={styles.stroke} animated={Boolean(src && failed !== src)} />}
      {src && <img key={src} className={clsx(styles.image, ready && styles.ready)} src={src} alt=""
        loading="lazy" decoding="async" onLoad={() => setLoaded(src)} onError={() => setFailed(src)} />}
    </span>
  )
}
