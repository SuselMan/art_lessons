import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { clamp } from 'lodash-es'
import { Button } from '../../components/Button'
import { Modal } from '../../components/Modal'
import { PrecisionSlider } from '../../components/PrecisionSlider'
import { Spinner } from '../../components/Spinner'
import { useT } from '../../i18n'
import styles from './Profile.module.css'

interface Props {
  file: File
  onCancel: () => void
  onApply: (photo: string) => void
  onError: () => void
}

type Point = { x: number; y: number }
type Crop = Point & { zoom: number }
const center = { x: 0.5, y: 0.5 }
const maxZoom = 400

// Coordinates are in original image pixels. Preview and export sample the same square.
function draw(canvas: HTMLCanvasElement, image: ImageBitmap, crop: Crop) {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  const side = Math.min(image.width, image.height) * 100 / crop.zoom
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, crop.x - side / 2, crop.y - side / 2, side, side, 0, 0, canvas.width, canvas.height)
}

function gesture(points: Map<number, Point>) {
  const [a, b] = points.values()
  if (!b) return { ...a, span: 0 }
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) }
}

export function AvatarCrop({ file, onApply, onCancel, onError }: Props) {
  const t = useT()
  const [image, setImage] = useState<ImageBitmap>()
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, zoom: 100 })
  const preview = useRef<HTMLCanvasElement>(null)
  const pointers = useRef(new Map<number, Point>())

  useEffect(() => {
    let disposed = false
    let bitmap: ImageBitmap | undefined
    void createImageBitmap(file).then(result => {
      if (disposed) return result.close()
      bitmap = result
      setCrop({ x: result.width / 2, y: result.height / 2, zoom: 100 })
      setImage(result)
    }).catch(() => { if (!disposed) onError() })
    return () => { disposed = true; bitmap?.close() }
  }, [file, onError])

  useLayoutEffect(() => {
    if (!image || !preview.current) return
    try { draw(preview.current, image, crop) } catch { onError() }
  }, [image, crop, onError])

  function adjust(from: Point, to: Point, zoomChange: { ratio: number } | { value: number } = { ratio: 1 }) {
    if (!image) return
    setCrop(old => {
      const zoom = clamp('value' in zoomChange ? zoomChange.value : old.zoom * zoomChange.ratio, 100, maxZoom)
      const unit = Math.min(image.width, image.height) * 100
      const side = unit / zoom
      // Keep the source pixel under the gesture midpoint, stopping at the image edges.
      const axis = (key: 'x' | 'y', extent: number) => clamp(
        old[key] + (from[key] - 0.5) * unit / old.zoom - (to[key] - 0.5) * side,
        side / 2, extent - side / 2,
      )
      return { x: axis('x', image.width), y: axis('y', image.height), zoom }
    })
  }

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height }
  }

  function apply() {
    if (!image) return
    try {
      const output = document.createElement('canvas')
      output.width = output.height = 256
      draw(output, image, crop)
      onApply(output.toDataURL('image/webp', 0.92))
    } catch { onError() }
  }

  return (
    <Modal title={t('profile.crop')} size="sm" onClose={onCancel}>
      <div className={styles.cropBody}>
        {!image ? <Spinner /> : <>
          <div className={styles.frame}>
            <canvas ref={preview} width={512} height={512} tabIndex={0} aria-label={t('profile.move')}
              onPointerDown={e => {
                if (e.button !== 0 || pointers.current.size >= 2) return
                try { e.currentTarget.setPointerCapture(e.pointerId) } catch { return }
                pointers.current.set(e.pointerId, point(e))
              }}
              onPointerMove={e => {
                const points = pointers.current
                if (!points.has(e.pointerId)) return
                const before = gesture(points)
                points.set(e.pointerId, point(e))
                const after = gesture(points)
                adjust(before, after, { ratio: before.span && after.span ? after.span / before.span : 1 })
              }}
              onLostPointerCapture={e => { pointers.current.delete(e.pointerId) }}
              onKeyDown={e => {
                const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
                const y = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
                if (!x && !y) return
                e.preventDefault()
                adjust(center, { x: 0.5 + x / 50, y: 0.5 + y / 50 })
              }} />
          </div>
          <p className={styles.move}>{t('profile.move')}</p>
          <div className={styles.zoom}>
            <PrecisionSlider direct orientation="horizontal" title={t('profile.zoom')} min={100} max={maxZoom}
              value={Math.round(crop.zoom)} formatValue={v => v + '%'}
              onChange={value => adjust(center, center, { value })} />
            <span>{Math.round(crop.zoom)}%</span>
          </div>
        </>}
      </div>
      <div className={styles.cropActions}>
        <Button variant="secondary" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button disabled={!image} onClick={apply}>{t('common.done')}</Button>
      </div>
    </Modal>
  )
}
