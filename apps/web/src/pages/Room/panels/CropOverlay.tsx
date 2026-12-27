import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { BACKGROUND_LAYER_ID, type OperationDraft, type SelectionShape } from '@grafetto/shared'
import { Button } from '../../../components/Button'
import { OptionSelect } from '../../../components/OptionPicker'
import { Icon } from '../../../components/Icon'
import { useT } from '../../../i18n'
import { isLayerLocked } from '../../../lib/layers/layers'
import { useRoomStore } from '../../../stores/roomStore'
import type { Viewport } from '../../../stores/slices/viewportSlice'
import { dragCrop, handles, sizeCrop, type Crop, type Handle } from '../gestures/crop'
import { selectionBoundsRect } from '../gestures/selectionGesture'
import { screenToWorld, worldToScreen } from '../viewport/cameraMath'
import styles from './CropOverlay.module.css'

type Drag = { id: number; x: number; y: number; original: Crop; edge: Handle | 'move' | 'draw' }
const ratios = ['1:1', '4:3', '3:4', '3:2', '2:3', '16:9', '9:16']

export function CropOverlay({ vp, dispatch, selection, hand, close, applied, busy, shared, syncing }: {
  vp: Viewport
  dispatch: (draft: OperationDraft) => unknown
  selection: SelectionShape | null
  hand: boolean
  busy: boolean
  shared: boolean
  syncing: boolean
  close: () => void
  applied: () => void
}) {
  const t = useT()
  const state = useRoomStore(s => s.layerState)
  const room = useRoomStore(s => s.room)!
  const width = state.sheet?.w ?? room.width
  const height = state.sheet?.h ?? room.height
  const [base] = useState({ x: 0, y: 0, w: width, h: height })
  const [rect, setRect] = useState(base)
  const ratioField = useRef<HTMLDivElement>(null)
  const [ratio, setRatio] = useState(0)
  const [preset, setPreset] = useState('')
  const [draft, setDraft] = useState<{ key: 'w' | 'h'; value: string } | null>(null)
  const drag = useRef<Drag | null>(null)
  const bounds = selection && selectionBoundsRect(selection)
  const layers = Object.values(state.items).filter(layer => layer.kind === 'layer' && layer.id !== BACKGROUND_LAYER_ID)
  const locked = layers.some(layer => isLayerLocked(state, layer.id, true))
  const { x, y, w, h } = rect
  const valid = !busy && !syncing && !locked && layers.length > 0 && x < width && y < height && x + w > 0 && y + h > 0 &&
    (x !== 0 || y !== 0 || w !== width || h !== height)
  function apply() {
    if (!valid || drag.current || base.w !== width || base.h !== height) return
    if (dispatch({ type: 'layer_transform', sheet: { w, h },
      transforms: layers.map(layer => ({ layerId: layer.id, matrix: [1, 0, 0, 1, -x, -y] })) })) applied()
  }
  useEffect(() => {
    if (base.w !== width || base.h !== height) close()
    function key(e: KeyboardEvent) {
      if (ratioField.current?.querySelector('[aria-expanded="true"]')) return
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        e.stopPropagation()
        if (e.target instanceof HTMLInputElement) e.target.blur()
        else apply()
      } else if (e.ctrlKey || e.metaKey) e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })
  function lock(value: number, name = '') {
    setRatio(value)
    setPreset(name)
  }
  function point(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const p = screenToWorld(e.clientX - box.left, e.clientY - box.top, vp)
    return { x: Math.round(p.x + room.width / 2), y: Math.round(p.y + room.height / 2) }
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    const target = e.target as Element
    if (!e.currentTarget.contains(target) || drag.current || hand || e.button !== 0 || target.closest('section')) return
    const edge = (target.closest<HTMLElement>('[data-edge]')?.dataset.edge ?? 'draw') as Drag['edge']
    if (edge === 'draw' && e.pointerType === 'touch') return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, ...point(e), original: rect, edge }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const p = point(e)
    const dx = p.x - d.x, dy = p.y - d.y
    if (d.edge === 'draw' && Math.hypot(dx, dy) * vp.zoom < 5) return
    const start = d.edge === 'draw' ? { ...d.original, x: d.x, y: d.y } : d.original
    setRect(dragCrop(start, d.edge, dx, dy, ratio))
  }
  function project(r: Crop, edge: Handle | 'move') {
    const px = edge.includes('w') ? 0 : edge !== 'move' && edge.includes('e') ? 1 : 0.5
    const py = edge.includes('n') ? 0 : edge.includes('s') ? 1 : 0.5
    return worldToScreen(r.x + r.w * px - room.width / 2, r.y + r.h * py - room.height / 2, vp)
  }
  const path = (r: Crop) => 'M' + (['nw', 'ne', 'se', 'sw'] as const).map(edge => {
    const p = project(r, edge)
    return [p.x, p.y].join(',')
  }).join('L') + 'Z'
  function dimension(key: 'w' | 'h') {
    return <input type="number" min={100} max={4096} inputMode="numeric"
      aria-label={t(key === 'w' ? 'room.sheetWidth' : 'room.sheetHeight')}
      value={draft?.key === key ? draft.value : rect[key]}
      onChange={e => {
        const value = e.target.value
        setDraft({ key, value })
        if (+value >= 100 && +value <= 4096) setRect(sizeCrop(rect, key === 'w' ? 'e' : 's',
          key === 'w' ? +value : w, key === 'h' ? +value : h, ratio))
      }} onBlur={() => setDraft(null)} />
  }
  return <div data-crop-surface className={styles.root} style={{ cursor: hand ? 'grab' : 'crosshair' }}
    onPointerDown={down} onPointerMove={move}
    onPointerUp={e => { if (drag.current?.id === e.pointerId) { move(e); drag.current = null } }}
    onLostPointerCapture={e => {
      if (drag.current?.id === e.pointerId) { setRect(drag.current.original); drag.current = null }
    }}>
    <svg width="100%" height="100%" aria-hidden>
      <defs><clipPath id="crop-frame"><path d={path(rect)} /></clipPath></defs>
      <path d={'M-1 -1H100000V100000H-1Z' + path(base)} fill="#fff" opacity=".22" fillRule="evenodd" clipPath="url(#crop-frame)" />
      <path d={'M-1 -1H100000V100000H-1Z' + path(rect)} fill="#000" opacity=".57" fillRule="evenodd" />
      <path d={path(rect)} fill="none" stroke="#0008" strokeWidth="3" />
      <path d={path(rect)} fill="none" stroke="white" strokeWidth="1.5" />
    </svg>
    {([...handles, 'move'] as const).map(edge => {
      const p = project(rect, edge)
      return <div key={edge} data-edge={edge} data-crop-control
        className={edge === 'move' ? styles.move : styles.handle}
        style={{ left: p.x, top: p.y, cursor: edge === 'move' ? 'move' : edge + '-resize', pointerEvents: hand ? 'none' : 'auto' }}>
        {edge === 'move' && <span title={t('room.cropMove')}><Icon name="drag_indicator" /></span>}
      </div>
    })}
    <section data-crop-control className={styles.options} aria-label={t('room.sheet')}>
      {dimension('w')} × {dimension('h')} px
      <button aria-pressed={!!ratio} title={t('room.cropLock')} aria-label={t('room.cropLock')}
        onClick={() => lock(ratio ? 0 : w / h)}><Icon name={ratio ? 'lock' : 'lock_open'} /></button>
      <div ref={ratioField} className={styles.ratio}>
        <OptionSelect label={t('room.cropRatio')} value={preset || (ratio ? 'custom' : 'free')}
          options={[
            { value: 'free', label: t('room.cropFree') },
            ...(ratio && !preset ? [{ value: 'custom', label: t('room.cropCustom') }] : []),
            ...ratios.map(value => ({ value, label: value })),
          ]}
          onChange={value => {
            if (value === 'free') return lock(0)
            if (value === 'custom') return
            const [a, b] = value.split(':').map(Number)
            const next = a / b
            lock(next, value)
            const sized = sizeCrop(rect, 'e', Math.min(w, h * next), h, next)
            setRect({ ...sized, x: x + Math.round((w - sized.w) / 2) })
          }} />
      </div>
      {bounds && <Button variant="secondary" onClick={() => {
        lock(0)
        setRect(sizeCrop({ ...base, x: Math.floor(bounds.x), y: Math.floor(bounds.y) }, 'se',
          Math.ceil(bounds.x + bounds.width) - Math.floor(bounds.x), Math.ceil(bounds.y + bounds.height) - Math.floor(bounds.y), 0))
      }}>{t('room.cropSelection')}</Button>}
    </section>
    <section data-crop-control className={styles.actions}>
      {(locked || busy || syncing || shared) && <span role="status">{t(locked ? 'room.sheetLocked'
        : syncing ? 'room.cropSync' : busy ? 'room.cropBusy' : 'room.cropShared')}</span>}
      <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
      <Button variant="secondary" onClick={() => { lock(0); setRect(base) }}>{t('filter.reset')}</Button>
      <Button variant="primary" onClick={apply} disabled={!valid}>{t('room.applySheet')}</Button>
    </section>
  </div>
}
