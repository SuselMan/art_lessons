import { useState } from 'react'
import { Button } from '../../../components/Button'
import { SettingField } from '../../../components/SettingField'
import { rectangleSelection } from '../../../engine/src/raster/selectionMask'
import { useT } from '../../../i18n'
import { type SettingDescriptor } from '../../../lib/tools/toolSchemas'
import { useRoomStore } from '../../../stores/roomStore'
import { combine, offsetSelection } from '../gestures/selectionBoolean'
import roomStyles from '../Room.module.css'

const range = (nameKey: SettingDescriptor['nameKey'], min: number): SettingDescriptor => ({
  nameKey, valueType: { kind: 'numberRange', min, max: 64, step: 1, format: v => v + 'px' },
  uiControls: ['slider', 'input'], quickAccess: false, default: 0,
})
const offsetField = range('tool.selection.offset', -64)
const featherField = range('tool.selection.feather', 0)

export function SelectionOptions() {
  const t = useT()
  const selection = useRoomStore(s => s.selection)
  const magic = useRoomStore(s => s.toolSettings.selection.shape === 'wand')
  const room = useRoomStore(s => s.room)
  const setSelection = useRoomStore(s => s.setSelection)
  // A pending offset belongs to this contour only. Never apply it to a new gesture.
  const [pending, setPending] = useState<{ points: number[]; amount: number } | null>(null)
  const amount = pending && pending.points === selection?.points ? pending.amount : 0

  function apply(invert: boolean) {
    if (!selection || !room) return
    const sheet = useRoomStore.getState().layerState.sheet
    const page = rectangleSelection(0, 0, sheet?.w ?? room.width, sheet?.h ?? room.height)
    let result = invert ? combine(page, selection, 'subtract') : offsetSelection(selection, amount)
    if (!invert && !room.infinite) result = combine(page, result, 'intersect')
    if (result && selection.feather) result.feather = selection.feather
    setPending(null)
    setSelection(result)
  }

  return <>
    {magic && <p className={roomStyles.selectionHint}>{t('tool.selection.drag')}</p>}
    {selection && room && <>
      <h3 className={roomStyles.selectionTitle}>{t('tool.selection.current')}</h3>
      {room.infinite ? <p className={roomStyles.selectionHint}>{t('tool.selection.finite')}</p> :
        <Button variant="secondary" onClick={() => apply(true)}>{t('tool.selection.invert')}</Button>}
      <SettingField descriptor={featherField} layout="panel" value={selection.feather ?? 0}
        onChange={value => setSelection({ ...selection, feather: Number(value) })} />
      <SettingField descriptor={offsetField} layout="panel" value={amount}
        onChange={value => setPending({ points: selection.points, amount: Number(value) })} />
      <Button variant="secondary" disabled={!amount} onClick={() => apply(false)}>{t('tool.selection.applyOffset')}</Button>
    </>}
  </>
}
