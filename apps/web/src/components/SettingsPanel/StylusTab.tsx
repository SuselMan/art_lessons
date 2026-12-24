import { Switch } from '../Switch'
import { useEffect, useRef, useState } from 'react'

import { PrecisionSlider } from '../PrecisionSlider'
import slider from './SoundTab.module.css'
import { CalibrationWizard } from '../PressureCalibration/CalibrationWizard'
import { PressureCurveEditor } from '../PressureCalibration/PressureCurveEditor'
import { ResetDefaultsFooter } from '../Button'
import { useT } from '../../i18n'
import {
  IDENTITY_PRESSURE_CALIBRATION, PRESSURE_CURVE_PRESETS, PRESSURE_CURVE_PRESET_POINTS,
  matchingCurvePreset, type PressureCurvePoint, type PressureCurvePreset,
} from '../../lib/input/pressureCalibration'
import type { TranslationKey } from '../../i18n'
import { useSettingsStore } from '../../stores/settingsStore'
import { OptionGroup } from '../OptionGroup'
import styles from './StylusTab.module.css'

const PRESET_LABELS: Record<PressureCurvePreset, TranslationKey> = {
  softer: 'pressure.preset.softer',
  linear: 'pressure.preset.linear',
  firmer: 'pressure.preset.firmer',
}

export function DrawingAids() {
  const t = useT()
  const symmetry = useSettingsStore(s => s.symmetry)
  const setSymmetry = useSettingsStore(s => s.setSymmetry)
  const holdShapes = useSettingsStore(s => s.holdShapes)
  const setHoldShapes = useSettingsStore(s => s.setHoldShapes)
  const strength = useSettingsStore(s => s.penStabilization)
  const setStrength = useSettingsStore(s => s.setPenStabilization)
  return <>
      <div className={slider.volume}>
        <span className={slider.label}>{t('pen.symmetry')}</span>
        <OptionGroup variant="segmented" ariaLabel={t('pen.symmetry')} active={symmetry.axis}
          options={(['off', 'vertical', 'horizontal'] as const).map(id => ({ id, label: t(`pen.${id}` as const) }))}
          onSelect={axis => setSymmetry({ ...symmetry, axis })} />
        {symmetry.axis !== 'off' && <>
          <span className={slider.label}>{t('pen.axis')}</span>
          <div className={slider.volumeControl}>
            <PrecisionSlider orientation="horizontal" value={symmetry.percent} min={0} max={100} step={1}
              onChange={percent => setSymmetry({ ...symmetry, percent })} formatValue={v => v + '%'} title={t('pen.axis')} />
            <span className={slider.value}>{symmetry.percent}%</span>
          </div>
        </>}
      </div>
      <div className={slider.volume}>
        <span className={slider.label}>{t('editorSettings.stabilization')}</span>
        <div className={slider.volumeControl}>
          <PrecisionSlider orientation="horizontal" value={strength} min={0} max={100} step={1}
            onChange={setStrength} formatValue={v => v + '%'} title={t('editorSettings.stabilization')} />
          <span className={slider.value}>{strength}%</span>
        </div>
      </div>
      <Switch label={t('pen.holdShapes')} description={t('pen.holdHint')} checked={holdShapes} onChange={setHoldShapes} />
  </>
}

interface StylusTabProps {
  /** The wizard needs room to draw a stroke in, which the settings modal at
   *  its usual width does not have. Reported upward rather than solved here so
   *  the modal stays the one thing deciding its own size. */
  onWideChange: (wide: boolean) => void
}

/** Pen settings (#475): what this device's stylus reports, and how that report
 *  is shaped.
 *
 *  Here rather than in `pages/Settings` for the reason `GeneralTab` states —
 *  anything about drawing itself belongs next to the drawing it changes. That
 *  matters more here than anywhere else in this panel: a pressure curve is
 *  tuned by dragging it, drawing a line, and dragging it again, and the
 *  account-wide settings screen is a different page with no canvas on it. */
