import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { validLayerText, type LayerText, type OperationDraft } from '@grafetto/shared'
import { Button } from '../../../components/Button'
import { newLayerId } from '../../../components/LayerPanel/newLayerId'
import { Modal } from '../../../components/Modal'
import type { PencilEngineAPI } from '../../../engine'
import { useT } from '../../../i18n'
import { isLayerLocked } from '../../../lib/layers/layers'
import { useRoomStore } from '../../../stores/roomStore'
import styles from './SheetDialog.module.css'

export function TextDialog({ engine, dispatch, close, owner, create }: {
  create?: boolean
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
  const editing = !create && original?.kind === 'layer' && original.textOnly
  const [text, setText] = useState<LayerText>(editing && original.text || {
    value: '', x: 16, y: 16, color: '#262332', size: Math.min(96, Math.round(height / 6)),
  })
  const canvas = useRef<HTMLCanvasElement>(null)
  const [backdrop, setBackdrop] = useState<string>()
  // A CSS background keeps the artwork out of the transparent text image.
  // Existing text is already composited into exports, so omit it when editing.
  useEffect(() => {
    if (editing) return
    let disposed = false
    let url: string | undefined
    void engine.exportPNG().then(blob => {
      if (!disposed && blob) {
        url = URL.createObjectURL(blob)
        setBackdrop(url)
      }
    }).catch(() => { /* Keep the transparent preview if export is unavailable. */ })
    return () => { disposed = true; if (url) URL.revokeObjectURL(url) }
  }, [editing, engine])
  const offset = useRef({ x: 0, y: 0 })
  function place(event: PointerEvent<HTMLCanvasElement>) {
    if (saving || !event.isPrimary) return
    const el = event.currentTarget
    const rect = el.getBoundingClientRect()
    const x = Math.floor((event.clientX - rect.left) * width / rect.width)
    const y = Math.floor((event.clientY - rect.top) * height / rect.height)
    if (event.type === 'pointerdown') {
      el.setPointerCapture(event.pointerId)
      const lines = text.value.split('\n')
      const ctx = el.getContext('2d')!
      const hit = x >= text.x && y >= text.y && y < text.y + lines.length * text.size * 1.25 &&
        lines.some(line => x < text.x + ctx.measureText(line).width)
      offset.current = hit ? { x: x - text.x, y: y - text.y } : { x: 0, y: 0 }
    } else if (!el.hasPointerCapture(event.pointerId)) return
    setText({ ...text, x: Math.max(0, Math.min(width - 1, x - offset.current.x)),
      y: Math.max(0, Math.min(height - 1, y - offset.current.y)) })
  }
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
  return <Modal title={editing ? t('room.editText') : t('room.textLayer')} size="lg" onClose={close}>
    <div className={styles.body}>
      <div className={styles.workspace}>
        <div className={styles.stage}>
          <canvas className={styles.brush} style={backdrop ? { background: 'url(' + backdrop + ') center / 100% 100% no-repeat' } : undefined}
            onPointerDown={place} onPointerMove={place} ref={canvas} width={width} height={height} />
        </div>
        <div className={styles.controls}>
          <textarea placeholder={t('room.enterText')} className={styles.text} aria-label={t('room.textLayer')} rows={3} maxLength={2048}
            value={text.value} disabled={saving} onChange={event => setText({ ...text, value: event.target.value })} />
          <div className={styles.fields}>
            {(['x', 'y', 'size'] as const).map(key => <label key={key}>{key === 'size' ? t('room.fontSize') : key.toUpperCase()}
              <input type="number" disabled={saving} min={key === 'size' ? 6 : -8192} max={key === 'size' ? 1024 : (key === 'x' ? width : height) - 1}
                value={Number.isFinite(text[key]) ? text[key] : ''}
                onChange={event => setText({ ...text, [key]: event.target.valueAsNumber })} />
            </label>)}
            <label>{t('room.textColor')}<input type="color" disabled={saving} value={text.color}
              onChange={event => setText({ ...text, color: event.target.value })} /></label>
          </div>
          <p className={styles.hint}>{changed() ? t('room.textChanged') : t('room.textPosition')}</p>
        </div>
      </div>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
        <Button variant="primary" onClick={() => void save()} disabled={!valid || saving || changed()}>{t('room.applySheet')}</Button>
      </div>
    </div>
  </Modal>
}
