import { useCallback, useEffect, useRef, useState } from 'react'

import { Button, IconButton } from '../../../components/Button'
import { buttonClassName } from '../../../components/Button/buttonStyles'
import { Icon } from '../../../components/Icon'
import { Menu } from '../../../components/Menu'
import { OptionSelect } from '../../../components/OptionPicker'
import { useT } from '../../../i18n'
import { useDraggablePosition } from '../../../lib/input/useDraggablePosition'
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
          <Button className={styles.callButton} variant="secondary" size="sm" onClick={voice.leave}>
            <Icon name="call_end" />{t('voice.leave')}
          </Button>
          {voice.playbackBlocked && (
            <Button variant="secondary" size="sm" onClick={voice.startAudio}>{t('voice.playback')}</Button>
          )}
        </>
      ) : (
        <Button className={styles.callButton} variant="secondary" size="sm" disabled={voice.status === 'joining'} onClick={() => void voice.join()}>
          <Icon name="call" />{t(voice.status === 'joining' ? 'voice.joining' : 'voice.join')}
        </Button>
      )}
      {voice.error && <p className={styles.message} role="status">{t('voice.error')}</p>}
    </div>
  )
}

const pillPositionKey = 'al_floating_pill_position'

function initialPillPosition() {
  try {
    const saved = JSON.parse(localStorage.getItem(pillPositionKey) ?? 'null')
    if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) return { x: Number(saved.x), y: Number(saved.y) }
  } catch { /* Storage is optional. */ }
  return { x: 0, y: 0 }
}

interface FloatingPillProps extends VoiceProps {
  openSoundSettings: () => void
  handAction?: { raised: boolean; toggle: () => void }
  onInvite?: () => void
  returnAction?: { label: string; onReturn: () => void }
  navigation?: { name: string; canStep: boolean; onGrid: () => void; onStep: (step: -1 | 1) => void }
}

