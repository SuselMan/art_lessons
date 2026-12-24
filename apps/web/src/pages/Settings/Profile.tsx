import { useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import type { Me } from '@grafetto/shared'

import { AppHeader } from '../../components/AppHeader'
import { Avatar } from '../../components/Avatar'
import { Button } from '../../components/Button'
import { Spinner } from '../../components/Spinner'
import { TextInput } from '../../components/TextInput'
import { useT } from '../../i18n'
import { saveProfile } from '../../lib/api/api'
import { isLoggedIn, ME_QUERY_KEY, useAuth } from '../../lib/api/authState'
import styles from './Settings.module.css'
import profile from './Profile.module.css'

async function cropPhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('invalid image')
  }
  const image = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas unavailable')
    const side = Math.min(image.width, image.height)
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256)
    return canvas.toDataURL('image/webp', 0.92)
  } finally {
    image.close()
  }
}

export function Profile() {
  const { me, loading } = useAuth()
  if (loading) return <Spinner />
  if (!isLoggedIn(me)) return <Navigate to="/login?next=/profile" replace />
  return <ProfileForm key={me.userId} me={me} />
}

function ProfileForm({ me }: { me: Me & { email: string } }) {
  const t = useT()
  const client = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(me.name ?? '')
  const [bio, setBio] = useState(me.bio ?? '')
  const [photo, setPhoto] = useState(me.avatar ?? null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<'saved' | 'invalid' | 'error' | null>(null)
  const fallback = me.email.split('@')[0]
  const changedPhoto = photo !== (me.avatar ?? null)
  const dirty = changedPhoto || name.trim() !== (me.name ?? '') || bio.trim() !== (me.bio ?? '')

  async function choose(file: File) {
    setBusy(true)
    setStatus(null)
    try {
      setPhoto(await cropPhoto(file))
    } catch {
      setStatus('invalid')
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!dirty || busy) return
    setBusy(true)
    setStatus(null)
    try {
      const updated = await saveProfile({ name, bio, ...(changedPhoto && { avatar: photo }) })
      client.setQueryData(ME_QUERY_KEY, updated)
      client.setQueryData(['participantProfile', updated.userId], { avatar: updated.avatar, bio: updated.bio })
      setPhoto(updated.avatar ?? null)
      setName(updated.name ?? '')
      setBio(updated.bio ?? '')
      setStatus('saved')
    } catch {
      setStatus('error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.page}>
      <AppHeader />
      <form className={`${styles.card} ${profile.card}`} onSubmit={event => { event.preventDefault(); void save() }}>
        <h1 className={styles.heading}>{t('nav.profile')}</h1>
        <div className={profile.photoRow}>
          <Avatar className={profile.preview} name={name.trim() || fallback} userId={me.userId} src={photo} />
          <div className={styles.section}>
            <div className={profile.actions}>
              <input hidden ref={input} type="file" accept="image/jpeg,image/png,image/webp"
                onChange={event => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (file) void choose(file)
                }} />
              <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
                {t(photo ? 'profile.change' : 'profile.upload')}
              </Button>
              {photo && <Button variant="ghost" disabled={busy} onClick={() => { setPhoto(null); setStatus(null) }}>
                {t('profile.remove')}
              </Button>}
            </div>
            <p className={styles.hint}>{t('profile.hint')}</p>
          </div>
        </div>
        <TextInput label={t('profile.name')} description={t('profile.visibility')} autoComplete="nickname"
          value={name} placeholder={fallback} maxLength={64} disabled={busy}
          onChange={event => { setName(event.target.value); setStatus(null) }} />
        <div className={styles.section}>
          <label className={profile.label} htmlFor="bio">{t('profile.bio')}</label>
          <textarea id="bio" className={profile.bio} rows={4} maxLength={500} disabled={busy}
            value={bio} onChange={event => { setBio(event.target.value); setStatus(null) }} />
          <div className={profile.caption}>
            <span>{t('profile.bioVisibility')}</span><span>{bio.length}/500</span>
          </div>
        </div>
        <div className={profile.actions}>
          <Button type="submit" disabled={!dirty || busy}>{t('profile.save')}</Button>
          {status === 'saved' && <span role="status" className={styles.hint}>{t('profile.saved')}</span>}
          {status && status !== 'saved' && <span role="alert" className={profile.error}>{t(`profile.${status}`)}</span>}
        </div>
      </form>
    </div>
  )
}
