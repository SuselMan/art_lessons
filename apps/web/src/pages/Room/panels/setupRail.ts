import { useLayoutEffect, useRef } from 'react'
import type { Shortcut } from '../tools/quickSetups'

// One 44px button plus its gap. The viewport fits a whole number of steps,
// so a button can wrap completely outside the clip without a duplicate.
const step = 52
const offsets = new WeakMap<HTMLElement, number>()

function centre(list: HTMLElement) {
  return Math.floor((list.clientHeight - step) / (2 * step)) * step
}

function render(list: HTMLElement, offset: number) {
  const buttons = list.querySelectorAll<HTMLElement>('[data-setup-slot]')
  const period = buttons.length * step
  const height = list.clientHeight
  const loop = period > height
  list.toggleAttribute('data-loop', loop)
  const position = loop ? ((offset % period) + period) % period : 0
  offsets.set(list, position)
  const radius = (height + step) / Math.PI
  buttons.forEach((button, i) => {
    const top = i * step
    const wrap = Math.floor((top - position + step * 1.5) / period)
    const shift = step / 2 - position - wrap * period
    button.style.translate = loop ? '0 ' + shift + 'px' : ''
    // Project the artwork onto the drum, keeping the hit targets evenly spaced.
    const distance = top + shift + step / 2 - height / 2
    const angle = Math.min(Math.PI / 2, Math.abs(distance) / radius)
    const facing = Math.cos(angle)
    button.style.setProperty('--wheel-opacity', String(Math.min(1, facing * 1.35)))
    const bend = (Math.sign(distance) * radius * Math.sin(angle) - distance) * .32
    button.style.setProperty('--wheel-face', loop
      ? 'translateY(' + bend + 'px) scale(' + (.88 + facing * .12) + ', ' + (facing ** .55) + ')'
      : 'none')
  })
}

export function scrollRail(list: HTMLElement, delta: number) {
  if (list.hasAttribute('data-loop')) render(list, (offsets.get(list) ?? 0) + delta)
}

export function useSetupRail(items: Shortcut[], floating: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const previous = useRef(items)
  useLayoutEffect(() => {
    const list = ref.current
    const old = previous.current
    previous.current = items
    if (!list) return
    const added = items.length > old.length ? items.findIndex(item => !old.includes(item)) : -1
    const resize = () => render(list, offsets.get(list) ?? 0)
    if (added >= 0) render(list, added * step - centre(list))
    else resize()
    const observer = new ResizeObserver(resize)
    observer.observe(list)
    function wheel(event: WheelEvent) {
      if (!list?.hasAttribute('data-loop') || event.ctrlKey || !event.deltaY) return
      event.preventDefault()
      event.stopPropagation()
      if (list.querySelector('[data-dragging=true]')) return
      const scale = event.deltaMode === 1 ? step / 3 : event.deltaMode === 2 ? list.clientHeight : 1
      scrollRail(list, event.deltaY * scale)
    }
    function focus(event: FocusEvent) {
      const button = event.target
      if (!list || !(button instanceof HTMLElement) || !button.matches(':focus-visible')) return
      const y = button.getBoundingClientRect().top - list.getBoundingClientRect().top
      if (y < 4 || y + 48 > list.clientHeight) scrollRail(list, y + 22 - step - centre(list))
    }
    // A swipe can also start in the gap between buttons.
    let gap: { pointerId: number; y: number } | undefined
    function down(event: PointerEvent) {
      if (!list || event.target !== list || !list.hasAttribute('data-loop') || !event.isPrimary || event.button !== 0) return
      list.setPointerCapture(event.pointerId)
      gap = { pointerId: event.pointerId, y: event.clientY }
    }
    function move(event: PointerEvent) {
      if (!list || gap?.pointerId !== event.pointerId || event.target !== list || !event.buttons) return
      scrollRail(list, gap.y - event.clientY)
      gap.y = event.clientY
    }
    list.addEventListener('pointerdown', down)
    list.addEventListener('pointermove', move)
    list.addEventListener('wheel', wheel, { passive: false })
    list.addEventListener('focusin', focus)
    return () => {
      observer.disconnect()
      list.removeEventListener('pointerdown', down)
      list.removeEventListener('pointermove', move)
      list.removeEventListener('wheel', wheel)
      list.removeEventListener('focusin', focus)
    }
  }, [items, floating])
  return ref
}
