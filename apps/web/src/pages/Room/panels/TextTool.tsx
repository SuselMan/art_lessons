import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { validLayerText, type LayerText } from '@grafetto/shared'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/Icon'
import { newLayerId } from '../../../components/LayerPanel/newLayerId'
import { useT } from '../../../i18n'
import { isLayerLocked } from '../../../lib/layers/layers'
import { useRoomStore } from '../../../stores/roomStore'
import { sheetPoint, useExitTool, type LayerToolProps } from './LayerTool'
import { bundled, fontLabel, google, importFont, listDeviceFonts, queryFonts, resolveFont } from './textFonts'
import styles from './LayerTool.module.css'

// Let the browser wrap using its own shaping and word boundaries. Read the
// resulting visual lines once at commit, preserving explicit blank lines.
function visualLines(el: HTMLTextAreaElement) {
  const mirror = document.createElement('div')
  const css = getComputedStyle(el)
  Object.assign(mirror.style, {
    position: 'fixed', visibility: 'hidden', pointerEvents: 'none', left: '0', top: '0',
    width: css.width, font: css.font, lineHeight: css.lineHeight, whiteSpace: css.whiteSpace,
    overflowWrap: css.overflowWrap, wordBreak: css.wordBreak, letterSpacing: css.letterSpacing,
  })
  document.body.append(mirror)
  try {
    const lines: string[] = []
    const range = document.createRange()
    for (const paragraph of el.value.split('\n')) {
      const node = document.createTextNode(paragraph)
      mirror.replaceChildren(node)
      let start = 0, top = 0
      for (let i = 0; i < paragraph.length; i++) {
        range.setStart(node, i)
        range.setEnd(node, i + 1)
        const y = range.getBoundingClientRect().top
        if (i && y - top > parseFloat(css.lineHeight) / 2) {
          lines.push(paragraph.slice(start, i))
          start = i
        }
        top = y
      }
      lines.push(paragraph.slice(start))
    }
    return lines
  } finally { mirror.remove() }
}

