import type { ReactNode } from 'react'

import { useT } from '../../i18n'
import { useSettingsStore } from '../../stores/settingsStore'
import { ResetDefaultsFooter } from '../Button'
import { PrecisionSlider } from '../PrecisionSlider'
import { Switch } from '../Switch'
import styles from './SoundTab.module.css'

export function SoundTab({ voiceSettings }: { voiceSettings?: ReactNode }) {
  const t = useT()
  const enabled = useSettingsStore(s => s.soundEnabled)
  const setEnabled = useSettingsStore(s => s.setSoundEnabled)
  const volume = useSettingsStore(s => s.soundVolume)
  const setVolume = useSettingsStore(s => s.setSoundVolume)
  const volumePercent = Math.round(volume * 100)

  return (
    <div className={styles.panel}>
      {voiceSettings}
      <div className={styles.interfaceSounds}>
        <Switch label={t('editorSettings.soundEnabled')} checked={enabled} onChange={setEnabled} />
        {enabled && (
          <div className={styles.volume}>
            <span className={styles.label}>{t('editorSettings.soundVolume')}</span>
            <div className={styles.volumeControl}>
              <PrecisionSlider orientation="horizontal" value={volumePercent} min={0} max={100} step={1}
                onChange={v => setVolume(v / 100)} formatValue={v => `${v}%`} title={t('editorSettings.soundVolume')} />
              <span className={styles.value}>{volumePercent}%</span>
            </div>
          </div>
        )}
      </div>
      <ResetDefaultsFooter onClick={() => {
        setEnabled(false)
        setVolume(0.7)
      }}>{t('common.resetDefaults')}</ResetDefaultsFooter>
    </div>
  )
}
