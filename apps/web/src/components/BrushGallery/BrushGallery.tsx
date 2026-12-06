import { useEffect, useRef, useState } from 'react'
import { NATIVE_GALLERY_BRUSHES, type BrushGalleryItem, type BrushGalleryPage, type BrushGalleryTab } from '@grafetto/shared'
import { Button, IconButton } from '../Button'
import { Modal } from '../Modal'
import { ApiError, api, apiResponse } from '../../lib/api/api'
import { importBrushFile } from '../../lib/api/brushLibrary'
import { TOOL_DISPLAY } from '../FloatingToolPanel/tools'
import { TOOL_PHOTOS } from '../../lib/tools/toolTypeImages'
import { OptionSelect } from '../OptionPicker/OptionSelect'
import { OptionGroup } from '../OptionGroup'
import { useT } from '../../i18n'
import { Tooltip } from '../Tooltip'
import { Spinner } from '../Spinner'
import { EmptyState } from '../ListState'
import { TextInput } from '../TextInput'
import styles from './BrushGallery.module.css'

const BRUSH_CREDITS: Record<string, { author: string; source: string; license: string; licenseUrl: string }> = {
  'deevad-25.01.bundle': { author: 'David Revoy', source: 'https://www.davidrevoy.com/article1060/krita-brushes-2025-01-bundle', license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  'nylnook-v2-gen.bundle': { author: 'Camille Bissuel (Nylnook)', source: 'https://github.com/nylnook/nylnook-krita-brushes', license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  'juank-manga-v1.bundle': { author: 'Juan Camilo Prada', source: 'https://juankprada.net/blog/2026/10/28/manga-brush-bundle/', license: 'CC0 1.0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' },
  'gdquest-v7.bundle': { author: 'GDQuest, GDQuest.com', source: 'https://github.com/GDQuest/krita-free-brushes', license: 'CC BY 4.0', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' },
}

export interface BrushGalleryProps { selected: readonly string[]; selectedItems?: readonly BrushGalleryItem[]; onAdd: (reference: string) => Promise<void> | void; onClose: () => void; onRemove?: (reference: string) => Promise<void> | void; disabled?: boolean; selectionError?: string }
export function BrushGallery({ selected, onAdd, onClose, onRemove, selectedItems = [], disabled, selectionError }: BrushGalleryProps) {
  const t = useT()
  const [tab, setTab] = useState<BrushGalleryTab | 'room'>('library')
  const [search, setSearch] = useState(''), [role, setRole] = useState(''), [category, setCategory] = useState('')
  const [favoriteOverrides, setFavoriteOverrides] = useState<Record<string, boolean>>({})
  const [offset, setOffset] = useState(0), [revision, setRevision] = useState(0)
  const [page, setPage] = useState<BrushGalleryPage | null>(null)
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [uploadPhase, setUploadPhase] = useState<'idle' | 'uploading' | 'converting'>('idle'), [uploadProgress, setUploadProgress] = useState(0)
  const [importResult, setImportResult] = useState<{ count: number; skipped: { name: string; reasons: string[] }[] } | null>(null)
  const file = useRef<HTMLInputElement>(null), uploadAbort = useRef<AbortController | null>(null)
  const previewPoll = useRef({ key: '', attempts: 0 })
  useEffect(() => () => uploadAbort.current?.abort(), [])
  useEffect(() => {
    if (tab !== 'room') return
    const controller = new AbortController()
    void (async () => {
      const favorites = new Set<string>()
      let offset = 0, total = 1
      while (offset < total && !controller.signal.aborted) {
        const response = await apiResponse('GET /api/brush-gallery', { query: { tab: 'favorites', offset, limit: 48 } }, { signal: controller.signal })
        const data: BrushGalleryPage = await response.json()
        data.items.forEach(item => favorites.add(item.reference)); total = data.total; offset += data.limit
      }
      if (!controller.signal.aborted) setFavoriteOverrides(v => ({ ...v, ...Object.fromEntries(selectedItems.map(item => [item.reference, favorites.has(item.reference)])) }))
    })().catch(() => { if (!controller.signal.aborted) setError(t('gallery.loadFailed')) })
    return () => controller.abort()
  }, [tab, revision, selectedItems, t])
  useEffect(() => {
    if (tab === 'room') return
    const controller = new AbortController()
    const key = JSON.stringify([tab, search, role, category, offset])
    if (previewPoll.current.key !== key) { previewPoll.current = { key, attempts: 0 }; setPage(null) }
    setError('')
    const timer = setTimeout(() => {
      void apiResponse('GET /api/brush-gallery', { query: { tab, q: search, role: role || undefined, category: category || undefined, offset, limit: 24 } }, { signal: controller.signal })
        .then(r => r.json()).then((data: BrushGalleryPage) => {
          if (controller.signal.aborted) return
          if (offset > 0 && offset >= data.total) {
            setOffset(Math.floor(Math.max(0, data.total - 1) / data.limit) * data.limit)
            return
          }
          setPage(data)
        })
        .catch(() => { if (!controller.signal.aborted) setError(t('gallery.loadFailed')) })
    }, 150)
    return () => { clearTimeout(timer); controller.abort() }
  }, [tab, search, role, category, offset, revision, t])
  useEffect(() => {
    if (tab === 'room' || !page || busy || page.items.every(item => item.strokePreview) || previewPoll.current.attempts >= 20) return
    const timer = setTimeout(() => { previewPoll.current.attempts++; setRevision(v => v + 1) }, 3000)
    return () => clearTimeout(timer)
  }, [tab, page, busy])
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true); setError('')
    try { await work(); setRevision(v => v + 1) } catch (error) { setError(t(error instanceof ApiError && error.code === 'last_drawing_brush' ? 'gallery.lastDrawing' : 'gallery.actionFailed')) }
    finally { setBusy(false) }
  }
  const brushName = (reference: string, name: string) => { const native = NATIVE_GALLERY_BRUSHES.find(b => b.reference === reference); return native ? t(TOOL_DISPLAY[native.tool].labelKey) : name }
  const items = (tab === 'room' ? selectedItems.filter(item => (!search || brushName(item.reference, item.name).toLowerCase().includes(search.toLowerCase())) && (!role || item.role === role) && (!category || item.category === category)) : page?.items ?? [])
  const filtered = Boolean(search.trim() || role || category)
  const emptyTitle = filtered ? 'gallery.emptySearch' : tab === 'favorites' ? 'gallery.emptyFavorites'
    : tab === 'uploads' ? 'gallery.emptyUploads' : tab === 'room' ? 'gallery.emptyRoom' : 'gallery.empty'
  const emptyIcon = filtered ? 'search_off' : tab === 'favorites' ? 'star'
    : tab === 'uploads' ? 'cloud_sync' : 'brush'
  return <Modal title={t('gallery.title')} onClose={onClose} size="lg" className={styles.modal}><div className={styles.body}>
    <div className={styles.tabs}><OptionGroup active={tab} onSelect={value => { setTab(value); setOffset(0) }} ariaLabel={t('gallery.title')}
      options={[{ id: 'library', label: t('gallery.library'), icon: 'folder_open' }, { id: 'favorites', label: t('gallery.favorites'), icon: 'star' }, { id: 'uploads', label: t('gallery.uploads'), icon: 'cloud_sync' }, { id: 'room', label: t('gallery.inRoom', { n: selected.length }), icon: 'group' }]} /></div>
    <div className={styles.filters}>
      <TextInput icon="search" type="search" aria-label={t('gallery.search')} placeholder={t('gallery.search')} id="brush-gallery-search" value={search} onChange={e => { setSearch(e.target.value); setOffset(0) }} />
      <div className={styles.filter}><OptionSelect showLabel label={t('gallery.role')} value={role}
        onChange={value => { setRole(value); setOffset(0) }}
        options={[{ value: '', label: t('gallery.all') }, { value: 'drawing', label: t('gallery.drawing') }, { value: 'eraser', label: t('gallery.eraser') }, { value: 'smudge', label: t('gallery.smudge') }]} /></div>
      <div className={styles.filter}><OptionSelect showLabel label={t('gallery.category')} value={category}
        onChange={value => { setCategory(value); setOffset(0) }}
        options={[{ value: '', label: t('gallery.all') }, ...(['paint', 'pencil', 'ink', 'texture', 'charcoal', 'watercolor', 'spray'] as const).map(value => ({ value, label: t(`gallery.category.${value}`) }))]} /></div>
    </div>
    <div className={styles.upload}>
      <input ref={file} type="file" hidden accept=".kpp,.bundle,.grafetto-brushes.json" onChange={e => {
        const chosen = e.target.files?.[0]; e.target.value = ''
        if (!chosen) return
        const controller = new AbortController(); uploadAbort.current = controller
        setUploadPhase('uploading'); setUploadProgress(0); setImportResult(null)
        void run(async () => { try {
          const job = await importBrushFile(chosen, value => { setUploadProgress(value); if (value >= 1) setUploadPhase('converting') }, controller.signal)
          setImportResult({ count: job.library?.brushes.length ?? 0, skipped: job.library?.skipped ?? [] })
          setTab('uploads'); setOffset(0)
        } finally { setUploadPhase('idle') } })
      }} />
      <Button size="md" variant="primary" disabled={busy} onClick={() => file.current?.click()}>{t('gallery.upload')}</Button>
      <span className={styles.formats}>{t('gallery.formats')}</span>
      {(tab === 'room' || page) && <span className={styles.count}>{t('gallery.count', { n: tab === 'room' ? selectedItems.length : page?.total ?? 0 })}</span>}
    </div>
    {uploadPhase === 'uploading' && (
      <div role="status">
        <p>{t('brushLibrary.uploading')} {Math.round(uploadProgress * 100)}%</p>
        <progress value={uploadProgress} max={1} />
        <Button size="md" variant="ghost" onClick={() => uploadAbort.current?.abort()}>{t('common.cancel')}</Button>
      </div>
    )}
    {uploadPhase === 'converting' && (
      <div className={styles.converting} role="status">
        <Spinner animation="rotate" size={24} />
        <span>{t('brushLibrary.converting')}</span>
      </div>
    )}
    {importResult && <div role="status"><p>{t('brushLibrary.imported', { n: importResult.count })}</p>{importResult.skipped.length > 0 && <details><summary>{t('brushLibrary.skipped', { n: importResult.skipped.length })}</summary><ul>{importResult.skipped.map((b, i) => <li key={i}>{b.name}: {b.reasons.join('; ')}</li>)}</ul></details>}</div>}
    {(error || selectionError) && <p role="alert">{error || selectionError}</p>}
    {tab !== 'room' && !page && !error && (
      <div className={styles.loading} role="status" aria-label={t('gallery.loading')}>
        <Spinner animation="rotate" />
      </div>
    )}
    {(tab === 'room' || page) && <>
      {items.length === 0 && !error && (
        <EmptyState icon={emptyIcon} message={t(emptyTitle)} />
      )}
      <div className={tab === 'uploads' ? `${styles.list} ${styles.uploadsList}` : styles.list}>{items.map(item => {
        const credit = BRUSH_CREDITS[item.source]
        return <div key={item.reference} className={styles.row}>
          <IconButton icon="star" size="md" variant="ghost" aria-label={t('gallery.favorite')} title={t('gallery.favorite')} aria-pressed={favoriteOverrides[item.reference] ?? item.favorite} disabled={busy} onClick={() => void run(async () => { const favorite = !(favoriteOverrides[item.reference] ?? item.favorite); await api('PATCH /api/brush-gallery/favorites', { body: { reference: item.reference, favorite } }); setFavoriteOverrides(v => ({ ...v, [item.reference]: favorite })) })} />
          {(item.preview || TOOL_PHOTOS[item.reference.slice(7)]) ? <img className={`${styles.artwork} ${item.reference.startsWith('native:') ? styles.nativeArtwork : ''}`} src={item.preview || TOOL_PHOTOS[item.reference.slice(7)]} alt="" loading="lazy" /> : <span className={styles.artwork} />}
          <div className={styles.name}>
            <strong title={brushName(item.reference, item.name)}>{brushName(item.reference, item.name)}</strong>
            {credit && <Tooltip placement="below" interactiveLabel={t('gallery.credit')} content={<span className={styles.credit}>
              <strong>{credit.author}</strong>
              <span>{t('gallery.adapted')}</span>
              <span><a href={credit.source} target="_blank" rel="noopener noreferrer">{t('gallery.source')}</a>{' · '}<a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{credit.license}</a></span>
            </span>}>
              <IconButton icon="info" size="md" variant="ghost" aria-label={t('gallery.credit')} />
            </Tooltip>}
          </div>
          {item.strokePreview ? <img className={styles.stroke} src={item.strokePreview} alt="" loading="lazy" /> : <span className={styles.stroke} />}
          <Button className={styles.roomAction} size="md" variant="secondary" disabled={disabled || selected.includes(item.reference) && (!onRemove || selected.length === 1)} onClick={() => { if (selected.includes(item.reference) && onRemove) void onRemove(item.reference); else void onAdd(item.reference) }}>{t(selected.includes(item.reference) ? onRemove ? 'gallery.remove' : 'gallery.added' : 'gallery.add')}</Button>
          {tab === 'uploads' && <IconButton icon="delete" size="md" variant="ghost" aria-label={t('gallery.deleteUpload')} title={t('gallery.deleteUpload')} disabled={busy} onClick={() => void run(() => api('DELETE /api/brush-gallery/uploads', { body: { reference: item.reference } }))} />}
        </div>
      })}</div>
      {tab !== 'room' && page && page.total > page.limit && <div className={styles.pagination}><Button size="md" variant="ghost" disabled={offset === 0} onClick={() => setOffset(v => Math.max(0, v - 24))}>{t('gallery.previous')}</Button><Button size="md" variant="ghost" disabled={offset + page.limit >= page.total} onClick={() => setOffset(v => v + 24)}>{t('gallery.next')}</Button></div>}
    </>}
  </div></Modal>
}
