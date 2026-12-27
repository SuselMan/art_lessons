import { useT } from '../../../i18n'
import { Notice } from '../../../components/Notice'
import { formatHotkeyLabel } from '../../../lib/input/hotkeys'
import { useSettingsStore } from '../../../stores/settingsStore'
import { useRoomStore } from '../../../stores/roomStore'
import type { useZoomControls } from '../useZoomControls'
import { RotationLockButton } from '../RotationLockButton'
import styles from './ViewportToast.module.css'

interface ViewportToastProps extends Pick<ReturnType<typeof useZoomControls>,
  'onAngleDragDown' | 'onZoomDragDown' | 'turnAngle' | 'resetZoom'> {
  onAdjust: (active: boolean) => void
  /** Already resolved to what the header would display — for infinite rooms
   *  that is relative to the device-native scale, not to `vp.zoom` itself. The
   *  toast must never disagree with the readout it stands in for. */
  zoomPercent: number
  /** Normalized 0–359, same as the header's readout. Signed degrees would read
   *  closer to the gesture just made, but then the same rotation would be
   *  "-15°" here and "345°" one tap later in the header. */
  angleDeg: number
  onReset: () => void
  onFit: () => void
}

/** #362: the zoom/rotation readout for minimal UI, where the header carrying
 *  both numbers is faded out and a two-finger gesture would otherwise change
 *  them with no feedback at all and no way back short of showing the chrome.
 *
 *  Both values in one strip, not two: a pinch almost always turns the canvas a
 *  little as well, so separate indicators would mean two strips per gesture
 *  reporting one gesture. Reset keeps a locked angle and otherwise resets
 *  both numbers — the pan is left where it is, so nobody loses the
 *  spot they were drawing on (unlike "fit canvas", which also re-centres).
 *
 *  Rendered through `Notice` rather than as a fifth hand-rolled strip: that is
 *  the whole point of #343, and the geometry a floating strip over the canvas
 *  needs (pointer-events off except where there's a button, shadow, surface
 *  treatment) is already solved there and had already drifted four ways once. */
export function ViewportToast({
  zoomPercent, angleDeg, onReset, onFit, onAngleDragDown, onZoomDragDown, turnAngle, resetZoom, onAdjust,
}: ViewportToastProps): React.JSX.Element {
  const t = useT()
  const locked = useRoomStore(s => s.rotationLocked)
  const shortcut = useSettingsStore(s => s.hotkeys.resetRotation)

  return (
    <Notice
      className={styles.toast}
      variant="neutral"
      icon="pinch"
      // No `role`: these two numbers are a live duplicate of the header's own
      // readouts, and announcing them politely on every gesture would narrate
      // a pinch digit by digit for no gain (Notice's own guidance on when to
      // leave the role off).
      message={
        <span
          className={styles.values}
          onGotPointerCapture={() => onAdjust(true)}
          onLostPointerCapture={() => onAdjust(false)}
        >
          <button type="button" className={styles.value} title={t('room.zoom')}
            onPointerDown={onZoomDragDown} onClick={resetZoom}>
            {zoomPercent}%
          </button>
          <span className={styles.separator} aria-hidden="true">·</span>
          <button type="button" className={styles.value} aria-disabled={locked}
            title={locked ? t('room.rotationLockedHint', { angle: String(angleDeg) })
              : t('room.rotation', { hotkey: formatHotkeyLabel(shortcut) })}
            onPointerDown={locked ? undefined : onAngleDragDown} onClick={locked ? undefined : turnAngle}>
            {angleDeg}°
          </button>
          <RotationLockButton className={styles.lock} />
        </span>
      }
      actions={[{ label: t('room.viewportReset'), onClick: onReset }, { label: t('room.viewportFit'), onClick: onFit }]}
    />
  )
}
