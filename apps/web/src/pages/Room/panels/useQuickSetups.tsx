import { useEffect, useMemo, useState } from 'react'
import { Button } from '../../../components/Button'
import { Modal } from '../../../components/Modal'
import { Icon } from '../../../components/Icon'
import { TooltipButton } from '../../../components/Tooltip'
import { TOOL_DISPLAY } from '../../../components/FloatingToolPanel/tools'
import { useT } from '../../../i18n'
import { useSettingsStore } from '../../../stores/settingsStore'
import { useRoomStore } from '../../../stores/roomStore'
import { notifyWarning } from '../../../stores/noticeStore'
import { TOOL_SCHEMAS } from '../../../lib/tools/toolSchemas'
import { rememberSlider } from './sliderFlight'
import { sliderSnapshot, sliderTarget, annotationSetup, isAnnotation, reorder, sameShortcut, type Shortcut, parseSetups, SETUP_KEY, type QuickSetup } from '../tools/quickSetups'
import { rgbToHex } from '../../../lib/browser/color'
import type { ColorFlyoutContent } from '../../../components/ColorFlyout'
import styles from './QuickSetups.module.css'
import room from '../Room.module.css'

export const faces = {
  ...TOOL_DISPLAY,
  annotateText: { icon: 'text_fields', labelKey: 'tool.annotateText' },
  annotatePen: { icon: 'draw', labelKey: 'tool.annotatePen' },
  annotateEraser: { icon: 'ink_eraser', labelKey: 'tool.annotateEraser' },
} as const

function read() {
  try { return parseSetups(localStorage.getItem(SETUP_KEY)) }
  catch { return [] }
}

export function useQuickSetups(annotations: boolean, color: Pick<ColorFlyoutContent, 'value' | 'onChange'>, uiHidden: boolean, applySetup: (setup: QuickSetup) => void) {
  const t = useT()
  const [all, setAll] = useState(read)
  const [editing, setEditing] = useState<Shortcut | null>(null)
  const tool = useRoomStore(s => s.tool)
  const values = useRoomStore(s => s.toolSettings[tool])
  const visibility = useSettingsStore(s => s.quickActions)
  const actionsEnabled = visibility !== 'off'
  const dialVisible = uiHidden && values.nib === 'chisel' && typeof values.angle === 'number'
  const items = useMemo(() => all.filter(s => isAnnotation(s) === annotations).sort((a, b) => a.slot - b.slot), [all, annotations])
  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (!event.key || event.key === SETUP_KEY) { setAll(read()); setEditing(null) }
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])
  function save(next: Shortcut[]) {
    try { localStorage.setItem(SETUP_KEY, JSON.stringify(next)) }
    catch { notifyWarning(t('setup.storage')); return }
    setAll(next)
    setEditing(null)
  }
  function nextSlot() {
    let slot = 0
    for (const item of items) {
      if (item.slot !== slot) break
      slot++
    }
    return slot
  }
  const alreadySaved = (next: Shortcut) => items.some(item => sameShortcut(item, next))
  function addSlider(key: string, slider: HTMLElement) {
    const item = sliderSnapshot(tool, key, values, nextSlot())
    if (!item || isAnnotation(item) !== annotations || alreadySaved(item)) return
    rememberSlider(item, slider)
    save([...all, item])
  }
  function add(rgb?: [number, number, number]) {
    const slot = nextSlot()
    const item: Shortcut = rgb ? { tool: 'color', annotations, slot, values: { color: rgb } } : { tool, values: structuredClone(values), slot }
    if (!alreadySaved(item)) save([...all, item])
  }
  function remove(item: Shortcut) { save(all.filter(s => s !== item)) }
  function replace(item: Shortcut) {
    const next = item.tool === 'slider' ? sliderSnapshot(tool, item.key, values, item.slot)
      : item.tool === 'color' ? { ...item, values: { color: color.value } }
      : { ...item, tool, values: structuredClone(values) }
    if (next && alreadySaved(next)) return setEditing(null)
    if (next) save(all.map(s => s === item ? next : s))
  }
  const enabled = annotationSetup(tool) === annotations && tool !== 'grid'
  function apply(item: Shortcut) {
    if (item.tool === 'color') return color.onChange(item.values.color)
    if (item.tool !== 'slider') return applySetup(item)
    if (sliderTarget(item, tool, values)) useRoomStore.getState().setToolSetting(tool, item.key, item.values.value)
  }
  const canReplace = (item: Shortcut) => item.tool === 'slider'
    ? sliderTarget(item, tool, values) : item.tool === 'color' || enabled
  return {
    items, edit: setEditing, currentColor: color.value, canReplace, apply,
    showRail: visibility === 'everywhere',
    showArc: actionsEnabled && !dialVisible,
    addSlider: actionsEnabled ? addSlider : undefined,
    addColor: actionsEnabled ? add : undefined,
    replace, remove,
    move: (from: number, to: number, order?: number[]) =>
      save([...all.filter(s => isAnnotation(s) !== annotations), ...reorder(items, from, to, order)]),
    addButton: actionsEnabled && <TooltipButton className={room.toolIconBtn} title={t('setup.add')} aria-label={t('setup.add')}
      disabled={!enabled} onClick={() => add()}><Icon name="add" /></TooltipButton>,
    dialog: editing && <Modal size="sm" title={editing.tool === 'slider'
      ? t(TOOL_SCHEMAS[editing.source][editing.key].nameKey) + ' · ' + editing.values.text
      : editing.tool === 'color' ? rgbToHex(editing.values.color) : t(faces[editing.tool].labelKey) + ' ' + (editing.slot + 1)}
      onClose={() => setEditing(null)}>
      <div className={styles.actions}>
        <Button variant="secondary" disabled={!canReplace(editing)}
          onClick={() => replace(editing)}>
          {t('setup.replace')}
        </Button>
        <Button variant="danger" onClick={() => remove(editing)}>{t('common.delete')}</Button>
      </div>
    </Modal>,
  }
}
