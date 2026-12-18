import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n'
import { api } from '../../lib/api/api'
import { APP_VERSION } from '../../lib/browser/appVersion'
import { Tooltip } from '../Tooltip'
import { Button, IconButton } from '../Button'
import { Modal } from '../Modal'
import { TextInput } from '../TextInput'
import styles from './Feedback.module.css'

function environment(connected: boolean | null) {
  const ua = navigator.userAgent
  const browser = ua.match(/Edg\/\d+|Firefox\/\d+/)?.[0] ?? ua.match(/Chrome\/\d+|Safari\/\d+/)?.[0] ?? 'Other'
  const os = ua.match(/Android|iPhone|iPad|Windows|Macintosh|Linux/)?.[0] ?? 'Other'
  return [APP_VERSION, browser, os, connected == null ? (navigator.onLine ? 'online' : 'offline') : connected ? 'connected' : 'disconnected'].join(' · ')
}

export function Feedback() {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState('problem')
  const [body, setBody] = useState('')
  const [contact, setContact] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [receipt, setReceipt] = useState<number>()
  const key = useRef('')
  useEffect(() => {
    function show(event: Event) {
      setInfo(environment((event as CustomEvent<boolean | null>).detail))
      setOpen(true)
    }
    window.addEventListener('grafetto:feedback', show)
    return () => window.removeEventListener('grafetto:feedback', show)
  }, [])
  if (!open) return null
  function close() {
    setOpen(false)
    setReceipt(undefined)
  }
  async function send() {
    if (busy || !body.trim()) return
    setBusy(true)
    setError(false)
    try {
      key.current ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('')
      const { id } = await api('POST /api/feedback', { body: {
        requestId: key.current, kind, body, contact, diagnostics: info,
      } })
      setReceipt(id)
      setBody('')
      setContact('')
      setKind('problem')
      key.current = ''
    } catch { setError(true) } finally { setBusy(false) }
  }
  return (
    <Modal title={t('feedback.title')} onClose={close}>
      {receipt ? <div className={styles.form} role="status">{t('feedback.thanks')} #{receipt}
        <Button onClick={close}>{t('feedback.close')}</Button></div> : (
        <form className={styles.form} onChange={() => { key.current = '' }} onSubmit={e => { e.preventDefault(); void send() }}>
          <div className={styles.options}>
            {(['problem', 'idea', 'review'] as const).map(item =>
              <Button key={item} size="sm" disabled={busy} aria-pressed={kind === item}
                variant={kind === item ? 'primary' : 'subtle'}
                onClick={() => { key.current = ''; setKind(item) }}>{t(`feedback.${item}`)}</Button>)}
          </div>
          <label>{kind === 'problem' ? t('feedback.problemHint') : t('feedback.message')}
            <textarea required disabled={busy} rows={5} value={body} maxLength={4000} onChange={e => setBody(e.target.value)} />
          </label>
          <TextInput label={t('feedback.contact')} disabled={busy} maxLength={200} value={contact} onChange={e => setContact(e.target.value)} />
          <div className={styles.details}>
            <span>{t('feedback.details')}</span>
            <Tooltip placement="above" content={<>{t('feedback.detailsHint')}<br />{info}</>}>
              <IconButton icon="info" variant="ghost" aria-label={t('feedback.detailsHint')} />
            </Tooltip>
          </div>
          {error && <span role="alert">{t('feedback.error')}</span>}
          <Button type="submit" disabled={busy || !body.trim()}>{busy ? '…' : t('feedback.send')}</Button>
        </form>
      )}
    </Modal>
  )
}
