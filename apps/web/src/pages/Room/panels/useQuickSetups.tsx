import { useEffect, useState } from 'react'
import { Button } from '../../../components/Button'
import { Modal } from '../../../components/Modal'
import { TextInput } from '../../../components/TextInput'
import { Icon } from '../../../components/Icon'
import { TooltipButton } from '../../../components/Tooltip'
import { TOOL_DISPLAY } from '../../../components/FloatingToolPanel/tools'
import { useT } from '../../../i18n'
import { useRoomStore } from '../../../stores/roomStore'
import { notifyWarning } from '../../../stores/noticeStore'
import { annotationSetup, parseSetups, SETUP_COUNT, SETUP_KEY, type QuickSetup } from '../tools/quickSetups'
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

export function useQuickSetups(annotations: boolean, apply: (setup: QuickSetup) => void) {
  const t = useT()
  const [all, setAll] = useState(read)
  const [editing, setEditing] = useState<QuickSetup | null>(null)
  const tool = useRoomStore(s => s.tool)
  const values = useRoomStore(s => s.toolSettings[tool])
  const items = all.filter(s => annotationSetup(s.tool) === annotations).sort((a, b) => a.slot - b.slot)
  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (!event.key || event.key === SETUP_KEY) { setAll(read()); setEditing(null) }
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])
  function save(next: QuickSetup[]) {
    try { localStorage.setItem(SETUP_KEY, JSON.stringify(next)) }
    catch { notifyWarning(t('setup.storage')); return }
    setAll(next)
    setEditing(null)
  }
  function add() {
    const slot = Array.from({ length: SETUP_COUNT }, (_, i) => i).find(i => !items.some(s => s.slot === i))
    if (slot === undefined) { notifyWarning(t('setup.full')); return }
    save([...all, { tool, values: structuredClone(values), slot, name: '' }])
  }
  const enabled = annotationSetup(tool) === annotations && tool !== 'grid'
  return {
    items, apply, edit: setEditing,
    addButton: <TooltipButton className={room.toolIconBtn} title={t('setup.add')} aria-label={t('setup.add')}
      disabled={!enabled} onClick={add}><Icon name="add" /></TooltipButton>,
    dialog: editing && <Modal size="sm" title={t(faces[editing.tool].labelKey) + ' ' + (editing.slot + 1)}
      onClose={() => setEditing(null)}>
      <form className={styles.form} onSubmit={event => {
        event.preventDefault()
        const name = String(new FormData(event.currentTarget).get('name')).trim()
        save(all.map(s => s === editing ? { ...s, name } : s))
      }}>
        <TextInput name="name" label={t('setup.name')} maxLength={40} defaultValue={editing.name} />
        <Button type="submit">{t('common.save')}</Button>
        <Button variant="secondary" disabled={!enabled}
          onClick={() => save(all.map(s => s === editing ? { ...s, tool, values: structuredClone(values) } : s))}>
          {t('setup.replace')}
        </Button>
        <Button variant="danger" onClick={() => save(all.filter(s => s !== editing))}>{t('common.delete')}</Button>
      </form>
    </Modal>,
  }
}
