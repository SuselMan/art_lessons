import { Spinner } from '../Spinner'
import { useEffect, useRef, useState } from 'react'
import { prepareBrushPresets, publishBrushPresets } from '../../lib/api/brushLibrary'
import { useRoomStore } from '../../stores/roomStore'
import { pushNotice } from '../../stores/noticeStore'
import { PrecisionSlider } from '../PrecisionSlider'
import { NumberField } from '../NumberField'
import { OptionButton, OptionSelect, type PickerOption } from '../OptionPicker'
import { Switch } from '../Switch'
import { rgbToHex } from '../../lib/browser/color'
import { useT } from '../../i18n'
import type { SettingDescriptor } from '../../lib/tools/toolSchemas'
import styles from './SettingField.module.css'

interface SettingFieldProps {
  descriptor: SettingDescriptor
  value: SettingDescriptor['default']
  onChange: (value: SettingDescriptor['default']) => void
  /** 'toolbar': narrow vertical quick-access rendering (left toolbar).
   *  'panel': wider horizontal rendering (the "Tool settings" side-panel tab, #197). */
  layout: 'toolbar' | 'panel'
  onHoldValue?: (slider: HTMLElement) => void
  /** Anchor the colour flyout to the swatch that opened it. */
  onExpand?: (anchor: HTMLButtonElement) => void
}

const ENUM_TRACK_HEIGHT = 128

/** One generic control per tool setting (#196) — the same component renders
 *  every field for every tool, in both the toolbar's quick-access row and the
 *  full "Tool settings" panel tab, switching purely on
 *  `descriptor.valueType.kind`. Adding a new tool/setting is a data change in
 *  toolSchemas.ts; this file does not grow per tool. */
