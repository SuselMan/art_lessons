import { useCallback, useRef, useMemo, useEffect, useState, type CSSProperties, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { OptionPreview } from '../../../components/OptionPicker/OptionPreview'
import { SliderPreview } from '../../../components/PrecisionSlider'
import { TOOL_SCHEMAS } from '../../../lib/tools/toolSchemas'
import { flySlider } from './sliderFlight'
import { scrollRail, useSetupRail } from './setupRail'
import { setupDrag } from './setupDrag'
import { Icon } from '../../../components/Icon'
import { TooltipButton } from '../../../components/Tooltip'
import { measureFloatingPanelCenter, type PanelPosition } from '../../../components/FloatingToolPanel/panelPosition'
import { rgbToHex } from '../../../lib/browser/color'
import { useLongPress } from '../../../lib/input/useLongPress'
import { useT } from '../../../i18n'
import { useRoomStore } from '../../../stores/roomStore'
import { FIRST_RING_SIZE, setupRings, setupPreview, type SetupBounds, type Shortcut } from '../tools/quickSetups'
import styles from './QuickSetups.module.css'
import { faces, type useQuickSetups } from './useQuickSetups'

type Actions = Pick<ReturnType<typeof useQuickSetups>, 'apply' | 'edit' | 'move' | 'remove' | 'replace' | 'currentColor' | 'canReplace'> & { collapsed?: boolean }
interface ButtonProps extends Actions {
  item: Shortcut
  offset?: PanelPosition
  order?: number[]
  shift?: PanelPosition
  sorting: boolean
  onTarget: (slot: number | null) => void
  offPage?: boolean
  onDrag: (slot: number | null) => void
  turnPage: (direction: number) => void
}

function SetupButton({ item, apply, edit, offset, collapsed, move, remove, replace, currentColor, canReplace: replaceAllowed,
  order, shift, sorting, onTarget, offPage, onDrag, turnPage }: ButtonProps) {
  const t = useT()
  const face = item.tool === 'color' || item.tool === 'slider' ? null : faces[item.tool]
  const hex = item.tool === 'color' ? rgbToHex(item.values.color) : undefined
  const slider = item.tool === 'slider' ? item : null
  const label = slider ? t(TOOL_SCHEMAS[slider.source][slider.key].nameKey) + ' · ' + slider.values.text
    : face ? t(face.labelKey) + ' ' + (item.slot + 1) : t('palette.selectColor', { color: hex! })
  const canReplace = replaceAllowed(item)
  const current = useRoomStore(s => slider || s.tool === item.tool ? s.toolSettings[s.tool] : null)
  const active = useMemo(() => slider ? canReplace && current?.[slider.key] === slider.values.value
    : hex ? hex === rgbToHex(currentColor) : !!current && Object.entries(item.values).every(([key, value]) =>
    current[key] === value || (Array.isArray(value) && JSON.stringify(current[key]) === JSON.stringify(value))
  ), [current, item, hex, currentColor, slider, canReplace])
  // The same vertical gesture scrolls before the hold and sorts afterwards.
  const pan = useRef<{ pointerId: number; y: number; suppressClick: boolean } | null>(null)
  const [drag, setDrag] = useState<ReturnType<typeof setupDrag>>(null)
  const press = useLongPress({ onLongPress: (element, down) => {
    if (!element.isConnected || element.inert) return
    const next = setupDrag(element, down)
    if (!next) return
    try { element.setPointerCapture(down.pointerId) } catch { return }
    pan.current = null
    onDrag(item.slot)
    setDrag(next)
  } })
  const dragging = !!drag
  useEffect(() => {
    if (!dragging) return
    const cancel = () => { setDrag(null); onDrag(null) }
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel() }
    window.addEventListener('keydown', escape, true)
    window.addEventListener('blur', cancel)
    window.addEventListener('resize', cancel)
    return () => {
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('resize', cancel)
    }
  }, [dragging, onDrag])
  const direction = drag?.direction
  useEffect(() => {
    if (!direction) return
    const timer = window.setTimeout(() => {
      turnPage(direction)
      setDrag(current => current && { ...current, direction: 0 })
    }, 500)
    return () => clearTimeout(timer)
  }, [direction, turnPage])
  const preview = item.tool === 'color' || item.tool === 'slider' ? null : setupPreview(item)
  const size = preview?.size
  const description = size ? size + (item.tool === 'liner' ? ' mm' : ' px') : undefined
  const content = <>
    {slider ? <>
      {slider.key === 'grade' ? (
        <span aria-hidden="true" className={styles.grade} ref={node => { if (node) flySlider(slider, node) }}>
          <OptionPreview shape="dot" option={{ value: slider.values.text, label: slider.values.text,
            image: TOOL_SCHEMAS[slider.source].grade.optionImages?.[slider.values.text] }} />
        </span>
      ) : <SliderPreview position={slider.values.position} onMount={node => flySlider(slider, node)} />}
      <span className={styles.size} data-slider-value aria-hidden="true">{slider.values.text}</span>
    </> : face ? <Icon name={face.icon} /> : <span className={styles.color} style={{ backgroundColor: hex }} />}
    {preview && (preview.fill || preview.stroke) && <span className={styles.swatch} aria-hidden="true"
      data-checker={!preview.fill || preview.opacity < 1}>
      <span className={styles.paint} style={{
        backgroundColor: preview.fill ? rgbToHex(preview.fill) : 'transparent',
        border: preview.stroke ? '2px solid ' + rgbToHex(preview.stroke) : undefined,
        opacity: preview.opacity,
      }} />
    </span>}
    {size && <span className={styles.size} aria-hidden="true">{size}</span>}
  </>
  return <>
    <TooltipButton data-setup-slot={item.slot} data-parameter={slider?.key} aria-disabled={slider && !canReplace || undefined} data-off-page={offPage} data-dragging={!!drag} inert={collapsed} className={styles.setup} data-arc={offset && (offset.x < 0 ? 'left' : 'right')}
      data-sorting={sorting || undefined}
      style={offset && { '--x': offset.x + 'px', '--y': offset.y + 'px',
        translate: shift && shift.x + 'px ' + shift.y + 'px' } as CSSProperties}
      aria-label={label} aria-pressed={active} holdTooltip={false}
      tooltipPlacement={offset && offset.x < 0 ? 'left' : 'right'}
      aria-description={description} title={description ? label + ' · ' + description : label}
      onPointerDown={event => {
        event.stopPropagation()
        if (!event.isPrimary || event.button !== 0) return
        const list = event.currentTarget.closest<HTMLElement>('[data-setup-list][data-loop]')
        pan.current = list ? { pointerId: event.pointerId, y: event.clientY, suppressClick: false } : null
        if (list) event.currentTarget.setPointerCapture(event.pointerId)
        press.onPointerDown(event)
      }}
      onPointerMove={event => {
        if (pan.current?.pointerId === event.pointerId && event.buttons) {
          const delta = event.clientY - pan.current.y
          if (Math.abs(delta) >= 10) pan.current.suppressClick = true
          const list = event.currentTarget.closest<HTMLElement>('[data-setup-list][data-loop]')
          if (list && pan.current.suppressClick) {
            scrollRail(list, -delta)
            pan.current.y = event.clientY
          }
        }
        if (drag?.pointerId !== event.pointerId) return
        const point = { x: event.clientX, y: event.clientY }
        const next = drag.preview(point)
        if (offset && next.target !== drag.target) onTarget(typeof next.target === 'number' ? next.target : null)
        setDrag({ ...drag, ...next })
      }}
      onLostPointerCapture={() => { if (drag) { setDrag(null); onDrag(null) } }}
      onPointerCancel={() => { pan.current = null; setDrag(null); onDrag(null) }}
      onPointerUp={event => {
        // After a swipe Chromium can deliver a touch release without a click.
        // Consume a stationary tap here and ignore any subsequent synthetic click.
        const tap = pan.current
        if (event.pointerType === 'touch' && tap?.pointerId === event.pointerId && !tap.suppressClick) {
          tap.suppressClick = true
          apply(item)
          return
        }
        if (drag?.pointerId !== event.pointerId) return
        const target = drag.hit({ x: event.clientX, y: event.clientY })
        setDrag(null)
        onDrag(null)
        if (target === 'delete') remove(item)
        if (target === 'replace' && canReplace) replace(item)
        if (typeof target === 'number' && target !== item.slot) move(item.slot, target, order)
      }}
      onClick={event => { if (!event.detail || !pan.current?.suppressClick) apply(item) }}
      onContextMenu={event => { event.preventDefault(); if (!drag && event.button === 2) edit(item) }}
      onKeyDown={event => { if (event.key === 'F2') { event.preventDefault(); edit(item) } }}>
      {offset ? content : <span className={styles.wheelFace}>{content}</span>}
    </TooltipButton>
    {drag && createPortal(<>
      {(['replace', 'delete'] as const).map(action => <div key={action} className={styles.zone}
        data-action={action} data-active={drag.target === action}
        aria-disabled={action === 'replace' && !canReplace}
        role="img" aria-label={t(action === 'replace' ? 'setup.replace' : 'common.delete')}
        style={{ left: drag.zones[action].x, top: drag.zones[action].y,
          width: drag.zones.radius * 2, height: drag.zones.radius * 2 }}>
        <Icon name={action === 'replace' ? 'swap_horiz' : 'delete'} />
      </div>)}
      <div aria-hidden="true" data-snap={typeof drag.target === 'number'} className={styles.setup + ' ' + styles.ghost}
        style={{ left: drag.point.x, top: drag.point.y }}>{content}</div>
    </>, document.body)}
  </>
}

