import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../components/Button'
import { ColorFlyout, type ColorFlyoutContent } from '../../../components/ColorFlyout'
import { ColorWell } from '../../../components/ColorWell'
import { Modal } from '../../../components/Modal'
import { SettingField } from '../../../components/SettingField'
import { useT } from '../../../i18n'
import { TOOL_SCHEMAS, type ToolSettingsValue } from '../../../lib/tools/toolSchemas'
import { useRoomStore } from '../../../stores/roomStore'
import styles from './SheetDialog.module.css'

export function GridDialog({ close, colorContent }: { close: () => void; colorContent: ColorFlyoutContent }) {
  const t = useT()
  const [draft, setDraft] = useState<ToolSettingsValue>(() => ({ ...useRoomStore.getState().toolSettings.grid, show: true }))
  const [picking, setPicking] = useState(false)
  const well = useRef<HTMLButtonElement>(null)
  const color = draft.color as [number, number, number]

  // Preview only on this canvas. A dismissed draft never reaches stored preferences.
  useEffect(() => { useRoomStore.setState({ gridPreview: draft }) }, [draft])
  useEffect(() => () => { useRoomStore.setState({ gridPreview: null }) }, [])

  function apply() {
    useRoomStore.setState(state => ({
      toolSettings: { ...state.toolSettings, grid: draft }, gridPreview: null,
    }))
    close()
  }

  return (
    <Modal title={t('room.editGrid')} size="sm" onClose={close}>
      <div className={styles.body}>
        {(['cellWidth', 'cellHeight'] as const).map(key => (
          <SettingField key={key} descriptor={TOOL_SCHEMAS.grid[key]} layout="panel"
            value={draft[key]} onChange={value => setDraft(prev => ({ ...prev, [key]: value }))} />
        ))}
        <div className={styles.gridColor}>
          {t('tool.field.gridColor')}
          <ColorWell ref={well} label={t('tool.field.gridColor')} fill={color} expanded={picking}
            onClick={() => setPicking(open => !open)} />
          <ColorFlyout {...colorContent} pair={undefined} anchorRef={well} open={picking} value={color}
            onChange={color => setDraft(prev => ({ ...prev, color }))} onDismiss={() => setPicking(false)} dismissOnTouch />
        </div>
        <div className={styles.actions}>
          <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
          <Button variant="primary" onClick={apply}>{t('common.done')}</Button>
        </div>
      </div>
    </Modal>
  )
}