export function StylusTab({ onWideChange }: StylusTabProps) {
  const t = useT()
  const calibration = useSettingsStore(s => s.pressureCalibration)
  const setCalibration = useSettingsStore(s => s.setPressureCalibration)
  const [calibrating, setCalibrating] = useState(false)
  const calibrateRef = useRef<HTMLButtonElement | null>(null)
  const wasCalibrating = useRef(false)

  useEffect(() => {
    onWideChange(calibrating)
    return () => { onWideChange(false) }
  }, [calibrating, onWideChange])

  // Leaving the wizard puts focus back on the button that opened it. Not
  // politeness: every way out of the wizard is a button that unmounts itself,
  // which drops focus to `body` — and Modal's Escape handler sits on the
  // backdrop and only fires while focus is inside it (see its own comment on
  // why it is not on window). Without this the panel silently stops closing on
  // Escape until the person clicks somewhere inside it again. Guarded on
  // having actually been calibrating, so opening the tab doesn't steal focus
  // from the tab strip.
  useEffect(() => {
    if (wasCalibrating.current && !calibrating) calibrateRef.current?.focus()
    wasCalibrating.current = calibrating
  }, [calibrating])

  // The two halves of a calibration are reported separately, because Reset
  // clears only the range: judging this row by the whole calibration would
  // make a reset range still read as "calibrated" whenever a curve is set.
  const rangeMeasured = calibration.inMin !== 0 || calibration.inMax !== 1
  const activePreset = matchingCurvePreset(calibration.points)

  // The curve writes through immediately, unlike the wizard: it is meant to be
  // dragged, tried on the canvas and dragged again, and a Save step between
  // every attempt would make that loop useless. Same rule the sound volume in
  // GeneralTab follows.
  const setPoints = (points: PressureCurvePoint[]) => {
    setCalibration({ ...calibration, points })
  }

  if (calibrating) {
    return (
      <CalibrationWizard
        points={calibration.points}
        onApply={next => {
          setCalibration(next)
          setCalibrating(false)
        }}
        onCancel={() => { setCalibrating(false) }}
      />
    )
  }

  return (
    <div className={styles.panel}>
      <DrawingAids />
      <div className={styles.calibration}>
        <div className={styles.summary}>
          <h3 className={styles.title}>{t('pressure.rangeSection')}</h3>
          <div className={styles.status}>{rangeMeasured
            ? t('pressure.rangeValue', { min: calibration.inMin.toFixed(2), max: calibration.inMax.toFixed(2) })
            : t('pressure.notCalibrated')}</div>
        </div>
        <button type="button" ref={calibrateRef} className={styles.calibrate} onClick={() => setCalibrating(true)}>
          {rangeMeasured ? t('pressure.recalibrate') : t('pressure.calibrate')}
        </button>
      </div>

      <div className={styles.response}>
        <h3 className={styles.title}>{t('pressure.curveSection')}</h3>
        <OptionGroup variant="segmented" allowEmpty active={activePreset ?? 'custom'}
          options={PRESSURE_CURVE_PRESETS.map(preset => ({ id: preset, label: t(PRESET_LABELS[preset]) }))}
          onSelect={preset => { if (preset !== 'custom') setPoints(PRESSURE_CURVE_PRESET_POINTS[preset]) }}
          ariaLabel={t('pressure.curveSection')} />
        <PressureCurveEditor points={calibration.points} onChange={setPoints} />
        <p className={styles.hint} title={t('pressure.curveEditHint')}>{t('pressure.curveEditShort')}</p>
      </div>
      <ResetDefaultsFooter onClick={() => {
        const settings = useSettingsStore.getState()
        settings.setHoldShapes(false)
        settings.setSymmetry({ axis: 'off', percent: 50 })
        settings.setPenStabilization(0)
        setCalibration(IDENTITY_PRESSURE_CALIBRATION)
      }}>{t('common.resetDefaults')}</ResetDefaultsFooter>
    </div>
  )
}
