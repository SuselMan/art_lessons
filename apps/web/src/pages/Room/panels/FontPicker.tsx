import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../../components/Icon'
import { TextInput } from '../../../components/TextInput'
import { useT } from '../../../i18n'
import { bundled, fontLabel, google, importFont, listDeviceFonts, localFonts, previewFont, queryFonts, recent } from './textFonts'
import styles from './FontPicker.module.css'

const catalog = [...google.keys()].filter(name => !bundled.includes(name)).map(name => 'google:' + name)
const lacksCyrillic = (id: string) => id.startsWith('google:') && google.get(id.slice(7))?.[0] === false

function Sample({ id, sample }: { id: string; sample: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const t = useT()
  const [family, setFamily] = useState<string>()
  useEffect(() => {
    let timer: number
    let task: AbortController | undefined
    const reset = () => {
      clearTimeout(timer)
      task?.abort()
    }
    const observer = new IntersectionObserver(([entry]) => {
      reset()
      setFamily(undefined)
      if (!entry.isIntersecting) return
      timer = window.setTimeout(async () => {
        const job = new AbortController()
        task = job
        try {
          const face = await previewFont(id, job.signal)
          await document.fonts.load('20px ' + face, sample)
          if (!job.signal.aborted) setFamily(face)
        } catch { if (!job.signal.aborted) setFamily('') }
      }, id.startsWith('google:') || id.startsWith('device:') ? 180 : 0)
    })
    observer.observe(ref.current!)
    return () => { observer.disconnect(); reset() }
  }, [id, sample])
  return <span ref={ref} className={styles.sample} style={{ fontFamily: family || undefined }}>
    {family === undefined ? '…' : family ? sample : t('room.noPreview')}
  </span>
}

export function FontPicker({ font, value, choose, close }: {
  font: string; value: string; choose: (id: string) => void; close: () => void
}) {
  const t = useT()
  const file = useRef<HTMLInputElement>(null)
  const [query, search] = useState('')
  const [filters, showFilters] = useState(false)
  const [cyrillic, filter] = useState(false)
  const [local, setLocal] = useState(localFonts)
  const [error, setError] = useState('')
  const [limit, setLimit] = useState(40)
  const sample = Array.from(value.trim().replace(/\s+/g, ' ')).slice(0, 48).join('')
  const russian = /\p{Script=Cyrillic}/u.test(value)
  const term = query.trim().toLowerCase()
  const label = (id: string) => id ? fontLabel(id) : t('room.systemFont')
  const matches = (id: string) => label(id).toLowerCase().includes(term) && !(cyrillic && lacksCyrillic(id))
  const results = catalog.filter(matches)
  if (russian && !cyrillic) results.sort((a, b) => Number(lacksCyrillic(a)) - Number(lacksCyrillic(b)))
  const device = ['', ...local].filter(matches)
  const builtin = bundled.filter(matches)
  const row = (id: string) => {
    const unsupported = russian && lacksCyrillic(id)
    const name = label(id)
    return <button key={id} className={styles.item} aria-label={name} aria-pressed={font === id} onClick={() => choose(id)}>
      <span className={styles.details}>
        <span className={styles.name}>{name}</span>
        <Sample id={id} sample={unsupported || !sample ? name : sample} />
        {unsupported && <span className={styles.name}>{t('room.noCyrillic')}</span>}
      </span>
      {font === id && <Icon name="check" />}
    </button>
  }
  return <div data-font-picker className={styles.picker}>
    <div className={styles.bar}>
      <button aria-label={t('common.close')} onClick={close} autoFocus><Icon name="chevron_left" /></button>
      <TextInput type="search" aria-label={t('room.fontSearch')} placeholder={t('room.fontSearch')}
        value={query} onChange={e => { search(e.target.value); setLimit(40) }} />
      <button aria-label={t('room.fontFilters')} aria-expanded={filters} aria-pressed={cyrillic}
        onClick={() => showFilters(!filters)}><Icon name="tune" /></button>
    </div>
    {filters && <label className={styles.filter}><input type="checkbox" checked={cyrillic}
      onChange={e => { filter(e.target.checked); setLimit(40) }} />Google Fonts · {t('room.cyrillic')}</label>}
    {error && <span role="alert">{error}</span>}
    <div className={styles.list} key={JSON.stringify([term, cyrillic])} onScroll={e => {
      const el = e.currentTarget
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 450) setLimit(limit + 40)
    }}>
      {!term && recent.some(matches) && <><h3>{t('room.recentFonts')}</h3>{recent.filter(matches).map(row)}</>}
      {!!builtin.length && <><h3>Grafetto</h3>{builtin.map(row)}</>}
      {(!term || !!device.length) && <><h3>{t('room.deviceFonts')}</h3>
        {!term && <>
          {queryFonts && !local.some(id => id.startsWith('device:')) && <button onClick={async () => {
            setError('')
            try {
              if (!(await listDeviceFonts()).length) throw Error()
              setLocal(localFonts())
            } catch { setError(t('room.fontAccessError')) }
          }}>{t('room.fontAccess')}</button>}
          <button onClick={() => file.current?.click()}><Icon name="add" />{t('room.fontFile')}</button>
          <input hidden ref={file} type="file" accept=".ttf,.otf,.woff,.woff2" onChange={async e => {
            const selected = e.target.files?.[0]
            e.target.value = ''
            if (!selected) return
            try { choose(await importFont(selected)) } catch { setError(t('room.missingFont')) }
          }} />
        </>}
        {device.slice(0, limit).map(row)}
      </>}
      {!!results.length && device.length <= limit && <><h3>Google Fonts</h3>{results.slice(0, limit).map(row)}</>}
      {!results.length && !builtin.length && !device.length && <p role="status">{t('room.noFonts')}</p>}
    </div>
  </div>
}
