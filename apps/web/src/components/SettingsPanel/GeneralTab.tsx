import { ResetDefaultsFooter } from '../Button'
import { useT } from '../../i18n'
import type { TranslationKey } from '../../i18n'
import { Icon } from '../Icon'
import { Switch } from '../Switch'
import { Tooltip } from '../Tooltip'
import { OptionGroup } from '../OptionGroup'
import {
  QUICK_ACTION_MODES, DEFAULT_QUICK_ACTION_MODE,
  HANDEDNESS_OPTIONS, MINIMAL_UI_TAP_MODES, FLOATING_PANEL_MODES, minimalUiAvailable,
  type FloatingPanelMode, type MinimalUiTapMode,
} from '../../lib/browser/uiPreferences'
import { useSettingsStore } from '../../stores/settingsStore'
import styles from './SettingsPanel.module.css'
import general from './GeneralTab.module.css'

const FLOATING_PANEL_LABELS: Record<FloatingPanelMode, TranslationKey> = {
  always: 'editorSettings.floatingPanel.always',
  minimal: 'editorSettings.floatingPanel.minimal',
  never: 'editorSettings.floatingPanel.never',
}

const MINIMAL_UI_TAP_LABELS: Record<MinimalUiTapMode, TranslationKey> = {
  single: 'editorSettings.minimalUiTap.single',
  double: 'editorSettings.minimalUiTap.double',
}

/** Editor interface preferences write directly to the settings store. */
export function GeneralTab() {
  const t = useT()
  const handedness = useSettingsStore(s => s.handedness)
  const setHandedness = useSettingsStore(s => s.setHandedness)
  const deviceType = useSettingsStore(s => s.deviceType)
  const historyTaps = useSettingsStore(s => s.historyTaps)
  const setHistoryTaps = useSettingsStore(s => s.setHistoryTaps)
  const minimalUi = useSettingsStore(s => s.minimalUi)
  const setMinimalUi = useSettingsStore(s => s.setMinimalUi)
  const hideHeader = useSettingsStore(s => s.minimalUiHideHeader)
  const setHideHeader = useSettingsStore(s => s.setMinimalUiHideHeader)
  const minimalUiTapMode = useSettingsStore(s => s.minimalUiTapMode)
  const setMinimalUiTapMode = useSettingsStore(s => s.setMinimalUiTapMode)
  const quickActions = useSettingsStore(s => s.quickActions)
  const setQuickActions = useSettingsStore(s => s.setQuickActions)
  const floatingPanel = useSettingsStore(s => s.floatingPanel)
  const setFloatingPanel = useSettingsStore(s => s.setFloatingPanel)

  return (
    <div className={general.panel}>
      <div className={general.row}>
        <span className={general.label}>{t('settingsPage.handedness')}</span>
        <div className={general.control}>
          <OptionGroup variant="segmented"
            options={HANDEDNESS_OPTIONS.map(id => ({ id, label: t(id === 'left' ? 'settingsPage.leftHanded' : 'settingsPage.rightHanded') }))}
            active={handedness} onSelect={setHandedness} ariaLabel={t('settingsPage.handedness')} />
        </div>
      </div>

      <Switch label={t('editorSettings.historyTaps')} checked={historyTaps} onChange={setHistoryTaps} />
      {minimalUiAvailable(deviceType) && (
        <>
          <Switch label={t('editorSettings.minimalUi')} checked={minimalUi} onChange={setMinimalUi} />
          {minimalUi && (
            <div className={general.row}>
              <span className={general.label}>{t('editorSettings.minimalUiTap')}</span>
              <div className={general.control}>
                <OptionGroup variant="segmented"
                  options={MINIMAL_UI_TAP_MODES.map(mode => ({ id: mode, label: t(MINIMAL_UI_TAP_LABELS[mode]) }))}
                  active={minimalUiTapMode} onSelect={setMinimalUiTapMode} ariaLabel={t('editorSettings.minimalUiTap')} />
              </div>
            </div>
          )}
        </>
      )}

      <Switch label={t('editorSettings.minimalUiHideHeader')} checked={hideHeader} onChange={setHideHeader} />

      <div className={general.row}>
        <div className={general.heading}>
          <span className={general.label}>{t('editorSettings.floatingPanel')}</span>
          <Tooltip content={t('editorSettings.floatingPanelHint')}>
            <button type="button" className={styles.infoButton} aria-label={t('common.moreInfo')}><Icon name="info" /></button>
          </Tooltip>
        </div>
        <div className={general.control}>
          <OptionGroup variant="segmented"
            options={FLOATING_PANEL_MODES.map(mode => ({ id: mode, label: t(FLOATING_PANEL_LABELS[mode]) }))}
            active={floatingPanel} onSelect={setFloatingPanel} ariaLabel={t('editorSettings.floatingPanel')} />
        </div>
      </div>

      <div className={general.row}>
        <span className={general.label}>{t('editorSettings.quickActions')}</span>
        <div className={general.control}>
          <OptionGroup variant="segmented"
            options={QUICK_ACTION_MODES.map(mode => ({ id: mode, label: t(`editorSettings.quickActions.${mode}`) }))}
            active={quickActions} onSelect={setQuickActions} ariaLabel={t('editorSettings.quickActions')} />
        </div>
      </div>

      <ResetDefaultsFooter onClick={() => {
        const settings = useSettingsStore.getState()
        settings.setQuickActions(DEFAULT_QUICK_ACTION_MODE)
        settings.setHistoryTaps(false)
        settings.setMinimalUi(true); settings.setMinimalUiTapMode('double')
        settings.setMinimalUiHideHeader(true)
        settings.setFloatingPanel('minimal'); settings.setHandedness('right')
      }}>{t('common.resetDefaults')}</ResetDefaultsFooter>
    </div>
  )
}