export function TextTool({ engine, dispatch, close, owner, create, editor, vp, transform, hand, hideOriginal }: LayerToolProps & {
  create: boolean
  transform: string
  hideOriginal: (id?: string) => void
}) {
  const t = useT()
  const state = useRoomStore(s => s.layerState)
  const room = useRoomStore(s => s.room)!
  const [initial] = useState(state)
  const width = initial.sheet?.w ?? room.width
  const height = initial.sheet?.h ?? room.height
  const original = initial.items[initial.activeId]
  const editing = !create && original?.kind === 'layer' && original.textOnly
  const [text, setText] = useState<LayerText>(editing && original.text || {
    value: '', width: Math.round(width * .72), x: Math.round(width / 5), y: Math.round(height / 3), color: '#262332',
    size: Math.max(6, Math.min(256, Math.round(width / 12))), font: 'PT Sans',
  })
  const input = useRef<HTMLTextAreaElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [devices, setDevices] = useState<{ id: string; name: string }[]>([])
  const [revision, retry] = useState(0)
  const [query, setQuery] = useState('')
  const [cyrillic, setCyrillic] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [error, setError] = useState(false)
  const [resolved, setResolved] = useState<{ id: string; family: string }>()
  const font = text.font ?? ''
  const family = resolved?.id === font ? resolved.family : undefined
  const offset = useRef<{ x: number; y: number; pointer: number; resize: boolean; moving: boolean; width?: number } | undefined>(undefined)
  useExitTool(() => { if (!saving) close() })
  useEffect(() => {
    let disposed = false
    setError(false)
    void resolveFont(font).then(async family => {
      await document.fonts.load('24px ' + family, input.current?.value || 'Aa')
      if (!disposed) setResolved({ id: font, family })
    }).catch(() => { if (!disposed) setError(true) })
    return () => { disposed = true }
  }, [font, devices, revision])
  useEffect(() => {
    if (family && editing) hideOriginal(original.id)
    return () => hideOriginal()
  }, [family, editing, original.id, hideOriginal])
  useEffect(() => { if (family) input.current?.focus({ preventScroll: true }) }, [family])

  function place(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || hand || saving || !family) { offset.current = undefined; return }
    const p = sheetPoint(e, vp, width, height)
    if (e.type === 'pointerdown') {
      if (e.target === input.current || e.button !== 0) return
      const moving = e.target !== e.currentTarget
      if (!moving && (p.x < 0 || p.y < 0 || p.x >= width || p.y >= height)) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      offset.current = { pointer: e.pointerId, moving, width: text.width, resize: (e.target as Element).closest('[data-resize]') !== null, x: moving ? p.x - text.x : 0, y: moving ? p.y - text.y : 0 }
      input.current?.focus({ preventScroll: true })
    }
    if (offset.current?.pointer !== e.pointerId || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    if (offset.current.resize) {
      setText({ ...text, width: Math.min(width - text.x, Math.max(Math.min(width, size), p.x - text.x)) })
      return
    }
    const drag = offset.current
    const minWidth = drag.moving && drag.width ? drag.width : size
    const x = Math.max(0, Math.min(width - minWidth, p.x - drag.x))
    const y = Math.max(0, Math.min(height - boxHeight, p.y - drag.y))
    setText({ ...text, x, y, width: drag.width && Math.min(drag.width, width - x) })
  }
  function changed() {
    const current = useRoomStore.getState().layerState
    const item = current.items[original.id]
    return current.sheet?.w !== initial.sheet?.w || current.sheet?.h !== initial.sheet?.h ||
      (editing && (item?.kind !== 'layer' || !item.textOnly || isLayerLocked(current, original.id, owner) ||
        JSON.stringify(item.text) !== JSON.stringify(original.text)))
  }
  const [boxHeight, setBoxHeight] = useState(0)
  const size = Math.max(6, Math.min(1024, text.size || 16))
  const boxWidth = text.width ?? Math.max(size, width - text.x)
  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = '0px'
    const h = Math.max(Math.ceil(size * 1.25), el.scrollHeight)
    el.style.height = h + 'px'
    el.scrollTop = 0
    setBoxHeight(h)
  }, [text.value, family, boxWidth, size])
  const valid = family && validLayerText(text) && !!text.value.trim() && text.x < width && text.y < height
  async function save() {
    if (!valid || saving || changed()) return
    setSaving(true)
    setFailed(false)
    try {
      const css = text.size + 'px ' + family
      await document.fonts.load(css, text.value)
      if (!input.current || changed()) return
      const lines = text.width ? visualLines(input.current) : text.value.split('\n')
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')!
      ctx.font = css
      ctx.fillStyle = text.color
      const metrics = ctx.measureText('Mg')
      const baseline = (text.size * 1.25 + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
      lines.forEach((line, i) => ctx.fillText(line, text.x, text.y + baseline + i * text.size * 1.25))
      const image = canvas.toDataURL()
      if (image === 'data:,') throw Error()
      await engine.preloadImage(image)
      if (!input.current || changed()) return
      const layerId = editing ? original.id : newLayerId()
      if (!editing && !dispatch({ type: 'layer_add', textOnly: true, layerId, name: t('room.textLayer') })) throw Error()
      if (!dispatch({ type: 'image_import', text, layerId, image, width, height, x: 0, y: 0 })) throw Error()
      useRoomStore.getState().setLayerStateLocal(prev => ({ ...prev, activeId: layerId, selectedIds: [] }))
      close()
    } catch { setFailed(true) } finally { setSaving(false) }
  }
  // The font list must not be reconciled on every keystroke or pointer move.
  const options = useMemo(() => {
    const match = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase())
    const choices = [...google].filter(([name, meta]) => (!cyrillic || meta[0]) && match(name) && !bundled.includes(name))
    return <>
      <option value="">{t('room.systemFont')}</option>
      {bundled.map(id => <option key={id}>{id}</option>)}
      {font && !bundled.includes(font) && <option value={font}>{fontLabel(font)}</option>}
      {devices.filter(d => d.id !== font && match(d.name)).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
      <optgroup label="Google Fonts">
        {choices.filter(([name]) => 'google:' + name !== font).map(([name]) => <option key={name} value={'google:' + name}>{name}</option>)}
      </optgroup>
    </>
  }, [font, query, cyrillic, devices, t])
  return <>
    <div className={styles.surface} style={{ pointerEvents: hand ? 'none' : undefined, cursor: 'text' }}
      onPointerDown={place} onPointerMove={place} onLostPointerCapture={() => { offset.current = undefined }}>
      <div className={styles.world} style={{ transform, width, height, overflow: 'hidden' }}>
        <textarea ref={input} wrap={text.width ? "soft" : "off"} placeholder={t('room.enterText')} className={styles.input}
          aria-label={t('room.textLayer')} maxLength={2048} value={text.value} readOnly={saving || !family}
          style={{ left: text.x, top: text.y, color: text.color, fontSize: size, fontFamily: family,
            width: boxWidth, whiteSpace: text.width ? 'pre-wrap' : 'pre', overflowWrap: 'anywhere', outlineWidth: 1.5 / vp.zoom,
            outlineStyle: 'solid', visibility: family ? 'visible' : 'hidden', pointerEvents: hand ? 'none' : 'auto' }}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) { e.preventDefault(); void save() } }}
          onChange={e => setText({ ...text, value: e.target.value })} />
        {family && <button className={styles.move} aria-label={t('room.moveText')} style={{ left: text.x, top: text.y * vp.zoom < 40 ? text.y + boxHeight - 40 + 40 / vp.zoom : text.y - 40,
          transform: 'scale(' + 1 / vp.zoom + ')', pointerEvents: hand ? 'none' : 'auto' }}><Icon name="drag_indicator" /></button>}
        {family && <button className={styles.resize} data-resize aria-label={t('room.sheetWidth')}
          style={{ left: text.x + boxWidth, top: text.y + boxHeight / 2, transform: 'translate(-50%, -50%) scale(' + 1 / vp.zoom + ')',
            pointerEvents: hand ? 'none' : 'auto' }} />}
      </div>
    </div>
    {createPortal(<aside className={styles.panel} aria-label={t('room.textLayer')}>
      <strong>{editing ? t('room.editText') : t('room.textLayer')}</strong>
      <div className={styles.group}>
        <input type="search" aria-label={t('room.fontSearch')} placeholder={t('room.fontSearch')} value={query} onChange={e => setQuery(e.target.value)} />
        <select aria-label={t('room.fontFamily')} value={font} disabled={saving}
          onChange={e => { setError(false); setQuery(''); setText({ ...text, font: e.target.value }) }}>
          {options}
        </select>
        <label className={styles.check}><input type="checkbox" checked={cyrillic} onChange={e => setCyrillic(e.target.checked)} />Google Fonts · {t('room.cyrillic')}</label>
      </div>
      <div className={styles.row}>
        {queryFonts && <button className={styles.link} onClick={() => void listDeviceFonts().then(setDevices).catch(() => setError(true))}>{t('room.deviceFonts')}</button>}
        <button className={styles.link} onClick={() => file.current?.click()}>{t('room.fontFile')}</button>
        <input hidden ref={file} type="file" accept=".ttf,.otf,.woff,.woff2" onChange={e => {
          const selected = e.target.files?.[0]
          e.target.value = ''
          if (selected) void importFont(selected).then(font => { setText(prev => ({ ...prev, font })); retry(n => n + 1) }).catch(() => setError(true))
        }} />
      </div>
      <div className={styles.row}>
        <label>{t('room.fontSize')}<input type="number" min={6} max={1024} disabled={saving} value={text.size || ''}
          onChange={e => setText({ ...text, size: Number(e.target.value) })} /></label>
        <label>{t('room.textColor')}<input type="color" disabled={saving} value={text.color}
          onChange={e => setText({ ...text, color: e.target.value })} /></label>
      </div>
      <p className={styles.hint} role="status">{changed() ? t('room.textChanged') : failed ? t('room.textFailure') :
        error ? t('room.missingFont') : !family ? t('room.loadingFont') : t('room.textPosition')}</p>
      <div className={styles.actions}>
        <Button variant="secondary" disabled={saving} onClick={close}>{t('common.cancel')}</Button>
        <Button variant="primary" onClick={() => void save()} disabled={!valid || saving || changed()}>{t('room.applySheet')}</Button>
      </div>
    </aside>, editor)}
  </>
}
