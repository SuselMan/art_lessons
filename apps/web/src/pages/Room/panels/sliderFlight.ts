import type { QuickSlider } from '../tools/quickSetups'

// Match a freshly saved value with its own destination, including when
// adding a shortcut reveals another page or changes the rail layout.
const origins = new WeakMap<QuickSlider, DOMRect>()

export function rememberSlider(item: QuickSlider, slider: HTMLElement) {
  origins.set(item, slider.getBoundingClientRect())
}

export function flySlider(item: QuickSlider, preview: HTMLElement) {
  const from = origins.get(item)
  if (!from) return
  origins.delete(item)
  const button = preview.closest('button')
  if (!button) return
  // The rail lays out its circular positions in the parent's layout effect.
  if (button.closest('[data-setup-list]')) {
    requestAnimationFrame(() => { if (button.isConnected) animateFlight(button, preview, from) })
  } else animateFlight(button, preview, from)
}

function animateFlight(button: HTMLElement, preview: HTMLElement, from: DOMRect) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  // End the ordinary arc entrance first, so the flight lands on the final point.
  button.getAnimations().forEach(animation => animation.finish())
  const to = preview.getBoundingClientRect()
  if (!from.height || !from.width || !to.height || !to.width) return
  const copy = preview.cloneNode(true) as HTMLElement
  const x = from.left + from.width / 2
  const y = from.top + from.height / 2
  const dx = to.left + to.width / 2 - x
  const dy = to.top + to.height / 2 - y
  Object.assign(copy.style, {
    width: from.width + 'px', height: from.height + 'px',
    position: 'fixed', left: x + 'px', top: y + 'px', zIndex: 'var(--z-popup)',
    transformOrigin: 'center', pointerEvents: 'none',
  })
  document.body.append(copy)
  const duration = 520
  const transform = (tx: number, ty: number, angle: number, sx: number, sy = sx) =>
    'translate(-50%, -50%) translate(' + tx + 'px,' + ty + 'px) rotate(' + angle + 'deg) scale(' + sx + ',' + sy + ')'
  const flight = copy.animate([
    { transform: transform(0, 0, 0, 1), easing: 'ease-out' },
    { transform: transform(32, 12, 16, .86), offset: .24, easing: 'cubic-bezier(.45,0,.2,1)' },
    { transform: transform(dx, dy, 0, to.width / from.width, to.height / from.height) },
  ], { duration })
  button.animate([{ opacity: 0 }, { opacity: 0, offset: .78 }, { opacity: 1 }], { duration })
  flight.onfinish = flight.oncancel = () => copy.remove()
}
