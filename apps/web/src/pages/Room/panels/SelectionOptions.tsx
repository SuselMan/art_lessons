import { useState } from 'react'
import { Button } from '../../../components/Button'
import { Icon } from '../../../components/Icon'
import { Modal } from '../../../components/Modal'
import { SettingField } from '../../../components/SettingField'
import { rectangleSelection } from '../../../engine/src/raster/selectionMask'
import { useT } from '../../../i18n'
import { TOOL_SCHEMAS, type SettingDescriptor, type ToolSettingsValue } from '../../../lib/tools/toolSchemas'
import { useRoomStore } from '../../../stores/roomStore'
import { combine, offsetSelection } from '../gestures/selectionBoolean'
import roomStyles from '../Room.module.css'
import styles from './SheetDialog.module.css'

const range = (nameKey: SettingDescriptor['nameKey'], min: number): SettingDescriptor => ({
  nameKey, valueType: { kind: 'numberRange', min, max: 64, step: 1, format: v => v + 'px' },
  uiControls: ['slider', 'input'], quickAccess: false, default: 0,
})
const fields: Record<string, SettingDescriptor> = {
  invert: { nameKey: 'tool.selection.invert', valueType: { kind: 'boolean' },
    uiControls: ['toggle'], quickAccess: false, default: false },
  offset: range('tool.selection.offset', -64),
  feather: range('tool.selection.feather', 0),
}
const wandKeys = ['contiguous', 'gapClose', 'antiAlias', 'sampleVisible']

export function SelectionOptions() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const title = t('tool.selection.options')
  return <>
    <button className={roomStyles.toolIconBtn} title={title} aria-label={title} onClick={() => setOpen(true)}>
      <Icon name="tune" />
    </button>
    {open && <OptionsDialog close={() => setOpen(false)} />}
  </>
}

function OptionsDialog({ close }: { close: () => void }) {
  const t = useT()
  const selection = useRoomStore(s => s.selection)
  const room = useRoomStore(s => s.room)!
  const [draft, setDraft] = useState<ToolSettingsValue>(() => ({
    ...useRoomStore.getState().toolSettings.selection, offset: 0, feather: selection?.feather ?? 0, invert: false,
  }))
  const magic = draft.shape === 'wand'
  function apply() {
    const state = useRoomStore.getState()
    if (magic) for (const key of wandKeys) {
      if (state.toolSettings.selection[key] !== draft[key]) state.setToolSetting('selection', key, draft[key])
    }
    if (selection && (draft.invert || draft.offset || draft.feather !== (selection.feather ?? 0))) {
      const sheet = state.layerState.sheet
      const page = rectangleSelection(0, 0, sheet?.w ?? room.width, sheet?.h ?? room.height)
      let result = draft.invert ? combine(page, selection, 'subtract') : selection
      if (result && draft.offset) {
        result = offsetSelection(result, Number(draft.offset))
        if (!room.infinite) result = combine(page, result, 'intersect')
      }
      state.setSelection(result ? { points: result.points, feather: Number(draft.feather) } : null)
    }
    close()
  }
  function field(key: string) {
    const descriptor = fields[key] ?? TOOL_SCHEMAS.selection[key]
    if (descriptor.visibleWhen && !descriptor.visibleWhen(draft)) return null
    return <SettingField key={key} descriptor={descriptor} layout="panel" value={draft[key]}
      onChange={value => setDraft(prev => ({ ...prev, [key]: value }))} />
  }
  return <Modal title={t('tool.selection.options')} size="sm" onClose={close}>
    <div className={styles.body}>
      {magic && <>
        {wandKeys.map(field)}
        <p className={styles.hint}>{t('tool.selection.drag')}</p>
      </>}
      {selection && <>
        {room.infinite ? <p className={styles.hint}>{t('tool.selection.finite')}</p> : field('invert')}
        {field('offset')}
        {field('feather')}
      </>}
      <div className={styles.actions}>
        <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
        <Button variant="primary" onClick={apply}>{t('common.done')}</Button>
      </div>
    </div>
  </Modal>
}
