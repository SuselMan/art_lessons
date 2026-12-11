import { useEffect, useState } from 'react'

import { Button } from '../../../components/Button'
import { useT } from '../../../i18n'
import { supportsAudioOutput, type useRoomVoice } from '../useRoomVoice'
import styles from './VoiceControls.module.css'

type VoiceProps = { voice: ReturnType<typeof useRoomVoice> }

export function VoiceControls({ voice }: VoiceProps) {
  const t = useT()
  if (!voice.enabled) return null

  return (
    <div className={styles.controls}>
      {voice.status === 'joined' ? (
        <>
          <Button variant="secondary" disabled={voice.busy} onClick={() => void voice.toggleMic()}>
            {t(voice.mic ? 'voice.mute' : 'voice.unmute')}
          </Button>
          <Button variant="secondary" onClick={voice.leave}>{t('voice.leave')}</Button>
          {voice.playbackBlocked && (
            <Button variant="secondary" onClick={voice.startAudio}>{t('voice.playback')}</Button>
          )}
        </>
      ) : (
        <Button variant="secondary" disabled={voice.status === 'joining'} onClick={() => void voice.join()}>
          {t(voice.status === 'joining' ? 'voice.joining' : 'voice.join')}
        </Button>
      )}
      {voice.error && <p className={styles.message} role="status">{t('voice.error')}</p>}
    </div>
  )
}

export function VoiceSettings({ voice, enabled, onEnable }: VoiceProps & { enabled: boolean; onEnable?: () => void }) {
  const t = useT()
  if (enabled) return <VoiceDeviceSettings voice={voice} />
  return onEnable ? <Button variant="secondary" onClick={onEnable}>{t('voice.enable')}</Button> : null
}

function VoiceDeviceSettings({ voice }: VoiceProps) {
  const t = useT()
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  useEffect(() => {
    const media = navigator.mediaDevices
    if (!media) return
    let mounted = true
    const refresh = () => {
      void media.enumerateDevices().then(list => {
        if (mounted) setDevices(list)
      }).catch(() => undefined)
    }
    refresh()
    media.addEventListener('devicechange', refresh)
    return () => {
      mounted = false
      media.removeEventListener('devicechange', refresh)
    }
  }, [voice.mic])

  return (
    <div className={styles.devices}>
      {(['audioinput', 'audiooutput'] as const).map(kind => {
        const supported = kind === 'audioinput' ? Boolean(navigator.mediaDevices) : supportsAudioOutput()
        const options = supported ? devices.filter(device => device.kind === kind && device.deviceId && device.deviceId !== 'default') : []
        const value = options.some(device => device.deviceId === voice.devices[kind]) ? voice.devices[kind] : 'default'
        return (
          <label key={kind}>
            {t(kind === 'audioinput' ? 'voice.microphone' : 'voice.output')}
            <select value={value} disabled={!supported} onChange={event => void voice.selectDevice(kind, event.target.value)}>
              <option value="default">{t('voice.defaultDevice')}</option>
              {options.map((device, index) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label || t('voice.deviceNumber', { n: index + 1 })}
                </option>
              ))}
            </select>
          </label>
        )
      })}
      {voice.error && <p className={styles.message} role="status">{t('voice.error')}</p>}
    </div>
  )
}
