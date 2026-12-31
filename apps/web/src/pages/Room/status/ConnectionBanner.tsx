import { useState } from 'react'
import styles from './ConnectionBanner.module.css'
import { openFeedback } from '../../../components/Feedback/openFeedback'
import { useT } from '../../../i18n'
import { Notice } from '../../../components/Notice'
import { connectionNotice, type ConnectionNoticeInput } from '../net/connectionNotice'

/** See ConnectionNoticeInput — the wording lives in connectionNotice.ts, and
 *  the field-by-field reasoning with it. */
type ConnectionBannerProps = ConnectionNoticeInput & {
  held?: number
  separate?: () => void
  fork?: () => void
  save?: () => void
}

const dismissKey = 'grafetto.offlineNoticeDismissed'

// Only mute connection drops. Conflicts and stalled uploads still need attention.
export function ConnectionBanner(props: ConnectionBannerProps): React.JSX.Element | null {
  const t = useT()
  const [dismissed, setDismissed] = useState(() => {
    try { return sessionStorage.getItem(dismissKey) === '1' } catch { return false }
  })
  function dismiss() {
    setDismissed(true)
    try { sessionStorage.setItem(dismissKey, '1') } catch { /* Still hidden until unmount. */ }
  }
  const notice = connectionNotice(props)
  if (props.connected && props.held && props.save) {
    return <Notice className={styles.conflict} variant="warning" icon="cloud_sync" role="status"
      message={t('room.connection.held', { n: props.held })}
      actions={[
        ...(props.separate ? [{ label: t('room.connection.separate'), onClick: props.separate }] : []),
        ...(props.fork ? [{ label: t('room.connection.fork'), onClick: props.fork }] : []),
        { label: t('room.connection.export'), onClick: props.save },
      ]} />
  }
  if (!notice || (!props.connected && dismissed)) return null

  return (
    <Notice
      className={props.connected ? undefined : styles.offline}
      variant="warning"
      icon={props.connected ? 'cloud_sync' : 'cloud_off'}
      role="status"
      onDismiss={props.connected ? undefined : dismiss}
      message={t(notice.key, { n: notice.n })}
      action={props.connected ? undefined : { label: t('feedback.title'), onClick: () => openFeedback(false) }}
    />
  )
}
