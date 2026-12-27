import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { validLayerText, type LayerText, type TextStyle } from '@grafetto/shared'
import { ColorFlyout, type ColorFlyoutContent } from '../../../components/ColorFlyout'
import { Disclosure } from '../../../components/Disclosure'
import { ColorWell } from '../../../components/ColorWell'
import { PaletteSwatches } from '../../../components/PaletteBar'
import { hexToRgb, rgbToHex } from '../../../lib/browser/color'
import { caretAt, textAt } from './textHit'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/Icon'
import { newLayerId } from '../../../components/LayerPanel/newLayerId'
import { useT } from '../../../i18n'
import { isLayerLocked } from '../../../lib/layers/layers'
import { useRoomStore } from '../../../stores/roomStore'
import { sheetPoint, useExitTool, type LayerToolProps } from './LayerTool'
import { FontPicker } from './FontPicker'
import { OptionGroup } from '../../../components/OptionGroup'
import { Switch } from '../../../components/Switch'
import { applyMatrix, invertMatrix } from '../../../lib/transform/transformMath'
import { faceInfo, faceKey, fontCSS, formatRange, replaceValue, runsOf, selectedRuns, emptyRange } from './textRuns'
import { readSelection, restoreSelection, syncContent } from './textContent'
import { paintText } from './textLayout'
import { fontFaces, faceName, fontLabel, rememberFont, resolveFont } from './textFonts'
import styles from './LayerTool.module.css'

// Same bound as validLayerText, independent of the current sheet.
const MAX_TEXT_WIDTH = 8192

// Like recent fonts, only remember committed choices for this session.
let recentTextColors: string[] = []

