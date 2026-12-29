import { PANEL_DOM_ID } from '../../../components/FloatingToolPanel/panelPosition'

type Point = { x: number; y: number }
type Target = number | 'replace' | 'delete' | null

export function setupDrag(element: HTMLElement, down: PointerEvent) {
  const panel = element.closest('#' + PANEL_DOM_ID)
  const container = panel ?? element.closest<HTMLElement>('[data-setup-list]')
  if (!container) return null
  const host = container
  const rect = host.getBoundingClientRect()
  const initialScroll = host.scrollTop
  const measure = () => Array.from(host.querySelectorAll<HTMLElement>('[data-setup-slot]:not([data-off-page=true]), [data-setup-page]'), button => {
    const box = button.getBoundingClientRect()
    return { button, slot: Number(button.dataset.setupSlot), x: box.left + box.width / 2, y: box.top + box.height / 2 }
  })
  let slots = measure()
  // Try the roomier end first. A tilted arc can occupy that space, so check
  // both targets against every shortcut before falling back to a side.
  const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2
  const clamp = (v: number, limit: number) => Math.max(30, Math.min(v, limit - 30))
  const candidates = [
    { x: cx, y: rect.bottom + 40, dx: 32, dy: 0, space: innerHeight - rect.bottom },
    { x: cx, y: rect.top - 40, dx: 32, dy: 0, space: rect.top },
    { x: rect.right + 40, y: cy, dx: 0, dy: 32, space: innerWidth - rect.right },
    { x: rect.left - 40, y: cy, dx: 0, dy: 32, space: rect.left },
  ].sort((a, b) => b.space - a.space)
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
  const pairs = candidates.flatMap(({ x, y, dx, dy, space }) => {
    if (space < 58) return []
    return [0, -28, 28, -56, 56, -112, 112].map(shift => {
      const px = clamp(x + (dx ? shift : 0) - dx, innerWidth - 2 * dx) + dx
      const py = clamp(y + (dy ? shift : 0) - dy, innerHeight - 2 * dy) + dy
      return { replace: { x: px - dx, y: py - dy }, delete: { x: px + dx, y: py + dy } }
    })
  })
  const clear = (point: Point) => slots.every(s => distance(s, point) >= 54)
  function findZones() {
    const pair = pairs.find(pair => clear(pair.delete) && clear(pair.replace))
    if (pair) return pair
    // In a narrow corner, split the pair across remaining free positions.
    const free = candidates.flatMap(({ x, y, dx, dy, space }) => {
      if (space < 58) return []
      return [-2, 0, 2].flatMap(shift => [28, 86].map(gap => ({
        x: clamp(dx ? x + dx * shift : cx + Math.sign(x - cx) * (rect.width / 2 + gap), innerWidth),
        y: clamp(dy ? y + dy * shift : cy + Math.sign(y - cy) * (rect.height / 2 + gap), innerHeight),
      })))
    }).filter(clear)
    for (const replace of free) {
      const del = free.find(point => distance(replace, point) >= 56)
      if (del) return { replace, delete: del }
    }
  }
  const available = findZones()
  if (!available) return null
  const zones = available
  const start = { x: down.clientX, y: down.clientY }
  function hit(p: Point): Target {
    if (panel && (!slots[0].button.isConnected || slots[0].button.dataset.offPage === 'true')) slots = measure()
    if (element.dataset.offPage !== 'true' && distance(p, start) < 8) return null
    if (distance(p, zones.replace) <= 27) return 'replace'
    if (distance(p, zones.delete) <= 27) return 'delete'
    if (!panel && (p.y < rect.top || p.y > rect.bottom)) return null
    const local = { x: p.x, y: p.y + host.scrollTop - initialScroll }
    const closest = slots.reduce((a, b) => distance(local, a) < distance(local, b) ? a : b)
    return distance(local, closest) <= 34 && Number.isFinite(closest.slot) ? closest.slot : null
  }
  function preview(point: Point) {
    if (!panel && Math.abs(point.x - cx) < 32) {
      if (point.y < rect.top + 16) host.scrollTop -= 12
      if (point.y > rect.bottom - 16) host.scrollTop += 12
    }
    const target = hit(point)
    const snap = slots.find(s => s.slot === target)
    const arrow = slots.find(s => s.button.dataset.setupPage && !s.button.matches(':disabled') && distance(point, s) <= 24)
    const direction = Number(arrow?.button.dataset.setupPage ?? 0)
    return { direction, target, point: snap ? { x: snap.x, y: snap.y - host.scrollTop + initialScroll } : point }
  }
  return { zones, hit, preview, direction: 0, pointerId: down.pointerId, point: start, target: null as Target }
}