export function FloatingPill({ voice, openSoundSettings, handAction, onInvite, navigation, returnAction }: FloatingPillProps) {
  const t = useT()
  const voiceJoined = voice.enabled && voice.status === 'joined'
  const hasControls = Boolean(voiceJoined || handAction || navigation || returnAction || onInvite)
  const pill = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState(initialPillPosition)
  const clamp = useCallback(({ x, y }: { x: number; y: number }) => {
    const element = pill.current
    const editor = element?.offsetParent
    if (!element || !editor) return { x, y }
    // offsetLeft/Top are the undragged anchor. CSS transforms move only the pill.
    const inset = 4
    return {
      x: Math.max(inset - element.offsetLeft, Math.min(x, editor.clientWidth - element.offsetLeft - element.offsetWidth - inset)),
      y: Math.max(inset - element.offsetTop, Math.min(y, editor.clientHeight - element.offsetTop - element.offsetHeight - inset)),
    }
  }, [])
  const { onPointerDown } = useDraggablePosition(offset, { onChange: position => {
    setOffset(position)
    try { localStorage.setItem(pillPositionKey, JSON.stringify(position)) } catch { /* Storage is optional. */ }
  }, clamp })
  useEffect(() => {
    const element = pill.current
    const editor = element?.offsetParent
    if (!element || !editor) return
    const observer = new ResizeObserver(() => setOffset(clamp))
    observer.observe(editor)
    observer.observe(element)
    return () => observer.disconnect()
  }, [clamp, hasControls])

  const micLabel = t(voice.mic ? 'voice.mute' : 'voice.unmute')
  const leaveLabel = t('voice.leave')
  const handLabel = t(handAction?.raised ? 'class.lowerHand' : 'class.raiseHand')
  if (!hasControls) return null
  return (
    <div
      ref={pill}
      className={styles.pill}
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      role="group"
      aria-label={t('class.floatingControls')}
      onPointerDown={onPointerDown}
    >
      <span className={styles.grip}><Icon name="drag_indicator" /></span>
      {voiceJoined && (
        <div className={`${styles.pillGroup} ${styles.voiceGroup}`}>
          <IconButton
            className={styles.pillButton} icon={voice.mic ? 'mic' : 'mic_off'} variant="ghost"
            aria-label={micLabel} title={micLabel} aria-pressed={voice.mic}
            onClick={() => void voice.toggleMic()} disabled={voice.busy}
          />
          <IconButton
            className={styles.pillButton} icon="call_end" variant="danger"
            aria-label={leaveLabel} title={leaveLabel} onClick={voice.leave}
          />
          <Menu
            trigger={<Icon name="more_horiz" />} triggerLabel={t('voice.soundSettings')}
            triggerClassName={buttonClassName({ variant: 'ghost', iconOnly: true, className: styles.pillButton })}
            actions={[
              { label: t('voice.soundSettings'), icon: 'settings', onClick: openSoundSettings },
              ...(voice.playbackBlocked ? [{ label: t('voice.playback'), icon: 'volume_up' as const, onClick: voice.startAudio }] : []),
            ]}
          />
        </div>
      )}
      {handAction && (
        <div className={styles.pillGroup}>
          <IconButton icon="front_hand" className={`${styles.pillButton} ${styles.handButton}`} variant="ghost"
            aria-label={handLabel} title={handLabel} aria-pressed={handAction.raised} onClick={handAction.toggle}
            onKeyDown={event => {
              // Reserve Space for the focused button instead of canvas panning.
              if (event.code === 'Space') event.stopPropagation()
            }} />
        </div>
      )}
      {navigation && (
        <div className={styles.pillGroup}>
          <IconButton icon="grid_view" variant="ghost" className={styles.pillButton}
            aria-label={t('class.backToGrid')} title={t('class.backToGrid')} onClick={navigation.onGrid} />
          <IconButton icon="chevron_left" variant="ghost" className={styles.pillButton}
            aria-label={t('class.previous')} title={t('class.previous')} disabled={!navigation.canStep}
            onClick={() => navigation.onStep(-1)} />
          <span className={styles.workName} title={navigation.name}>{navigation.name}</span>
          <IconButton icon="chevron_right" variant="ghost" className={styles.pillButton}
            aria-label={t('class.next')} title={t('class.next')} disabled={!navigation.canStep}
            onClick={() => navigation.onStep(1)} />
        </div>
      )}
      {returnAction && (
        <Button className={styles.returnAction} variant="ghost" size="sm"
          title={returnAction.label} onClick={returnAction.onReturn}>
          <Icon name="school" />
          <span>{returnAction.label}</span>
        </Button>
      )}
      {onInvite && (
        <Button className={styles.invite} variant="primary" size="sm"
          aria-label={t('class.invite')} title={t('class.invite')} onClick={onInvite}>
          <Icon name="smart_display" />
          <span>{t('class.invite')}</span>
        </Button>
      )}
      {voiceJoined && voice.error && <p className={styles.pillMessage} role="status">{t('voice.error')}</p>}
    </div>
  )
}

export function VoiceSettings({ voice, enabled, onEnable }: VoiceProps & { enabled: boolean; onEnable?: () => void }) {
  const t = useT()
  if (enabled) return <VoiceDeviceSettings voice={voice} />
  return onEnable ? (
    <div className={styles.devices}>
      <Button variant="secondary" size="sm" onClick={onEnable}><Icon name="call" />{t('voice.enable')}</Button>
    </div>
  ) : null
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
      <h3 className={styles.devicesTitle}>{t('voice.title')}</h3>
      {(['audioinput', 'audiooutput'] as const).map(kind => {
        const supported = kind === 'audioinput' ? Boolean(navigator.mediaDevices) : supportsAudioOutput()
        const devicesOfKind = supported
          ? devices.filter(device => device.kind === kind && device.deviceId && device.deviceId !== 'default')
          : []
        const options = [
          { value: 'default', label: t('voice.defaultDevice') },
          ...devicesOfKind.map((device, index) => ({
            value: device.deviceId,
            label: device.label || t('voice.deviceNumber', { n: index + 1 }),
          })),
        ]
        const selected = voice.devices[kind]
        const value = options.some(option => option.value === selected) ? selected : 'default'
        const label = t(kind === 'audioinput' ? 'voice.microphone' : 'voice.output')
        return (
          <div className={styles.deviceRow} key={kind}>
            <span>{label}</span>
            <OptionSelect label={label} options={options} value={value}
              disabled={!supported} onChange={device => void voice.selectDevice(kind, device)} />
          </div>
        )
      })}
      {voice.error && <p className={styles.message} role="status">{t('voice.error')}</p>}
    </div>
  )
}
