import { BrushStrokePreview } from '../BrushStrokePreview'
import { useEffect, useState } from 'react'
import { NATIVE_GALLERY_BRUSHES, galleryBrushRole, galleryBrushCategory, type BrushGalleryItem, type BrushLibrary } from '@grafetto/shared'
import { Button } from '../Button'
import { api } from '../../lib/api/api'
import { TOOL_DISPLAY } from '../FloatingToolPanel/tools'
import { brushPhoto, TOOL_PHOTOS } from '../../lib/tools/toolTypeImages'
import { Icon } from '../Icon'
import { useT } from '../../i18n'
import { BrushGallery } from './BrushGallery'
import styles from './BrushGallery.module.css'
export function BrushSetPicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const t = useT(), [open, setOpen] = useState(false)
  const [library, setLibrary] = useState<BrushLibrary | null>(null), [error, setError] = useState(false)
  useEffect(() => {
    let live = true
    if (!value.length) { setLibrary(null); return }
    setError(false)
    void api('POST /api/brush-gallery/resolve', { body: { references: value } }).then(data => { if (live) setLibrary(data) }).catch(() => { if (live) setError(true) })
    return () => { live = false }
  }, [value])
  const selectedItems: BrushGalleryItem[] = [
    ...NATIVE_GALLERY_BRUSHES.filter(b => value.includes(b.reference)).map(b => ({ ...b, source: 'Grafetto', favorite: false, strokePreview: library?.nativePreviews?.[b.tool] })),
    ...library?.brushes.map(b => ({ reference: `brush:${b.descriptor.id}@${b.descriptor.version}`, name: b.name, source: b.source, role: galleryBrushRole(b), category: galleryBrushCategory(b), favorite: false, preview: b.preview, strokePreview: b.strokePreview })) ?? [],
  ]
  return <section aria-label={t('gallery.title')}>
    {error && <p role="alert">{t('gallery.loadFailed')}</p>}
    {NATIVE_GALLERY_BRUSHES.filter(b => value.includes(b.reference)).map(b => <div className={styles.row} key={b.reference}><img className={`${styles.artwork} ${styles.nativeArtwork}`} src={TOOL_PHOTOS[b.reference.slice(7)]} alt="" /><span className={styles.name}>{t(TOOL_DISPLAY[b.tool].labelKey)}</span><BrushStrokePreview className={styles.stroke} src={library?.nativePreviews?.[b.tool]} /><Button size="md" variant="ghost" disabled={value.length === 1} onClick={() => onChange(value.filter(v => v !== b.reference))}>{t('gallery.remove')}</Button></div>)}
    {library?.brushes.map(brush => {
      const ref = `brush:${brush.descriptor.id}@${brush.descriptor.version}`
      const photo = brushPhoto(ref)
      const artwork = photo || brush.preview
      return <div className={styles.row} key={ref}>{artwork && <img className={`${styles.artwork} ${photo ? styles.nativeArtwork : ''}`} src={artwork} alt="" />}<span className={styles.name} title={brush.name}>{brush.name}</span><BrushStrokePreview className={styles.stroke} src={brush.strokePreview} /><Button size="md" variant="ghost" disabled={value.length === 1} onClick={() => onChange(value.filter(v => v !== ref))}>{t('gallery.remove')}</Button></div>
    })}
    <Button size="md" variant="secondary" onClick={() => setOpen(true)}><Icon name="add" />{t('gallery.more')}</Button>
    {open && <BrushGallery selected={value} selectedItems={selectedItems} onRemove={reference => onChange(value.filter(v => v !== reference))} onClose={() => setOpen(false)} onAdd={reference => onChange([...new Set([...value, reference])])} />}
  </section>
}
