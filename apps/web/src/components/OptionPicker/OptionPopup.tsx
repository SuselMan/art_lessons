import { BrushStrokePreview } from '../BrushStrokePreview'
import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'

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
  /** From `usePopupAnchor`, owned by whichever trigger opened this list. */
  popupRef: React.RefObject<HTMLDivElement | null>
  style: React.CSSProperties
}

/** The list both tool-type pickers drop down — the one piece they genuinely
 *  share (the triggers themselves have nothing in common: a full-width select
 *  row and a 40 px toolbar button). Rendered as a real `listbox`, not a menu
 *  of actions: these options have a current value, and a screen reader has to
 *  be told which one it is. */
export function OptionPopup({
  options, value, onSelect, onDismiss, label, popupRef, style,
}: OptionPopupProps) {
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])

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

  const renderItem = (option: PickerOption, i: number, tile: boolean) => (
    <button
      key={option.value}
      ref={el => { itemRefs.current[i] = el }}
      type="button"
      role="option"
      data-value={option.value}
      aria-selected={option.value === value}
      className={clsx(styles.item, (option.photo || option.thumbnail) && styles.brushItem, tile && styles.itemTile, option.value === value && styles.itemSelected)}
      onClick={() => { if (option.action) option.action(); else onSelect(option.value); onDismiss() }}
    >
      <OptionPreview option={option} shape="strip" />
      <span className={styles.itemLabel}>{option.label}</span>
      {(option.photo || option.thumbnail) && <BrushStrokePreview className={styles.strokeSample} src={option.image} />}
      {option.value === value && <Icon name="check" />}
    </button>
  )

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
      className={clsx(styles.popup, grouped && styles.popupGrouped)}
      role="listbox"
      aria-label={label}
      style={style}
      onKeyDown={e => {
        const index = options.findIndex(o => o.value === document.activeElement?.getAttribute('data-value'))
        if (e.key === 'ArrowDown') { moveFocus(index, 1); e.preventDefault() }
        else if (e.key === 'ArrowUp') { moveFocus(index, -1); e.preventDefault() }
        else if (e.key === 'Home') { itemRefs.current[0]?.focus(); e.preventDefault() }
        else if (e.key === 'End') { itemRefs.current[options.length - 1]?.focus(); e.preventDefault() }
        else if (e.key === 'Escape') { onDismiss(); e.preventDefault(); e.stopPropagation() }
        else if (e.key === 'Tab') { onDismiss(); e.stopPropagation() }
      }}
    >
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
