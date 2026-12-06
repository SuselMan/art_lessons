import { cloneElement, useCallback, useId, useEffect, useRef, useState, type ComponentPropsWithRef, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { useLongPress } from '../lib/input/useLongPress'
import { usePopupAnchor } from '../lib/input/usePopupAnchor'
import styles from './Tooltip.module.css'

interface TooltipProps {
  content: ReactNode
  children: ReactElement<{ 'aria-describedby'?: string; 'aria-expanded'?: boolean; 'aria-controls'?: string; onClick?: () => void }>
  touch?: { label: string; tap?: boolean; hold?: boolean }
  interactiveLabel?: string
  placement?: 'above' | 'below' | 'left' | 'right' | 'auto'
}

/** Shared hover/focus/tap help, portaled above dialogs and clamped to the viewport. */
export function Tooltip({ content, children, touch, interactiveLabel, placement = 'auto' }: TooltipProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const touchInput = useRef(false)
  const heldForTooltip = useRef(false)
  const timer = useRef<number>(undefined)
  const buttonRef = useRef<HTMLElement>(null)
  const [touchLabel, setTouchLabel] = useState<string>()
  const dismiss = useCallback(() => {
    window.clearTimeout(timer.current)
    setOpen(false)
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const showTouch = () => {
    window.clearTimeout(timer.current)
    setTouchLabel(touch?.label)
    setOpen(true)
    timer.current = window.setTimeout(dismiss, 1200)
  }
  const { onPointerDown: startHold } = useLongPress({ onLongPress: () => {
    heldForTooltip.current = true
    showTouch()
  } })
  const tip = touchLabel ?? content
  const { triggerRef, popupRef, style } = usePopupAnchor<HTMLElement, HTMLSpanElement>(open, dismiss, {
    placement, align: 'center', remeasureKey: tip, triggerRef: touch ? buttonRef : undefined,
    dismissOnUnrelatedScroll: !touch,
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
  const show = () => {
    window.clearTimeout(timer.current)
    setTouchLabel(undefined)
    setOpen(true)
  }
  return (
    <span ref={touch ? el => { buttonRef.current = (el?.firstElementChild ?? null) as HTMLElement | null } : triggerRef}
      className={touch ? styles.buttonTrigger : styles.trigger}
      onPointerDownCapture={touch ? event => {
        heldForTooltip.current = false
        touchInput.current = event.pointerType !== 'mouse'
        if (touchInput.current && touch.hold) startHold(event)
      } : undefined}
      onClickCapture={touch?.hold ? event => {
        // A touch browser can synthesize its click after the pointerup task.
        if (!heldForTooltip.current || event.detail === 0) return
        heldForTooltip.current = false
        event.preventDefault()
        event.stopPropagation()
      } : undefined}
      onContextMenu={touch?.hold ? event => { if (touchInput.current) event.preventDefault() } : undefined}
      onPointerEnter={event => { if (event.pointerType === 'mouse') show() }}
      onPointerLeave={event => { if (event.pointerType === 'mouse') dismiss() }}
      onFocus={event => {
        if (!touch || event.target.matches(':focus-visible')) show()
      }} onBlur={dismiss}
      onClick={event => {
        if (!touch) show()
        else if (touch.tap && touchInput.current && event.detail > 0) showTouch()
      }}
      onKeyDownCapture={event => {
        if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dismiss() }
      }}
    >
      {cloneElement(children, { 'aria-describedby': open ? [children.props['aria-describedby'], id].filter(Boolean).join(' ') : children.props['aria-describedby'] })}
      {open && createPortal(<span ref={popupRef} id={id} role="tooltip" className={styles.tip} style={style}>{tip}</span>, document.body)}
    </span>
  )
}

interface TooltipButtonProps extends ComponentPropsWithRef<'button'> {
  title: string
  tapTooltip?: boolean
  holdTooltip?: boolean
  touchLabel?: string
  tooltipPlacement?: TooltipProps['placement']
}

export function TooltipButton({
  title, tapTooltip = false, holdTooltip = true, touchLabel, tooltipPlacement, ...button
}: TooltipButtonProps) {
  return (
    <Tooltip content={title} placement={tooltipPlacement}
      touch={{ label: touchLabel ?? button['aria-label'] ?? title, tap: tapTooltip, hold: holdTooltip }}>
      <button {...button} />
    </Tooltip>
  )
}
