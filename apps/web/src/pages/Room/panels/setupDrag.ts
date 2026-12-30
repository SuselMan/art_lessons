import { setupZones } from '../tools/quickSetups'
import { scrollRail } from './setupRail'
import { PANEL_DOM_ID } from '../../../components/FloatingToolPanel/panelPosition'

type Point = { x: number; y: number }
type Target = number | 'replace' | 'delete' | null

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export function setupDrag(element: HTMLElement, down: PointerEvent) {
  const panel = element.closest<HTMLElement>('#' + PANEL_DOM_ID)
  const container = panel ?? element.closest<HTMLElement>('[data-setup-list]')
  if (!container) return null
  const host = container
  const rect = host.getBoundingClientRect()
  const measure = () => Array.from(host.querySelectorAll<HTMLElement>('[data-setup-slot]:not([data-off-page=true]), [data-setup-page]'), button => {
    const box = button.getBoundingClientRect()
    return { button, slot: Number(button.dataset.setupSlot), x: box.left + box.width / 2, y: box.top + box.height / 2 }
  })
  let slots = measure()
  const cx = rect.left + rect.width / 2
  const start = { x: down.clientX, y: down.clientY }
  const zones = setupZones(rect.top + rect.height / 2, innerWidth, innerHeight)
  const { radius, replace, delete: trash } = zones
  function hit(p: Point): Target {
    if (!panel || !slots[0].button.isConnected || slots[0].button.dataset.offPage === 'true') slots = measure()
    if (element.dataset.offPage !== 'true' && distance(p, start) < 8) return null
    if (distance(p, replace) <= radius) return 'replace'
    if (distance(p, trash) <= radius) return 'delete'
    if (!panel && (p.y < rect.top || p.y > rect.bottom)) return null
    const closest = slots.reduce((a, b) => distance(p, a) < distance(p, b) ? a : b)
    return distance(p, closest) <= 34 && Number.isFinite(closest.slot) ? closest.slot : null
  }
  function preview(point: Point) {
    if (!panel && Math.abs(point.x - cx) < 32) {
      if (point.y < rect.top + 16) scrollRail(host, -12)
      if (point.y > rect.bottom - 16) scrollRail(host, 12)
    }
    const target = hit(point)
    const snap = slots.find(s => s.slot === target)
    const arrow = slots.find(s => s.button.dataset.setupPage && !s.button.matches(':disabled') && distance(point, s) <= 24)
    const direction = Number(arrow?.button.dataset.setupPage ?? 0)
    return { direction, target, point: snap ? { x: snap.x, y: snap.y } : point }
  }
  return { zones, hit, preview, direction: 0, pointerId: down.pointerId, point: start, target: null as Target }
}
