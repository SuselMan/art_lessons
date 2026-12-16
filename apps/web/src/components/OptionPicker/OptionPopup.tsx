import { BrushStrokePreview } from '../BrushStrokePreview'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'

import { IconButton } from '../Button'
import { useT } from '../../i18n'
import { prefetchBrushTextures } from '../../lib/api/brushLibrary'
import { listBrushFavorites, setBrushFavorite } from '../../lib/api/brushFavorites'
import { Icon } from '../Icon'
import { OptionPreview } from './OptionPreview'
import type { PickerOption } from './types'
import styles from './OptionPicker.module.css'

interface OptionPopupProps {
  options: readonly PickerOption[]
  value: string
  onSelect: (value: string) => void
  onDismiss: () => void
  label: string
  showHeading?: boolean
  /** From `usePopupAnchor`, owned by whichever trigger opened this list. */
  popupRef: React.RefObject<HTMLDivElement | null>
  style: React.CSSProperties
}

export function OptionPopup({
  options, value, onSelect, onDismiss, label, showHeading = false, popupRef, style,
}: OptionPopupProps) {
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])

  const t = useT()
  const hasFavorites = options.some(option => option.favoriteReference)
  const [favorites, setFavorites] = useState<Set<string> | null>(null)
  const [favoriteError, setFavoriteError] = useState('')
  const [saving, setSaving] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    if (!hasFavorites) return
    const controller = new AbortController()
    void listBrushFavorites(controller.signal).then(result => {
      if (!controller.signal.aborted) setFavorites(result)
    }).catch(() => {
      if (!controller.signal.aborted) setFavoriteError(t('gallery.loadFailed'))
    })
    return () => controller.abort()
  }, [hasFavorites, t])

  const visibleBrushes = options.flatMap(option => option.favoriteReference?.startsWith('brush:') ? [option.favoriteReference] : []).slice(0, 12).join('|')
  useEffect(() => {
    if (!visibleBrushes) return
    const controller = new AbortController()
    void prefetchBrushTextures(visibleBrushes.split('|'), controller.signal)
    return () => controller.abort()
  }, [visibleBrushes])

  const toggleFavorite = async (reference: string) => {
    if (!favorites || saving.has(reference)) return
    const favorite = !favorites.has(reference)
    setFavoriteError('')
    setSaving(current => new Set(current).add(reference))
    try {
      await setBrushFavorite(reference, favorite)
      setFavorites(current => {
        const next = new Set(current)
        if (favorite) next.add(reference)
        else next.delete(reference)
        return next
      })
    } catch {
      setFavoriteError(t('gallery.actionFailed'))
    } finally {
      setSaving(current => {
        const next = new Set(current)
        next.delete(reference)
        return next
      })
    }
  }

  const measured = style.visibility !== 'hidden'

  useLayoutEffect(() => {
    const popup = popupRef.current
    if (!measured || !popup) return

    const index = Math.max(0, options.findIndex(option => option.value === value))
    const item = itemRefs.current[index]
    if (!item) return

    // The anchor has applied its viewport height. Reveal the current option
    // before paint and scroll only the list, even when focusing by keyboard.
    item.focus({ preventScroll: true })
    const bounds = popup.getBoundingClientRect()
    const top = bounds.top + popup.clientTop
    const bottom = top + popup.clientHeight
    const itemBounds = item.getBoundingClientRect()
    const delta = itemBounds.top < top
      ? itemBounds.top - top
      : Math.max(0, itemBounds.bottom - bottom)
    if (delta) popup.scrollBy({ top: delta, behavior: 'instant' })
  }, [measured, options, popupRef, value])

  const moveFocus = (from: number, direction: 1 | -1) => {
    const next = Math.min(options.length - 1, Math.max(0, from + direction))
    itemRefs.current[next]?.focus()
  }

  const renderItem = (option: PickerOption, i: number, tile: boolean) => {
    const reference = option.favoriteReference
    const button = <button
      key={option.value}
      ref={el => { itemRefs.current[i] = el }}
      type="button"
      role={hasFavorites ? undefined : 'option'}
      data-value={option.value}
      aria-selected={hasFavorites ? undefined : option.value === value}
      aria-pressed={hasFavorites && !option.action ? option.value === value : undefined}
      className={clsx(styles.item, (option.photo || option.thumbnail) && styles.brushItem, tile && styles.itemTile, option.value === value && styles.itemSelected)}
      onClick={() => { if (option.action) option.action(); else onSelect(option.value); onDismiss() }}
    >
      <OptionPreview option={option} shape="strip" />
      <span className={styles.itemLabel}>{option.label}</span>
      {(option.photo || option.thumbnail) && <BrushStrokePreview className={styles.strokeSample} src={option.image} />}
      {option.value === value && <Icon name="check" />}
    </button>

    return reference ? (
      <div key={option.value} className={styles.favoriteRow}>
        {button}
        <IconButton
          className={styles.favorite}
          icon="star"
          size="md"
          variant="ghost"
          data-value={option.value}
          aria-label={`${t('gallery.favorite')} · ${option.label}`}
          aria-pressed={favorites?.has(reference) ?? false}
          aria-disabled={!favorites || saving.has(reference)}
          onClick={() => void toggleFavorite(reference)}
        />
      </div>
    ) : button
  }

  // (#573) Consecutive options sharing a heading form one section. Indexes are
  // kept from the flat list, so arrow keys still walk every option in order.
  const grouped = options.some(o => o.group !== undefined)
  const sections: { title: string; items: { option: PickerOption; index: number }[] }[] = []
  if (grouped) {
    options.forEach((option, index) => {
      const title = option.group ?? ''
      const last = sections[sections.length - 1]
      if (last && last.title === title) last.items.push({ option, index })
      else sections.push({ title, items: [{ option, index }] })
    })
  }

  return createPortal(
    <div
      ref={popupRef}
      className={clsx(styles.popup, grouped && styles.popupGrouped, showHeading && styles.popupWithHeading)}
      role={hasFavorites ? 'dialog' : 'listbox'}
      aria-label={label}
      style={style}
      onKeyDown={e => {
        const index = options.findIndex(o => o.value === document.activeElement?.getAttribute('data-value'))
        if (e.key === 'ArrowDown') { moveFocus(index, 1); e.preventDefault() }
        else if (e.key === 'ArrowUp') { moveFocus(index, -1); e.preventDefault() }
        else if (e.key === 'Home') { itemRefs.current[0]?.focus(); e.preventDefault() }
        else if (e.key === 'End') { itemRefs.current[options.length - 1]?.focus(); e.preventDefault() }
        else if (e.key === 'Escape') { onDismiss(); e.preventDefault(); e.stopPropagation() }
        else if (e.key === 'Tab' && !hasFavorites) { onDismiss(); e.stopPropagation() }
      }}
    >
      {showHeading && (
        <div className={styles.popupHeading}>
          <span>{label}</span>
          <IconButton icon="close" size="sm" variant="ghost" aria-label={t('common.close')} onClick={onDismiss} />
        </div>
      )}
      {favoriteError && <p role="alert">{favoriteError}</p>}
      {grouped
        ? sections.map(section => (
          <div key={section.title} role="group" aria-label={section.title} className={styles.section}>
            {section.title && <div className={styles.sectionTitle}>{section.title}</div>}
            <div className={styles.sectionGrid}>
              {section.items.map(({ option, index }) => renderItem(option, index, true))}
            </div>
          </div>
        ))
        : options.map((option, i) => renderItem(option, i, false))}
    </div>,
    document.body,
  )
}
