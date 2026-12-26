import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { BACKGROUND_LAYER_ID, type LayerFilter } from '@grafetto/shared'
import { Button } from '../../../components/Button'
import { PrecisionSlider } from '../../../components/PrecisionSlider'
import { useT } from '../../../i18n'
import { isLayerLocked, isVisibleUnderSolo } from '../../../lib/layers/layers'
import { useRoomStore } from '../../../stores/roomStore'
import { sheetPoint, useExitTool, type LayerToolProps } from './LayerTool'
import styles from './LayerTool.module.css'

export function LiquifyTool({ engine, dispatch, close, owner, editor, vp, hand }: LayerToolProps) {
  const t = useT()
  const state = useRoomStore(s => s.layerState)
  const room = useRoomStore(s => s.room)!
  const selection = useRoomStore(s => s.selection)
  const solo = useRoomStore(s => s.soloIds)
  const [id] = useState(state.activeId)
  const layer = state.items[id]
  const locked = !layer || layer.kind !== 'layer' || layer.textOnly || !!layer.placed || id === BACKGROUND_LAYER_ID ||
    isLayerLocked(state, id, owner) || !isVisibleUnderSolo(state, id, solo)
  const [radius, setRadius] = useState(160)
  const [strength, setStrength] = useState(60)
  const [cursor, setCursor] = useState<{ x: number; y: number }>()
  const origin = useRef<{ x: number; y: number; pointer: number; path: number[] } | null>(null)
  const frame = useRef(0)
  const [empty, setEmpty] = useState(() => !engine.getContentBounds(id))
  useExitTool(close)
  useEffect(() => () => {
    cancelAnimationFrame(frame.current)
    origin.current = null
    engine.previewLayerFilter(id, null)
  }, [engine, id, locked, hand])
  function cancel() {
    cancelAnimationFrame(frame.current)
    origin.current = null
    engine.previewLayerFilter(id, null)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || hand || locked) { if (origin.current) cancel(); return }
    const el = e.currentTarget
    const box = el.getBoundingClientRect()
    setCursor({ x: e.clientX - box.left, y: e.clientY - box.top })
    const width = state.sheet?.w ?? room.width, height = state.sheet?.h ?? room.height
    const p = sheetPoint(e, vp, width, height)
    if (e.type === 'pointerdown') {
      if (e.button !== 0 || p.x < 0 || p.y < 0 || p.x >= width || p.y >= height) return
      const blank = !engine.getContentBounds(id)
      setEmpty(blank)
      if (blank) return
      el.setPointerCapture(e.pointerId)
      origin.current = { ...p, pointer: e.pointerId, path: [] }
      return
    }
    if (origin.current?.pointer !== e.pointerId) return
    const { x, y, path } = origin.current
    const dx = p.x - (path.at(-2) ?? x), dy = p.y - (path.at(-1) ?? y)
    if (dx * dx + dy * dy >= (radius / 5) ** 2) {
      if (path.length >= 124) {
        // Keep both ends while decimating older samples of a long stroke.
        path.splice(0, 120, ...path.slice(0, 120).filter((_, i) => i % 4 >= 2))
      }
      path.push(p.x, p.y)
    }
    const points = path.at(-2) === p.x && path.at(-1) === p.y ? [...path] : [...path, p.x, p.y]
    const moved = path.length > 0 || p.x !== x || p.y !== y
    const shift = (delta: number) => Math.round(Math.max(-128, Math.min(128, delta * strength / 100)))
    const filter: LayerFilter = { kind: 'liquify', x, y, radius, path: points, strength, dx: shift(p.x - x), dy: shift(p.y - y),
      selection: selection ?? undefined, ...(layer.alphaLocked && { alphaLocked: true }) }
    cancelAnimationFrame(frame.current)
    if (e.type === 'pointerup') {
      cancel()
      if (moved) dispatch({ type: 'layer_filter', layerId: id, filter })
    } else {
      frame.current = requestAnimationFrame(() => engine.previewLayerFilter(id, moved ? filter : null))
    }
  }
  return <>
    <div className={styles.surface} style={{ pointerEvents: hand ? 'none' : undefined }}
      onPointerDown={move} onPointerMove={move} onPointerUp={move} onPointerCancel={cancel}
      onLostPointerCapture={() => { if (origin.current) cancel() }} onPointerLeave={() => setCursor(undefined)}>
      {cursor && !locked && !empty && <span className={styles.ring} style={{ left: cursor.x, top: cursor.y, width: radius * 2 * vp.zoom }} />}
    </div>
    {createPortal(<aside className={styles.panel} aria-label={t('room.liquify')}>
      <strong>{t('room.liquify')} · {layer?.name}</strong>
      <p className={styles.hint}>{locked ? t('room.liquifyBlocked') : empty ? t('room.emptyWarp') : t('room.liquifyHint')}</p>
      {!locked && !empty && <>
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
      </>}
      <div className={styles.actions}><Button variant="primary" onClick={close}>{t('common.done')}</Button></div>
    </aside>, editor)}
  </>
}
