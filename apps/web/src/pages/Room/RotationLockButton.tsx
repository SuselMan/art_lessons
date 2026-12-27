import clsx from 'clsx'

import { Icon } from '../../components/Icon'
import { useT } from '../../i18n'
import { useRoomStore } from '../../stores/roomStore'
import styles from './Room.module.css'

export function RotationLockButton({ className }: { className?: string }) {
  const t = useT()
  const locked = useRoomStore(s => s.rotationLocked)
  const setLocked = useRoomStore(s => s.setRotationLocked)
  const label = t(locked ? 'room.rotationUnlock' : 'room.rotationLock')

  return (
    <button
      type="button"
      className={clsx(styles.rotationLockBtn, locked && styles.rotationLockBtnOn, className)}
      onClick={() => setLocked(!locked)}
      aria-pressed={locked}
      title={label}
      aria-label={label}
    >
      <Icon name={locked ? 'lock' : 'lock_open'} />
    </button>
  )
}
