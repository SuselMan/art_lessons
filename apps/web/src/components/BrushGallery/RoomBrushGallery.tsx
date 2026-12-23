import { NATIVE_GALLERY_BRUSHES, galleryBrushRole, galleryBrushCategory, type BrushGalleryRole, type BrushGalleryItem } from '@grafetto/shared'
import { importedBrushes } from '../../engine/brushLibrary'
import { useEffect, useRef, useState } from 'react'
import { ApiError, api } from '../../lib/api/api'
import { currentNativeBrushPreviews, currentBrushRoom, currentBrushSelection, refreshBrushLibrary } from '../../lib/api/brushLibrary'
import { useRoomStore } from '../../stores/roomStore'
import { useT } from '../../i18n'
import { BrushGallery } from './BrushGallery'
export function RoomBrushGallery({ open, initialRole, onClose }: { open: boolean; initialRole?: BrushGalleryRole | ''; onClose: () => void }) {
  const t = useT()
  const id = useRoomStore(s => s.boardId)
  useRoomStore(s => s.brushLibraryRevision)
  const [selected, setSelected] = useState<string[]>(() => [...currentBrushSelection() ?? []])
  const [canEdit, setCanEdit] = useState(false)
  const [selectionError, setSelectionError] = useState('')
  const confirmed = useRef(selected)
  const desired = useRef(selected)
  const saving = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    if (!id || !open || saving.current || timer.current) return
    let live = true
    setCanEdit(false)
    void api('GET /api/rooms/:id/brush-selection', { params: { id } }).then(result => {
      if (!live) return
      const references = result.references ?? [...currentBrushSelection() ?? []]
      confirmed.current = desired.current = references
      setSelected(references)
      setCanEdit(result.canEdit)
    }).catch(() => { if (live) setCanEdit(false) })
    return () => { live = false }
  }, [id, open])

  async function saveSelection() {
    if (!id || saving.current) return
    saving.current = true
    let changed = false
    try {
      while (!timer.current && desired.current !== confirmed.current) {
        const references = desired.current
        if (references.length !== confirmed.current.length || references.some((ref, index) => ref !== confirmed.current[index])) {
          await api('PATCH /api/rooms/:id/brush-selection', { params: { id }, body: { references } })
          changed = true
        }
        confirmed.current = references
      }
    } catch (error) {
      if (timer.current) clearTimeout(timer.current)
      timer.current = undefined
      desired.current = confirmed.current
      setSelected(confirmed.current)
      setSelectionError(t(error instanceof ApiError && error.code === 'last_drawing_brush' ? 'gallery.lastDrawing' : 'gallery.actionFailed'))
    } finally {
      saving.current = false
      if (changed && currentBrushRoom() === id) void refreshBrushLibrary().catch(() => {
        setSelectionError(t('gallery.loadFailed'))
      })
    }
  }

  function changeSelection(reference: string, add: boolean) {
    if (!id || !canEdit) return
    const references = add ? [...new Set([...desired.current, reference])] : desired.current.filter(ref => ref !== reference)
    desired.current = references
    setSelected(references)
    setSelectionError('')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = undefined
      void saveSelection()
    }, 250)
  }

  if (!open) return null
  const selectedItems: BrushGalleryItem[] = [
    ...NATIVE_GALLERY_BRUSHES.filter(b => selected.includes(b.reference)).map(b => ({ ...b, source: 'Grafetto', favorite: false, strokePreview: currentNativeBrushPreviews()[b.tool] })),
    ...importedBrushes().filter(b => selected.includes(`brush:${b.descriptor.id}@${b.descriptor.version}`)).map(b => ({ reference: `brush:${b.descriptor.id}@${b.descriptor.version}`, name: b.name, source: b.source, role: galleryBrushRole(b), category: galleryBrushCategory(b), favorite: false, preview: b.preview, strokePreview: b.strokePreview })),
  ]
  return <BrushGallery initialRole={initialRole} selected={selected} selectedItems={selectedItems} disabled={!canEdit}
    selectionError={selectionError} onClose={onClose} onRemove={reference => changeSelection(reference, false)}
    onAdd={reference => changeSelection(reference, true)} />
}
