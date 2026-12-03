import { brushUsesGradient } from '@grafetto/shared'
import { digitalBrushFromPreset } from '../../../engine'
import { useT } from '../../../i18n'
import { notifyError } from '../../../stores/noticeStore'
import { useRoomStore } from '../../../stores/roomStore'
import styles from './CanvasPatternControls.module.css'

export function CanvasGradientControls() {
  const t = useT()
  const brush = useRoomStore(s => s.toolSettings.digitalBrush.brush)
  useRoomStore(s => s.brushLibraryRevision)
  const board = useRoomStore(s => s.boardId)
  const selected = useRoomStore(s => s.canvasGradientSelection)
  const background = useRoomStore(s => s.canvasGradientBackground)
  try {
    if (!board || !brushUsesGradient(digitalBrushFromPreset(String(brush)))) return null
  } catch { return null }

  const selection = selected?.room === board ? selected : undefined
  return <fieldset className={styles.field}>
    <legend>{t('canvasGradient.title')}</legend>
    <p>{selection?.file.name ?? t('canvasGradient.default')}</p>
    <label className={styles.upload}>{t('canvasGradient.choose')}
      <input type="file" accept=".ggr,.svg" aria-label={t('canvasGradient.choose')} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!file) return
        const format = file.name.split('.').pop()?.toLowerCase()
        if ((format !== 'ggr' && format !== 'svg') || !file.size || file.size > 1024 * 1024) {
          notifyError(t('canvasGradient.error'))
          return
        }
        useRoomStore.setState({ canvasGradientSelection: { room: board, file, format } })
      }} />
    </label>
    {selection && <>
      <label>{t('canvasGradient.background')}
        <input type="color" value={'#' + background} onChange={event => {
          useRoomStore.setState({ canvasGradientBackground: event.currentTarget.value.slice(1) })
        }} />
      </label>
      <button type="button" onClick={() => useRoomStore.setState({ canvasGradientSelection: undefined })}>
        {t('canvasGradient.reset')}
      </button>
    </>}
  </fieldset>
}