export function SettingField({ descriptor, value, onChange: commitChange, layout, onExpand, onHoldValue }: SettingFieldProps) {
  const t = useT()
  useRoomStore(s => s.brushLibraryRevision)
  const [loading, setLoading] = useState(false)
  const requestVersion = useRef(0)
  useEffect(() => {
    setLoading(false)
    return () => { requestVersion.current++ }
  }, [descriptor, value])
  const onChange = (next: SettingDescriptor['default']) => {
    if (loading) return
    const version = requestVersion.current
    let pending: Promise<void> | null
    try {
      pending = typeof next === 'string' ? prepareBrushPresets([next]) : null
      const roomId = useRoomStore.getState().boardId
      if (roomId && typeof next === 'string' && next.startsWith('imported-')) {
        const resources = pending
        pending = (async () => { if (resources) await resources; await publishBrushPresets(roomId, [next]) })()
      }
    } catch {
      if (version === requestVersion.current) pushNotice({ variant: 'error', message: t('brushLibrary.error') }); return
    }
    if (!pending) { commitChange(next); return }
    setLoading(true)
    pending.then(() => { if (version === requestVersion.current) commitChange(next) }).catch(error => {
      console.error('Brush loading failed', error)
      if (version === requestVersion.current) pushNotice({ variant: 'error', message: t('brushLibrary.error') })
    }).finally(() => { if (version === requestVersion.current) setLoading(false) })
  }
  const { valueType } = descriptor
  // Schemas may compute imported metadata in getters. Snapshot once per
  // render, rather than rebuilding the whole catalog for every option.
  const optionLabels = valueType.kind === 'enumOptions' ? descriptor.optionLabels : undefined
  const label = t(descriptor.nameKey)
  if (loading) {
    return (
      <div className={layout === 'toolbar' ? styles.toolbarBlock : styles.panelRow} role="status" aria-label={t('common.loading')}>
        <Spinner size={24} />
      </div>
    )
  }

  /** An enum option's display text: its own translation where the schema
   *  provides one (nib, charcoal type), a literal name where the schema
   *  provides that instead (#468 — pigments are Colour Index products, so
   *  "French Ultramarine" is a name and not UI copy, exactly like a brand), and
   *  otherwise the raw value — pencil grades and liner widths are notation, the
   *  same in every language. */
  const optionLabel = (option: string): string => {
    const key = descriptor.optionLabelKeys?.[option]
    if (key) return t(key)
    return optionLabels?.[option] ?? option
  }

  if (valueType.kind === 'numberRange') {
    const numValue = value as number
    const { zeroLabelKey } = valueType
    const format = zeroLabelKey
      ? (number: number) => number === 0 ? t(zeroLabelKey) : valueType.format?.(number) ?? String(number)
      : valueType.format
    if (layout === 'toolbar') {
      return (
        <div className={styles.toolbarBlock} title={label}>
          {/* (#543) What this slider is, above what it currently says. Three
              sliders in a row are otherwise three identical bars telling you
              only their numbers.

              A word, not a glyph: half of these are quantities no icon set has
              a picture for — corner radius, starness, fill tolerance — and a
              drawn one is a riddle rather than a label. The rail is narrow, but
              two lines of 9px carry "Скругление углов" fine, which is exactly
              what the value readout below already does for words like
              "Прессованный". */}
          <span className={styles.toolbarLabel}>{label}</span>
          <NumberField
            variant="readout"
            value={numValue}
            min={valueType.min} max={valueType.max} step={valueType.step}
            onChange={onChange} format={format} parse={valueType.parse} label={label}
          />
          <div className={styles.toolbarTrack} data-quick-track>
            <PrecisionSlider
              onHold={onHoldValue}
              value={numValue}
              min={valueType.min} max={valueType.max} step={valueType.step}
              scale={valueType.scale}
              onChange={v => onChange(v)}
              formatValue={format}
              title={label}
            />
          </div>
        </div>
      )
    }
    return (
      <div className={styles.panelRow}>
        <div className={styles.panelRowHead}>
          <span className={styles.panelLabel}>{label}</span>
          <NumberField
            value={numValue}
            min={valueType.min} max={valueType.max} step={valueType.step}
            onChange={onChange}
            format={format}
            parse={valueType.parse}
            label={label}
          />
        </div>
        <PrecisionSlider
          className={styles.panelRange}
          orientation="horizontal"
          value={numValue}
          min={valueType.min} max={valueType.max} step={valueType.step}
          scale={valueType.scale}
          onChange={v => onChange(v)}
          formatValue={format}
          title={label}
        />
      </div>
    )
  }

  if (valueType.kind === 'enumOptions') {
    const strValue = value as string
    const index = Math.max(0, valueType.options.indexOf(strValue))

    // (#335) Tool *type* fields — pencil grade, charcoal type, marker nib —
    // render as a picker showing what each option draws, in both panels. The
    // remaining enum (the liner's mm ladder) keeps the slider: its options are
    // a single number on a scale, which is what a slider is, and there's
    // nothing to show about 0.3mm that "0.3" doesn't already say.
    if (descriptor.uiControls[0] === 'select') {
      const optionGroups = descriptor.optionGroups
      const optionThumbnails = descriptor.optionThumbnails
      const options: PickerOption[] = valueType.options.map(option => ({
        value: option,
        label: optionLabel(option),
        image: descriptor.optionImages?.[option],
        thumbnail: optionThumbnails?.[option],
        icon: descriptor.optionIcons?.[option],
        curve: descriptor.optionCurves?.[option],
        group: optionGroups?.[option] !== undefined ? t(optionGroups[option]) : undefined,
      }))
      return layout === 'toolbar' ? (
        // Same block shape as the toolbar's other fields: the control, with
        // the current value spelled out under it — the preview alone says
        // "darker than the last one", not "2B".
        <div className={styles.toolbarBlock} title={label}>
          <OptionButton onHold={descriptor.nameKey === 'tool.field.grade' ? onHoldValue : undefined} options={options} value={strValue} onChange={onChange} label={label} />
          <span className={styles.toolbarValue}>{optionLabel(strValue)}</span>
        </div>
      ) : (
        <>
          <div className={styles.panelRow}>
            <span className={styles.panelLabel}>{label}</span>
            <OptionSelect options={options} value={strValue} onChange={onChange} label={label} />
          </div>
          {descriptor.optionDescriptions?.[strValue] && (
            <details className={styles.importDescription}>
              <summary>{t('brushLibrary.approximation')}</summary>
              <p>{descriptor.optionDescriptions[strValue]}</p>
            </details>
          )}
        </>
      )
    }

    if (layout === 'toolbar') {
      return (
        <div className={styles.toolbarBlock} title={label}>
          <span className={styles.toolbarLabel}>{label}</span>
          <div className={styles.toolbarTrack} style={{ height: ENUM_TRACK_HEIGHT }}>
            <PrecisionSlider
              onHold={onHoldValue}
              value={index}
              min={0} max={valueType.options.length - 1} step={1}
              trackSize={ENUM_TRACK_HEIGHT}
              onChange={v => onChange(valueType.options[v])}
              formatValue={v => optionLabel(valueType.options[v])}
              title={label}
            />
          </div>
          <span className={styles.toolbarValue}>{optionLabel(strValue)}</span>
        </div>
      )
    }
    return (
      <div className={styles.panelRow}>
        <div className={styles.panelRowHead}>
          <span className={styles.panelLabel}>{label}</span>
          <span className={styles.panelValue}>{optionLabel(strValue)}</span>
        </div>
        <PrecisionSlider
          className={styles.panelRange}
          orientation="horizontal"
          value={index}
          min={0} max={valueType.options.length - 1} step={1}
          onChange={v => onChange(valueType.options[v])}
          formatValue={v => optionLabel(valueType.options[v])}
          title={label}
        />
      </div>
    )
  }

  if (valueType.kind === 'boolean') {
    // (#391) The quick column keeps the shape every other field there uses —
    // control on top, a line of text under it — because a toggle's own glyph
    // says nothing about what it toggles, and a `title` only pays out to
    // whoever hovers long enough to find out, which on the tablet this column
    // is designed for is nobody. Both that block and the panel's row are the
    // Switch itself now (#326), label included: it is one control in two
    // orientations rather than two hand-built layouts around a checkbox.
    return (
      <Switch
        checked={value as boolean}
        onChange={onChange}
        label={label}
        description={descriptor.descriptionKey ? t(descriptor.descriptionKey) : undefined}
        orientation={layout === 'toolbar' ? 'vertical' : 'horizontal'}
      />
    )
  }

  // valueType.kind === 'color'
  const rgb = value as [number, number, number]
  return (
    <button
      className={layout === 'toolbar' ? styles.toolbarSwatch : styles.panelSwatch}
      style={{ background: rgbToHex(rgb) }}
      title={label}
      aria-label={label}
      onClick={event => onExpand?.(event.currentTarget)}
    />
  )
}
