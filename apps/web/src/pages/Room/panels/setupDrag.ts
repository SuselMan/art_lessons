import { PANEL_DOM_ID } from '../../../components/FloatingToolPanel/panelPosition'

type Point = { x: number; y: number }
type Target = number | 'replace' | 'delete' | null

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

// Prefer a pair about one hand span from the grab, towards the screen centre.
// On crowded screens allow separate targets before reducing their diameter.
export function setupZones(start: Point, panel: DOMRect, slots: Point[], width: number, height: number) {
  const centre = { x: width / 2, y: height / 2 }
  for (const radius of [40, 34, 27]) {
    const gap = radius * 2 + 20
    const padding = radius === 27 ? 2 : 8
    const margin = radius + padding
    const clearance = margin + 24
    // Each column only needs to check shortcuts within one target's reach.
    const columns = new Map<number, Point[]>()
    function clearOfSlots(p: Point) {
      let column = columns.get(p.x)
      if (!column) {
        column = slots.filter(s => Math.abs(s.x - p.x) < clearance)
        columns.set(p.x, column)
      }
      return column.every(s => (s.x - p.x) ** 2 + (s.y - p.y) ** 2 >= clearance ** 2)
    }
    const clear = (p: Point) => p.x <= width - margin && p.y <= height - margin &&
      Math.hypot(Math.max(panel.left - p.x, 0, p.x - panel.right),
        Math.max(panel.top - p.y, 0, p.y - panel.bottom)) >= margin &&
      clearOfSlots(p)
    const points: Point[] = []
    let best: { replace: Point; delete: Point; radius: number } | undefined
    let score = Infinity
    function consider(a: Point, b: Point) {
      const da = distance(start, a), db = distance(start, b)
      const near = Math.min(da, db), far = Math.max(da, db)
      const cost = Math.abs(near - 260) * 2 + Math.max(0, 210 - near) * 5 +
        (far - near) + distance(centre, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) * .35
      if (cost < score) {
        score = cost
        best = { replace: a, delete: b, radius }
      }
    }
    const step = radius === 27 ? 5 : Math.max(16, Math.ceil(Math.max(width, height) / 90))
    for (let x = margin; x <= width - margin; x += step) {
      for (let y = margin; y <= height - margin; y += step) {
        const a = { x, y }
        if (!clear(a)) continue
        points.push(a)
        for (const b of [{ x: x + gap, y }, { x, y: y + gap }]) {
          if (clear(b)) consider(a, b)
        }
      }
    }
    if (best) return best
    for (const a of points) {
      for (const b of points) if (distance(a, b) >= gap - 12) consider(a, b)
    }
    if (best) return best
  }
}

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
  const cx = rect.left + rect.width / 2
  const start = { x: down.clientX, y: down.clientY }
  const zones = setupZones(start, rect, slots, innerWidth, innerHeight)
  if (!zones) return null
  const { radius, replace, delete: trash } = zones
  function hit(p: Point): Target {
    if (panel && (!slots[0].button.isConnected || slots[0].button.dataset.offPage === 'true')) slots = measure()
    if (element.dataset.offPage !== 'true' && distance(p, start) < 8) return null
    if (distance(p, replace) <= radius) return 'replace'
    if (distance(p, trash) <= radius) return 'delete'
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