interface Props extends Actions {
  items: Shortcut[]
  panel?: { position: PanelPosition | null; containerRef: RefObject<HTMLElement | null> }
}
export function QuickSetups({ items, panel, collapsed, ...actions }: Props) {
  const [bounds, setBounds] = useState<SetupBounds>()
  const rail = useSetupRail(items, !!panel)
  const ref = panel?.containerRef
  const position = panel?.position
  useEffect(() => {
    const container = ref?.current
    if (!container || !ref) return
    function measure() {
      if (!container || !ref) return
      const center = measureFloatingPanelCenter(position ?? null, ref)
      if (center) setBounds({ ...center, width: container.clientWidth, height: container.clientHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [ref, position])
  const t = useT()
  const [page, setPage] = useState(0)
  const [dragged, setDragged] = useState<number | null>(null)
  const [target, setTarget] = useState<number | null>(null)
  const onDrag = useCallback((slot: number | null) => {
    setDragged(slot)
    setTarget(null)
  }, [])
  const points = useMemo(() => bounds && setupRings(bounds, Math.max(items.length, FIRST_RING_SIZE)), [bounds, items.length])
  const paged = panel && points && items.length > points.length && points.length >= 3
  const capacity = paged ? points.length - 2 : Math.max(1, items.length)
  const last = Math.ceil(items.length / capacity) - 1
  const current = Math.max(0, Math.min(page, last))
  const turnPage = useCallback((direction: number) => setPage(p => Math.max(0, Math.min(p + direction, last))), [last])
  const previous = useRef(items)
  useEffect(() => {
    if (items.length > previous.current.length) {
      const known = new Set(previous.current.map(s => s.slot))
      const added = items.findIndex(s => !known.has(s.slot))
      if (added >= 0) setPage(Math.floor(added / capacity))
    } else setPage(current)
    previous.current = items
  }, [items, capacity, current])
  if (!items.length || (panel && !points)) return null
  const start = current * capacity
  const keepSlots = items[items.length - 1].slot < Math.min(FIRST_RING_SIZE, points?.length ?? 0)
  const positionOf = (item: Shortcut, index: number) => keepSlots ? item.slot : index % capacity
  const layout = items.map((item, index) => ({
    item, index, offset: panel && points ? points[positionOf(item, index)] : undefined,
  }))
  const order = panel ? undefined : items.map(item => item.slot)
  const source = layout.find(entry => entry.item.slot === dragged)
  const origin = source && source.index >= start && source.index < start + capacity ? source.offset : undefined
  // Keep the source mounted across page changes so it retains pointer capture.
  const buttons = layout.map(({ item, index, offset }) => {
    const offPage = index < start || index >= start + capacity
    if (offPage && dragged !== item.slot) return null
    // Keep the measured hit zones fixed while the target glides into the source slot.
    const shift = origin && offset && target === item.slot && dragged !== target
      ? { x: origin.x - offset.x, y: origin.y - offset.y } : undefined
    return <SetupButton key={item.slot} collapsed={collapsed} item={item} {...actions}
      order={order} offset={offset} offPage={offPage} onDrag={onDrag} turnPage={turnPage}
      shift={shift} sorting={!!panel && dragged !== null} onTarget={setTarget} />
  })
  if (!panel) return <div ref={rail} data-setup-list className={styles.list}>{buttons}</div>
  return <>{buttons}{paged && [-1, 1].map((direction, index) => {
    const point = points[capacity + index]
    const label = t(direction < 0 ? 'setup.previous' : 'setup.next')
    return <TooltipButton key={direction} data-setup-page={direction} inert={collapsed}
      className={styles.setup} data-arc={point.x < 0 ? 'left' : 'right'}
      style={{ '--x': point.x + 'px', '--y': point.y + 'px' } as CSSProperties}
      title={label} aria-label={label} disabled={direction < 0 ? current === 0 : current === last}
      onPointerDown={event => event.stopPropagation()} onClick={() => turnPage(direction)}>
      <Icon name={direction < 0 ? 'chevron_left' : 'chevron_right'} />
    </TooltipButton>
  })}</>
}
