import { useLayoutEffect, useRef, useState } from 'react'
import { validLayerText, type LayerText, type OperationDraft } from '@grafetto/shared'
import { Button } from '../../../components/Button'
import { newLayerId } from '../../../components/LayerPanel/newLayerId'
import { Modal } from '../../../components/Modal'
import type { PencilEngineAPI } from '../../../engine'
import { useT } from '../../../i18n'
import { isLayerLocked } from '../../../lib/layers/layers'
import { useRoomStore } from '../../../stores/roomStore'
import styles from './SheetDialog.module.css'

export function TextDialog({ engine, dispatch, close, owner }: {
  engine: PencilEngineAPI
  dispatch: (draft: OperationDraft) => unknown
  close: () => void
  owner: boolean
}) {
  const t = useT()
  const state = useRoomStore(s => s.layerState)
  const room = useRoomStore(s => s.room)!
  const width = state.sheet?.w ?? room.width
  const height = state.sheet?.h ?? room.height
  const [original] = useState(state.items[state.activeId])
  const editing = original?.kind === 'layer' && original.textOnly
  const [text, setText] = useState<LayerText>(editing && original.text || {
    value: '', x: 16, y: 16, color: '#262332', size: Math.min(96, Math.round(height / 6)),
  })
  const canvas = useRef<HTMLCanvasElement>(null)
  const [saving, setSaving] = useState(false)
  const changed = () => {
    const current = useRoomStore.getState().layerState
    const item = current.items[original.id]
    return current.sheet?.w !== state.sheet?.w || current.sheet?.h !== state.sheet?.h ||
      (editing && (item?.kind !== 'layer' || !item.textOnly || isLayerLocked(current, original.id, owner) ||
        JSON.stringify(item.text) !== JSON.stringify(original.text)))
  }
  const valid = validLayerText(text) && !!text.value.trim() && text.x < width && text.y < height
  useLayoutEffect(() => {
    const ctx = canvas.current!.getContext('2d')!
    ctx.clearRect(0, 0, width, height)
    if (!valid) return
    ctx.font = text.size + 'px system-ui, sans-serif'
    ctx.textBaseline = 'top'
    ctx.fillStyle = text.color
    text.value.split('\n').forEach((line, i) => ctx.fillText(line, text.x, text.y + i * text.size * 1.25))
  }, [text, width, height, valid])
  async function save() {
    if (!valid || saving || changed()) return
    setSaving(true)
    try {
      const image = canvas.current!.toDataURL()
      await engine.preloadImage(image)
      if (!canvas.current || changed() || image === 'data:,') return
      const layerId = editing ? original.id : newLayerId()
      if (!editing && !dispatch({ type: 'layer_add', textOnly: true, layerId, name: t('room.textLayer') })) return
      if (!dispatch({ type: 'image_import', text, layerId, image, width, height, x: 0, y: 0 })) return
      useRoomStore.getState().setLayerStateLocal(prev => ({ ...prev, activeId: layerId, selectedIds: [] }))
      close()
    } finally { setSaving(false) }
  }
  return <Modal title={t('room.textLayer')} size="md" onClose={close}>
    <div className={styles.body}>
      <canvas className={styles.brush} style={{ maxHeight: '26vh' }}
        onClick={event => {
          if (saving) return
          const rect = event.currentTarget.getBoundingClientRect()
          setText({ ...text,
            x: Math.floor((event.clientX - rect.left) * width / rect.width),
            y: Math.floor((event.clientY - rect.top) * height / rect.height),
          })
        }} ref={canvas} width={width} height={height} />
      <textarea placeholder={t('room.enterText')} className={styles.text} aria-label={t('room.textLayer')} rows={3} maxLength={2048}
        value={text.value} disabled={saving} onChange={event => setText({ ...text, value: event.target.value })} />
      <div className={styles.fields}>
        {(['x', 'y', 'size'] as const).map(key => <label key={key}>{key === 'size' ? t('room.fontSize') : key.toUpperCase()}
          <input type="number" disabled={saving} value={Number.isFinite(text[key]) ? text[key] : ''}
            onChange={event => setText({ ...text, [key]: event.target.valueAsNumber })} />
        </label>)}
        <label>{t('room.textColor')}<input type="color" disabled={saving} value={text.color}
          onChange={event => setText({ ...text, color: event.target.value })} /></label>
      </div>
      <p className={styles.hint}>{changed() ? t('room.textChanged') : t('room.textPosition')}</p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
        <Button variant="primary" onClick={() => void save()} disabled={!valid || saving || changed()}>{t('room.applySheet')}</Button>
      </div>
    </div>
  </Modal>
}
