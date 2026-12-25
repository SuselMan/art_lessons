import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { BACKGROUND_LAYER_ID, type LayerFilter, type OperationDraft } from '@grafetto/shared'
import { Button } from '../../../components/Button'
import { PrecisionSlider } from '../../../components/PrecisionSlider'
import { Modal } from '../../../components/Modal'
import type { PencilEngineAPI } from '../../../engine'
import { applyLayerFilter } from '../../../engine/src/filters/layerFilters'
import { useT } from '../../../i18n'
import { isLayerLocked } from '../../../lib/layers/layers'
import { useRoomStore } from '../../../stores/roomStore'
import styles from './SheetDialog.module.css'

export function LiquifyDialog({ engine, dispatch, close, owner }: {
  engine: PencilEngineAPI
  dispatch: (draft: OperationDraft) => unknown
  close: () => void
  owner: boolean
}) {
  const t = useT()
  const state = useRoomStore(s => s.layerState)
  const selection = useRoomStore(s => s.selection)
  const [id] = useState(state.activeId)
  const layer = state.items[id]
  const locked = !layer || layer.kind !== 'layer' || layer.textOnly || id === BACKGROUND_LAYER_ID || isLayerLocked(state, id, owner)
  const canvas = useRef<HTMLCanvasElement>(null)
  const source = useRef<Uint8Array | null>(null)
  const [radius, setRadius] = useState(160)
  const [strength, setStrength] = useState(60)
  const [drag, setDrag] = useState({ x: 0, y: 0, dx: 0, dy: 0 })
  const [empty, setEmpty] = useState(false)
  const [cursor, setCursor] = useState<{ x: number; y: number; width: number }>()
  const [failed, setFailed] = useState(false)
  const alphaLocked = layer?.kind === 'layer' && layer.alphaLocked
  const filter = useMemo<Extract<LayerFilter, { kind: 'liquify' }>>(() => ({
    kind: 'liquify', ...(alphaLocked && { alphaLocked: true }), ...drag, radius, selection: selection ?? undefined,
    dx: Math.round(Math.max(-128, Math.min(128, drag.dx * strength / 100))),
    dy: Math.round(Math.max(-128, Math.min(128, drag.dy * strength / 100))),
  }), [alphaLocked, drag, radius, selection, strength])
  useEffect(() => {
    if (locked || !canvas.current) return
    try {
      const image = engine.readPlanes([id]).planes.get(id)!
      canvas.current.width = image.width
      canvas.current.height = image.height
      const bytes = new Uint8Array(image.data.buffer)
      let painted = false
      for (let i = 3; i < bytes.length; i += 4) {
        if (bytes[i]) { painted = true; break }
      }
      setEmpty(!painted)
      if (!painted) { source.current = null; return }
      for (let i = 0; i < bytes.length; i++) if (i % 4 !== 3) bytes[i] = Math.round(bytes[i] * bytes[i | 3] / 255)
      source.current = bytes
    } catch { setFailed(true) }
  }, [engine, id, locked])
  useEffect(() => {
    const target = canvas.current, bytes = source.current
    if (!target || !bytes) return
    const { width, height } = target
    const timer = setTimeout(() => {
      const out = applyLayerFilter(bytes, width, height, filter, { originX: 0, originY: 0, rowsUp: false })
      for (let i = 0; i < out.length; i += 4) {
        const a = out[i + 3]
        if (a && a < 255) for (let c = 0; c < 3; c++) out[i+c] = Math.min(255, Math.round(out[i+c] * 255 / a))
      }
      target.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(out), width, height), 0, 0)
    }, 60)
    return () => clearTimeout(timer)
  }, [filter, locked, engine, id])
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const el = e.currentTarget
    if (e.type === 'pointerdown') el.setPointerCapture(e.pointerId)
    const rect = el.getBoundingClientRect()
    const x = Math.round((e.clientX - rect.left) * el.width / rect.width)
    const y = Math.round((e.clientY - rect.top) * el.height / rect.height)
    setCursor({ x: x / el.width, y: y / el.height, width: el.width })
    if (!el.hasPointerCapture(e.pointerId)) return
    setDrag(e.type === 'pointerdown' ? { x, y, dx: 0, dy: 0 } : { ...drag, dx: x - drag.x, dy: y - drag.y })
  }
  return <Modal title={t('room.liquify')} size="lg" onClose={close}>
    <div className={styles.body}>
      {locked || failed ? t('room.liquifyBlocked') : <>
        <div className={styles.workspace}>
          <div className={styles.stage}>
            <div className={styles.frame} hidden={empty}>
              <canvas className={styles.brush} ref={canvas} onPointerDown={move} onPointerMove={move} onPointerUp={move}
                onPointerLeave={() => setCursor(undefined)} />
              {cursor && <span className={styles.ring} style={{ left: cursor.x * 100 + '%', top: cursor.y * 100 + '%',
                width: radius * 200 / cursor.width + '%' }} />}
            </div>
            {empty && <p className={styles.hint}>{t('room.emptyWarp')}</p>}
          </div>
          <div className={styles.controls}>
            <strong>{layer.name}</strong>
            <p className={styles.hint}>{t('room.liquifyHint')}</p>
            <div className={styles.group}>
              <span>{t('room.warpRadius')} · {radius} px</span>
              <PrecisionSlider orientation="horizontal" min={4} max={512} value={radius}
                title={t('room.warpRadius')} onChange={setRadius} formatValue={v => v + ' px'} />
            </div>
            <div className={styles.group}>
              <span>{t('room.warpStrength')} · {strength}%</span>
              <PrecisionSlider orientation="horizontal" min={1} max={100} value={strength}
                title={t('room.warpStrength')} onChange={setStrength} formatValue={v => v + '%'} />
            </div>
            <Button variant="secondary" aria-disabled={!filter.dx && !filter.dy}
              onClick={() => (filter.dx || filter.dy) && setDrag({ x: 0, y: 0, dx: 0, dy: 0 })}>{t('filter.reset')}</Button>
          </div>
        </div>
      </>}
      <div className={styles.actions}>
        <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
        <Button variant="primary" disabled={locked || failed || empty || (!filter.dx && !filter.dy)}
          onClick={() => { if (dispatch({ type: 'layer_filter', layerId: id, filter })) close() }}>{t('room.applySheet')}</Button>
      </div>
    </div>
  </Modal>
}
