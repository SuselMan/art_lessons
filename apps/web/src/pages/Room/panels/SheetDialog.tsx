import { useEffect, useState } from 'react'
import { BACKGROUND_LAYER_ID, type OperationDraft } from '@grafetto/shared'
import { Button } from '../../../components/Button'
import { Modal } from '../../../components/Modal'
import type { PencilEngineAPI } from '../../../engine'
import { useT } from '../../../i18n'
import { isLayerLocked } from '../../../lib/layers/layers'
import { useRoomStore } from '../../../stores/roomStore'
import styles from './SheetDialog.module.css'

export function SheetDialog({ engine, dispatch, close }: {
  engine: PencilEngineAPI
  dispatch: (draft: OperationDraft) => unknown
  close: () => void
}) {
  const t = useT()
  const state = useRoomStore(s => s.layerState)
  const room = useRoomStore(s => s.room)!
  const width = state.sheet?.w ?? room.width
  const height = state.sheet?.h ?? room.height
  const [values, setValues] = useState(['0', '0', String(width), String(height)])
  const [preview, setPreview] = useState('')
  useEffect(() => {
    let disposed = false, url = ''
    void engine.exportPNG().then(blob => {
      if (!disposed && blob) { url = URL.createObjectURL(blob); setPreview(url) }
    }).catch(() => setPreview(''))
    return () => { disposed = true; if (url) URL.revokeObjectURL(url) }
  }, [engine])
  const [x, y, w, h] = values.map(Number)
  const layers = Object.values(state.items).filter(layer => layer.kind === 'layer' && layer.id !== BACKGROUND_LAYER_ID)
  const locked = layers.some(layer => isLayerLocked(state, layer.id, true))
  const valid = values.every(v => v !== '' && Number.isInteger(+v) && Math.abs(+v) <= 4096) &&
    w >= 100 && h >= 100 && x < width && y < height && x + w > 0 && y + h > 0
  const left = Math.min(0, x), top = Math.min(0, y)
  const span = Math.max(width, x + w) - left, tall = Math.max(height, y + h) - top
  function apply() {
    if (!valid || locked || !preview || !layers.length) return
    if (dispatch({ type: 'layer_transform', sheet: { w, h },
      transforms: layers.map(layer => ({ layerId: layer.id, matrix: [1, 0, 0, 1, -x, -y] })) })) close()
  }
  return <Modal title={t('room.sheet')} size="sm" onClose={close}>
    <div className={styles.body}>
      <svg viewBox={valid ? [left, top, span, tall].join(' ') : '0 0 1 1'} className={styles.preview}>
        {valid && <>
          <image href={preview} width={width} height={height} opacity=".45" />
          <clipPath id="sheet-preview"><rect x={x} y={y} width={w} height={h} /></clipPath>
          <image href={preview} width={width} height={height} clipPath="url(#sheet-preview)" />
          <rect x={x} y={y} width={w} height={h} fill="none" stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        </>}
      </svg>
      <div className={styles.fields}>{(['leftInset', 'topInset', 'sheetWidth', 'sheetHeight'] as const).map((key, index) =>
        <label key={key}>{t(`room.${key}`)}
          <input type="number" min={index < 2 ? -4096 : 100} max="4096" value={values[index]}
            onChange={event => setValues(values.map((v, i) => i === index ? event.target.value : v))} />
        </label>)}</div>
      <p className={styles.hint}>{locked ? t('room.sheetLocked') : t('room.sheetHint')}</p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
        <Button variant="primary" onClick={apply} disabled={!valid || locked || !preview || !layers.length ||
          (!x && !y && w === width && h === height)}>{t('room.applySheet')}</Button>
      </div>
    </div>
  </Modal>
}
