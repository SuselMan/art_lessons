import { cloneElement, useCallback, useId, useState, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { usePopupAnchor } from '../lib/input/usePopupAnchor'
import styles from './Tooltip.module.css'

interface TooltipProps {
  content: ReactNode
  children: ReactElement<{ 'aria-describedby'?: string; 'aria-expanded'?: boolean; 'aria-controls'?: string; onClick?: () => void }>
  interactiveLabel?: string
  placement?: 'above' | 'below' | 'left' | 'right' | 'auto'
}

/** Shared hover/focus/tap help, portaled above dialogs and clamped to the viewport. */
export function Tooltip({ content, children, interactiveLabel, placement = 'auto' }: TooltipProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const dismiss = useCallback(() => setOpen(false), [])
  const { triggerRef, popupRef, style } = usePopupAnchor<HTMLSpanElement, HTMLSpanElement>(open, dismiss, {
    placement, align: 'center', remeasureKey: content,
  })
  if (interactiveLabel) {
    return (
      <span ref={triggerRef} className={styles.trigger}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) dismiss() }}
        onKeyDownCapture={event => {
          if (!open || event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          triggerRef.current?.querySelector('button')?.focus()
          dismiss()
        }}
      >
        {cloneElement(children, { 'aria-expanded': open, 'aria-controls': open ? id : undefined, onClick: () => setOpen(!open) })}
        {open && <span ref={popupRef} id={id} role="region" aria-label={interactiveLabel} className={`${styles.tip} ${styles.interactive}`} style={style}>{content}</span>}
      </span>
    )
  }
  return (
    <span ref={triggerRef} className={styles.trigger}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setOpen(true) }}
      onPointerLeave={event => { if (event.pointerType === 'mouse') setOpen(false) }}
      onFocus={() => setOpen(true)} onBlur={dismiss}
      onClick={() => setOpen(true)}
      onKeyDownCapture={event => {
        if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismiss() }
      }}
    >
      {cloneElement(children, { 'aria-describedby': open ? [children.props['aria-describedby'], id].filter(Boolean).join(' ') : children.props['aria-describedby'] })}
      {open && createPortal(<span ref={popupRef} id={id} role="tooltip" className={styles.tip} style={style}>{content}</span>, document.body)}
    </span>
  )
}