export function TextTool({ onTapState, uiHidden, colorContent, engine, dispatch, close, owner, create, defaults, finishRef, captureReview, editor, vp, transform, hand, hideOriginal }: LayerToolProps & {
  onTapState: (state: 'idle' | 'editing' | 'picking') => void
  uiHidden: boolean
  colorContent: ColorFlyoutContent
  create: boolean
  defaults: React.RefObject<LayerText | null>
  finishRef: React.RefObject<(() => Promise<boolean>) | null>
  captureReview: () => () => number | undefined
  transform: string
  hideOriginal: (id?: string) => void
}) {
  const t = useT()
  const state = useRoomStore(s => s.layerState)
  const room = useRoomStore(s => s.room)!
  const [initial, setInitial] = useState(state)
  const width = state.sheet?.w ?? room.width
  const height = state.sheet?.h ?? room.height
  const original = initial.items[initial.activeId]
  const [editing, setEditing] = useState(!create && original?.kind === 'layer' && !!original.textOnly && !!original.text)
  const [placed, setPlaced] = useState(editing)
  const [preset] = useState<LayerText>(() => defaults.current ?? {
    value: '', x: 0, y: 0, color: '#262332',
    size: Math.max(6, Math.min(256, Math.round(width / 12))), font: 'PT Sans', direction: 'auto',
  })
  const [text, setText] = useState<LayerText>(() => editing && original?.kind === 'layer' && original.text || preset)
  useLayoutEffect(() => {
    if (!editing && validLayerText(text)) {
      defaults.current = { ...text, value: '', x: 0, y: 0, width: undefined, runs: undefined, matrix: undefined }
    }
  }, [text, editing, defaults])
  const tap = useRef<{ x: number; y: number } | null>(null)
  const start = useRef<{ x: number; y: number; pointer: number } | null>(null)
  const [preview, setPreview] = useState<Pick<LayerText, 'x' | 'y' | 'width'> | null>(null)
  const input = useRef<HTMLDivElement>(null)
  const composing = useRef(false)
  const [imeActive, setImeActive] = useState(false)
  const [range, setRange] = useState(emptyRange)
  const selection = useRef(emptyRange)
  function select(next: typeof range) {
    selection.current = next
    setRange(prev => prev.start === next.start && prev.end === next.end && prev.backward === next.backward ? prev : next)
  }
  useEffect(() => {
    function track() {
      const el = input.current
      if (!el || document.activeElement !== el || composing.current) return
      const next = readSelection(el)
      if (next) select(next)
    }
    document.addEventListener('selectionchange', track)
    return () => document.removeEventListener('selectionchange', track)
  }, [])
  function updateValue(el: HTMLElement) {
    // A lone BR is the browser's caret holder after deleting the last character.
    const empty = !el.textContent && el.querySelectorAll('br').length === 1
    const value = empty ? '' : el.innerText.replace(/\r/g, '').slice(0, 2048).replace(/[\uD800-\uDBFF]$/, '')
    const caret = Math.min(value.length, readSelection(el)?.end ?? value.length)
    const next = replaceValue(text, value, caret, selection.current)
    select({ start: caret, end: caret })
    setFailed(false)
    setText(next)
  }
  const selected = selectedRuns(text, range)
  const active = selected[0] ?? text
  const [picking, setPicking] = useState<'font' | 'color' | null>(null)
  useEffect(() => { setPicking(current => current === 'color' ? null : current) }, [uiHidden])
  const [rgb, setRgb] = useState(() => hexToRgb(text.color))
  useLayoutEffect(() => {
    setRgb(prev => rgbToHex(prev).toLowerCase() === active.color.toLowerCase() ? prev : hexToRgb(active.color))
  }, [active.color])
  function format(change: (style: TextStyle) => Partial<TextStyle>) {
    setText(prev => formatRange(prev, range, change))
  }
  function chooseColor(next: typeof rgb) {
    setRgb(next)
    format(() => ({ color: rgbToHex(next) }))
  }
  const colorWell = useRef<HTMLButtonElement>(null)
  const [revision, retry] = useState(0)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [error, setError] = useState(false)
  const [resolved, setResolved] = useState<{ id: string; families: Map<string, string> }>()
  const font = active.font ?? ''
  const { faces, face } = faceInfo(active)
  const bold = selected.every(r => faceInfo(r).bold)
  const italic = selected.every(r => faceInfo(r).italic)
  const key = JSON.stringify([...new Set(runsOf(text).map(faceKey))].sort())
  const families = resolved?.id === key && !error ? resolved.families : undefined
  const family = families?.get(faceKey(active))
  const base = fontCSS(text, families?.get(faceKey(text)) ?? 'sans-serif')
  const direction = text.direction ?? 'ltr'
  const leading = Math.max(.5, Math.min(4, (text.lineHeight || 125) / 100))
  const spacing = Math.max(-100, Math.min(500, text.tracking || 0))
  const [advanced, setAdvanced] = useState(false)
  const offset = useRef<{ x: number; y: number; pointer: number; resize: boolean; width?: number } | undefined>(undefined)
  useExitTool(() => { if (picking) setPicking(null); else if (!saving) { if (placed) reset(); else close() } })
  useEffect(() => {
    let disposed = false
    setError(false)
    const keys: string[] = JSON.parse(key)
    if (keys.length > 32) { setError(true); return }
    void Promise.all(keys.map(async id => {
      const [font, face] = JSON.parse(id) as [string, string]
      if (!fontFaces(font).includes(face)) throw Error()
      const name = await resolveFont(font, face)
      const css = fontCSS({ font, face, size: 24, color: '' }, name)
      await document.fonts.load([css.fontStyle, css.fontWeight, css.fontSize, name].join(' '), input.current?.textContent || 'Aa')
      return [id, name] as const
    })).then(entries => {
      if (!disposed) setResolved({ id: key, families: new Map(entries) })
    }).catch(() => { if (!disposed) setError(true) })
    return () => { disposed = true }
  }, [key, revision])
  const ready = !!families
  useEffect(() => {
    if (ready && editing && original) hideOriginal(original?.id)
    return () => hideOriginal()
  }, [ready, editing, original, hideOriginal])
  const m = text.matrix
  const matrixCSS = m ? ' matrix3d(' + [m[0],m[1],0,m[2],m[3],m[4],0,m[5],0,0,1,0,m[6],m[7],0,m[8]].join(',') + ')' : ''
  function place(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'touch' && offset.current?.pointer !== e.pointerId &&
      !(e.type === 'pointerdown' && (e.target as Element).closest('[data-text-handle]'))) return
    if (!e.isPrimary || hand || saving) { offset.current = undefined; return }
    const point = sheetPoint(e, vp, width, height)
    if (picking) {
      if (e.type === 'pointerdown') { e.preventDefault(); setPicking(null) }
      return
    }
    if (e.type === 'pointerdown' && e.target === e.currentTarget && e.button === 0) {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      start.current = { ...point, pointer: e.pointerId }
      return
    }
    const down = start.current
    if (down?.pointer === e.pointerId) {
      const inside = down.x >= 0 && down.y >= 0 && down.x < width && down.y < height
      const dragged = Math.abs(point.x - down.x) * vp.zoom >= 6
      const x = dragged ? Math.max(down.x - MAX_TEXT_WIDTH, Math.min(down.x, point.x)) : down.x
      const y = Math.max(0, Math.min(height - 1, down.y, dragged ? point.y : down.y))
      const draft = { ...text, x, y, width: dragged ? Math.min(MAX_TEXT_WIDTH, Math.max(1, Math.abs(point.x - down.x))) : undefined }
      if (e.type === 'pointermove') {
        if (!placed && inside) setPreview(dragged ? draft : null)
        return
      }
      start.current = null
      setPreview(null)
      if (placed) { void finish().then(ok => { if (ok) close() }); return }
      if (!inside) return
      const store = useRoomStore.getState()
      const hit = !dragged && textAt(state, store.soloIds, owner, down, width, vp.zoom)
      if (hit && hit.text) {
        const activeId = hit.id
        store.setLayerStateLocal(prev => ({ ...prev, activeId, selectedIds: [] }))
        setInitial({ ...state, activeId })
        setEditing(true)
        setText(hit.text)
        tap.current = { x: e.clientX, y: e.clientY }
      } else {
        setInitial(state)
        setText(draft)
      }
      setPlaced(true)
      return
    }
    if (!placed) return
    const inverse = m && invertMatrix(m)
    const local = inverse ? applyMatrix(inverse, point.x, point.y) : point
    const p = { x: Math.round(local.x), y: Math.round(local.y) }
    if (e.type === 'pointerdown') {
      if (input.current?.contains(e.target as Node) || e.button !== 0) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      const resize = (e.target as Element).closest('[data-resize]') !== null
      offset.current = { pointer: e.pointerId, width: intrinsic ? undefined : boxWidth, resize,
        x: p.x - text.x - (resize ? Math.round(boxWidth) : 0), y: p.y - text.y }
      input.current?.focus({ preventScroll: true })
      if (resize) return
    }
    if (offset.current?.pointer !== e.pointerId || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    if (offset.current.resize) {
      setText({ ...text, width: Math.min(MAX_TEXT_WIDTH, Math.max(size, p.x - text.x - offset.current.x)) })
      return
    }
    const drag = offset.current
    const minWidth = Math.ceil(drag.width ?? boxWidth)
    const x = Math.max(1 - minWidth, Math.min(width - 1, p.x - drag.x))
    const y = Math.max(1 - Math.min(8192, boxHeight), Math.min(height - 1, p.y - drag.y))
    if (x !== text.x || y !== text.y) setText({ ...text, x, y, width: drag.width })
  }
  function changed() {
    const current = useRoomStore.getState().layerState
    const item = current.items[initial.activeId]
    return placed && (current.sheet?.w !== initial.sheet?.w || current.sheet?.h !== initial.sheet?.h ||
      (editing && (item?.kind !== 'layer' || !item.textOnly || isLayerLocked(current, initial.activeId, owner) ||
        JSON.stringify(item.text) !== JSON.stringify(original.kind === 'layer' && original.text))))
  }
  const [boxHeight, setBoxHeight] = useState(0)
  const size = Math.max(6, Math.min(1024, text.size || 16))
  const [naturalWidth, setNaturalWidth] = useState(0)
  // Left-aligned point labels grow with the text. Keep the original alignment
  // area for centered, right-aligned and bidirectional paragraphs.
  const intrinsic = !text.width && (text.align === 'left' || (!text.align &&
    (direction === 'ltr' || (direction === 'auto' && !/[\u0590-\u08ff\ufb1d-\ufeff]/u.test(text.value)))))
  useLayoutEffect(() => {
    const el = input.current
    if (!el || !intrinsic) return
    const measure = () => setNaturalWidth(parseFloat(getComputedStyle(el).width))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [intrinsic, placed])
  const boxWidth = text.width ?? (intrinsic ? Math.max(size, naturalWidth) : Math.min(MAX_TEXT_WIDTH, Math.max(size, width - text.x)))
  useLayoutEffect(() => {
    const el = input.current
    if (!el || !families || composing.current) return
    syncContent(el, text, families, selection.current)
    el.style.height = '0px'
    const h = Math.max(Math.ceil(size * leading), el.scrollHeight)
    el.style.height = h + 'px'
    el.scrollTop = 0
    setBoxHeight(h)
  }, [text, families, boxWidth, size, leading, spacing, direction, intrinsic, width])
  useLayoutEffect(() => {
    const el = input.current
    if (!families || picking || !el) return
    el.focus({ preventScroll: true })
    const at = tap.current && caretAt(el, tap.current.x, tap.current.y)
    tap.current = null
    if (at) select(at)
    restoreSelection(el, selection.current)
  }, [families, picking, placed])
  function reset() {
    composing.current = false
    setImeActive(false)
    setPlaced(false)
    setEditing(false)
    setFailed(false)
    setPicking(null)
    select(emptyRange)
    setText(defaults.current ?? preset)
    tap.current = null
  }
  async function finish(): Promise<boolean> {
    if (saving) return false
    if (composing.current) {
      // Blur commits the keyboard's pending word. Save from the render
      // containing compositionend, never from this stale text snapshot.
      input.current?.blur()
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      if (composing.current || !finishRef.current) return false
      return finishRef.current()
    }
    if (!placed) return true
    if (editing && original?.kind === 'layer' && JSON.stringify(original.text) === JSON.stringify(text)) {
      reset()
      return true
    }
    if (changed()) return false
    if (!text.value.trim()) {
      if (editing) {
        const visibleSeq = captureReview()()
        if (visibleSeq === undefined || !dispatch({ type: 'layer_delete', layerIds: [original.id], visibleSeq })) {
          setFailed(true)
          return false
        }
      }
      reset()
      return true
    }
    return save()
  }
  useLayoutEffect(() => {
    finishRef.current = finish
    return () => { finishRef.current = null }
  })
  useLayoutEffect(() => {
    onTapState(picking ? 'picking' : placed ? 'editing' : 'idle')
    return () => onTapState('idle')
  }, [placed, picking, onTapState])
  const valid = families && family && faces.includes(face) && validLayerText(text) && !!text.value.trim() && text.x < width && text.y < height
  async function save() {
    if (!valid || saving || changed()) { setFailed(true); return false }
    setSaving(true)
    setFailed(false)
    try {
      const css = [base.fontStyle, base.fontWeight, base.fontSize, base.fontFamily].join(' ')
      await Promise.all([...families].map(([id, name]) => {
        const font = fontCSS(runsOf(text).find(run => faceKey(run) === id)!, name)
        return document.fonts.load([font.fontStyle, font.fontWeight, font.fontSize, name].join(' '), text.value)
      }))
      if (!input.current || changed()) return false
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')!
      paintText(ctx, input.current, text, css)
      const image = canvas.toDataURL()
      if (image === 'data:,') throw Error()
      await engine.preloadImage(image)
      if (!input.current || changed()) return false
      const layerId = editing ? initial.activeId : newLayerId()
      if (!editing && !dispatch({ type: 'layer_add', textOnly: true, layerId, name: t('room.textLayer') })) throw Error()
      if (!dispatch({ type: 'image_import', text, localTextPixels: !!m, layerId, image, width, height, x: 0, y: 0 })) throw Error()
      useRoomStore.getState().setLayerStateLocal(prev => ({ ...prev, activeId: layerId, selectedIds: [] }))
      rememberFont(font)
      recentTextColors = [...new Set([active.color, ...runsOf(text).map(r => r.color), ...recentTextColors])].slice(0, 5)
      reset()
      return true
    } catch { setFailed(true); return false } finally { setSaving(false) }
  }
  return <>
    <div className={styles.surface} style={{ pointerEvents: hand ? 'none' : undefined, cursor: 'text' }}
      onPointerDown={place} onPointerMove={place} onPointerUp={place}
      onLostPointerCapture={() => { offset.current = undefined; start.current = null; setPreview(null) }}>
      <div data-text-sheet className={styles.world} style={{ transform: transform + matrixCSS, width, height }}>
        {preview && <div className={styles.preview} style={{ left: preview.x, top: preview.y,
          width: preview.width, height: size * leading, outlineWidth: 1.5 / vp.zoom }} />}
        {placed && <><div style={{ position: 'absolute', inset: 0, overflow: 'clip' }}>
        <div ref={input} dir={direction} role="textbox" aria-multiline="true" data-placeholder={!text.value && !imeActive ? t('room.enterText') : undefined}
          className={styles.input} aria-label={t('room.textLayer')} contentEditable={!saving && family ? 'plaintext-only' : false}
          style={{ left: text.x, top: text.y, color: text.color, ...base, lineHeight: leading, letterSpacing: spacing,
            fontKerning: text.kerning === false ? 'none' : 'auto', textAlign: text.align ?? 'start',
            unicodeBidi: direction === 'auto' ? 'plaintext' : 'isolate',
            width: intrinsic ? 'max-content' : boxWidth,
            minWidth: intrinsic ? size * (text.value || imeActive ? 1 : 6) : undefined,
            maxWidth: intrinsic ? MAX_TEXT_WIDTH : undefined, whiteSpace: text.width ? 'pre-wrap' : 'pre', overflowWrap: 'anywhere', outline: 'none', visibility: families ? 'visible' : 'hidden', pointerEvents: hand ? 'none' : 'auto' }}
          onCompositionStart={() => { composing.current = true; setImeActive(true) }}
          onCompositionEnd={e => { composing.current = false; setImeActive(false); updateValue(e.currentTarget) }}
          onInput={e => { if (!composing.current) updateValue(e.currentTarget) }}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) { e.preventDefault(); void finish() } }} />
        </div>
        {families && <div className={styles.preview} style={{ left: text.x, top: text.y,
          width: boxWidth, height: boxHeight, outlineWidth: 1.5 / vp.zoom }} />}
        {family && <button data-text-handle className={styles.move} aria-label={t('room.moveText')}
          style={{ left: text.x, top: text.y,
            transformOrigin: 'bottom left',
            transform: `translateY(-100%) scale(${1 / vp.zoom}) translateY(-6px)`,
            pointerEvents: hand ? 'none' : 'auto' }}><Icon name="drag_indicator" /></button>}
        {family && <button data-text-handle className={styles.resize} data-resize aria-label={t('room.sheetWidth')}
          style={{ left: text.x + boxWidth, top: text.y + boxHeight / 2, transformOrigin: 'left center', transform: 'translateY(-50%) scale(' + 1 / vp.zoom + ')',
            pointerEvents: hand ? 'none' : 'auto' }} />}
        </>}
      </div>
    </div>
    {createPortal(<aside style={{ visibility: uiHidden ? 'hidden' : undefined }} className={styles.panel} aria-label={t('room.textLayer')}>
      <ColorFlyout {...colorContent} open={picking === 'color'} placement="left" dismissOnTouch
        anchorRef={colorWell} pair={undefined} value={rgb} onChange={chooseColor} onDismiss={() => setPicking(null)}>
        {recentTextColors.length > 0 && <div className={styles.recent}>
          <span>{t('room.recentColors')}</span>
          <PaletteSwatches palette={recentTextColors} value={rgb} onSelect={chooseColor} />
        </div>}
      </ColorFlyout>
      {picking === 'font' ? <FontPicker direction={direction} font={font} value={text.value} close={() => setPicking(null)}
        choose={id => {
          setError(false)
          format(prev => ({ font: id, face: id === prev.font ? prev.face : undefined }))
          retry(n => n + 1)
          setPicking(null)
        }} /> : <>
        <strong>{editing ? t('room.editText') : t('room.shortText')}</strong>
        <button className={styles.font} aria-label={t('room.fontFamily')} disabled={saving} onClick={() => setPicking('font')}>
          <span style={{ fontFamily: family }}>{font ? fontLabel(font) : t('room.systemFont')}</span>
          <Icon name="expand_more" />
        </button>
        {faces.some(f => !['400', '400i', '700', '700i'].includes(f)) && <select aria-label={t('room.face')} disabled={saving} value={face}
          onChange={e => {
            const face = e.target.value
            format(r => faceInfo(r).faces.includes(face) ? { face } : {})
          }}>
          {faces.map(f => <option key={f} value={f}>{faceName(f)}</option>)}
        </select>}
        <div className={styles.row}>
          <label>{t('room.fontSize')}<input type="number" min={6} max={1024} disabled={saving} value={active.size || ''}
            onChange={e => { const size = Number(e.target.value); format(() => ({ size })) }} /></label>
          <label>{t('room.textColor')}<ColorWell ref={colorWell} expanded={picking === 'color'} label={t('room.textColor')} fill={rgb}
            onClick={() => { if (!saving) setPicking(picking === 'color' ? null : 'color') }} /></label>
        </div>
        <div className={styles.format}>
          <button disabled={saving || !selected.some(r => faceInfo(r).bold !== bold ? false : !!faceInfo(r).boldFace)} aria-pressed={bold} aria-label={t('room.bold')} title={t('room.bold')}
            onClick={() => format(r => { const info = faceInfo(r); return info.bold === bold && info.boldFace ? { face: info.boldFace } : {} })}><Icon name="format_bold" /></button>
          <button disabled={saving || !selected.some(r => faceInfo(r).italic !== italic ? false : !!faceInfo(r).italicFace)} aria-pressed={italic} aria-label={t('room.italic')} title={t('room.italic')}
            onClick={() => format(r => { const info = faceInfo(r); return info.italic === italic && info.italicFace ? { face: info.italicFace } : {} })}><Icon name="format_italic" /></button>
          {(['underline', 'strike'] as const).map(prop => <button key={prop} disabled={saving}
            aria-label={t(prop === 'underline' ? 'room.underline' : 'room.strike')}
            title={t(prop === 'underline' ? 'room.underline' : 'room.strike')} aria-pressed={selected.every(r => !!r[prop])}
            onClick={() => format(() => ({ [prop]: !selected.every(r => r[prop]) }))}>
            <Icon name={prop === 'underline' ? 'format_underlined' : 'format_strikethrough'} />
          </button>)}
        </div>
        <OptionGroup variant="segmented" iconOnly ariaLabel={t('room.alignment')} active={text.align ?? 'start'}
          allowEmpty onSelect={align => setText({ ...text, align: align === 'start' || align === text.align ? undefined : align })}
          options={[
            { id: 'left', icon: 'format_align_left', label: t('room.alignLeft'), disabled: saving },
            { id: 'center', icon: 'format_align_center', label: t('room.alignCenter'), disabled: saving },
            { id: 'right', icon: 'format_align_right', label: t('room.alignRight'), disabled: saving },
          ]} />
        <Disclosure label={t('room.typography')} expanded={advanced} onChange={setAdvanced}>
          <div className={styles.row}>
            <label>{t('room.leading')}<input type="number" min={50} max={400} disabled={saving}
              value={Number.isNaN(text.lineHeight) ? '' : text.lineHeight ?? 125} onChange={e => setText({ ...text, lineHeight: e.target.valueAsNumber })} /></label>
            <label>{t('room.tracking')}<input type="number" min={-100} max={500} step={0.1} disabled={saving}
              value={Number.isNaN(text.tracking) ? '' : text.tracking ?? 0} onChange={e => setText({ ...text, tracking: e.target.valueAsNumber })} /></label>
          </div>
          <Switch label={t('room.kerning')} checked={text.kerning !== false} disabled={saving}
            onChange={kerning => setText({ ...text, kerning })} />
          <div className={styles.direction}>{t('room.direction')}
            <OptionGroup variant="segmented" ariaLabel={t('room.direction')} active={direction}
              onSelect={direction => setText({ ...text, direction })}
              options={[{ id: 'auto', label: t('room.dirAuto'), disabled: saving },
                { id: 'ltr', label: 'LTR', disabled: saving }, { id: 'rtl', label: 'RTL', disabled: saving }]} />
          </div>
        </Disclosure>
        {(changed() || failed || error || !faces.includes(face) || !family) && <p className={styles.hint} role="status">{changed() ? t('room.textChanged') : failed ? t('room.textFailure') :
          error || !faces.includes(face) ? t('room.missingFont') : t('room.loadingFont')}</p>}
        {placed && (changed() || failed || error) && <Button variant="secondary" disabled={saving} onClick={reset}>{t('common.cancel')}</Button>}
      </>}
    </aside>, editor)}
  </>
}
