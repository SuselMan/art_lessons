import { useMemo, useEffect, useState, type CSSProperties, type RefObject } from 'react'
import { Icon } from '../../../components/Icon'
import { TooltipButton } from '../../../components/Tooltip'
import { measureFloatingPanelCenter, type PanelPosition } from '../../../components/FloatingToolPanel/panelPosition'
import { rgbToHex } from '../../../lib/browser/color'
import { useLongPress } from '../../../lib/input/useLongPress'
import { useT } from '../../../i18n'
import { useRoomStore } from '../../../stores/roomStore'
import { setupOffset, setupPreview, type QuickSetup } from '../tools/quickSetups'
import styles from './QuickSetups.module.css'
import { faces, type useQuickSetups } from './useQuickSetups'

type Actions = Pick<ReturnType<typeof useQuickSetups>, 'apply' | 'edit'> & { collapsed?: boolean }
function SetupButton({ item, apply, edit, offset, collapsed }: Actions & { item: QuickSetup; offset?: PanelPosition }) {
  const t = useT()
  const face = faces[item.tool]
  const number = item.slot + 1
  const label = t(face.labelKey) + ' ' + number
  const current = useRoomStore(s => s.tool === item.tool ? s.toolSettings[item.tool] : null)
  const active = useMemo(() => !!current && Object.entries(item.values).every(([key, value]) =>
    current[key] === value || (Array.isArray(value) && JSON.stringify(current[key]) === JSON.stringify(value))
  ), [current, item])
  const press = useLongPress({ onLongPress: () => edit(item) })
  const preview = setupPreview(item)
  const size = preview?.size
  const description = size ? size + (item.tool === 'liner' ? ' mm' : ' px') : undefined
  return <TooltipButton inert={collapsed} className={styles.setup} data-arc={offset && (offset.x < 0 ? 'left' : 'right')}
    data-swatch-left={offset && (offset.x < 0) !== (offset.y < 0)}
    style={offset && { '--x': offset.x + 'px', '--y': offset.y + 'px' } as CSSProperties}
    aria-label={label} aria-pressed={active} holdTooltip={false}
    tooltipPlacement={offset && offset.x < 0 ? 'left' : 'right'}
    aria-description={description} title={description ? label + ' · ' + description : label}
    {...press} onClick={() => apply(item)}
    onContextMenu={event => { event.preventDefault(); edit(item) }}
    onKeyDown={event => { if (event.key === 'F2') { event.preventDefault(); edit(item) } }}>
    <Icon name={face.icon} />
    {preview && (preview.fill || preview.stroke) && <span className={styles.swatch} aria-hidden="true">
      <span className={styles.paint} style={{
        backgroundColor: preview.fill ? rgbToHex(preview.fill) : 'transparent',
        border: preview.stroke ? '2px solid ' + rgbToHex(preview.stroke) : undefined,
        opacity: preview.opacity,
      }} />
    </span>}
    {size && <span className={styles.size} aria-hidden="true">{size}</span>}
  </TooltipButton>
}

interface Props extends Actions {
  items: QuickSetup[]
  panel?: { position: PanelPosition | null; containerRef: RefObject<HTMLElement | null> }
}
export function QuickSetups({ items, apply, edit, panel, collapsed }: Props) {
  const [bounds, setBounds] = useState<{ x: number; y: number; width: number; height: number }>()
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
  if (!items.length || (panel && !bounds)) return null
  const buttons = items.map(item => <SetupButton key={item.slot} collapsed={collapsed} item={item} apply={apply} edit={edit}
    offset={panel && bounds ? setupOffset(item.slot, bounds.x, bounds.y, bounds.width, bounds.height) : undefined} />)
  return panel ? <>{buttons}</> : <div className={styles.list}>{buttons}</div>
}
