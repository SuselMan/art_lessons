import type { PointerData } from './PointerInput'

type Point = { x: number; y: number }
export function fitShape(points: Point[]): Point[] | undefined {
  if (points.length < 4) return
  const a = points[0], b = points[points.length - 1]
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy)
  if (length > 24 && points.every(p => Math.abs((p.x-a.x)*dy - (p.y-a.y)*dx) < length * Math.max(4, length*.09))) {
    return points.map(p => {
      const t = ((p.x-a.x)*dx + (p.y-a.y)*dy) / (length*length)
      return { x: a.x + t*dx, y: a.y + t*dy }
    })
  }
  if (points.length < 12) return
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const rx = (Math.max(...xs) - Math.min(...xs))/2, ry = (Math.max(...ys) - Math.min(...ys))/2
  if (Math.min(rx, ry) < 10 || length > .6*Math.max(rx,ry)) return
  const cx = Math.min(...xs)+rx, cy = Math.min(...ys)+ry
  let error = 0
  const angles = points.map(p => {
    const x = (p.x-cx)/rx, y = (p.y-cy)/ry
    error += Math.abs(Math.hypot(x,y) - 1)
    return Math.atan2(y,x)
  })
  if (error/points.length > .14 || new Set(angles.map(v => Math.floor(v*6/Math.PI))).size < 10) return
  return angles.map((angle,i) => {
    const rad = i === points.length - 1 ? angles[0] : angle
    return { x: cx + rx*Math.cos(rad), y: cy + ry*Math.sin(rad) }
  })
}

// No provisional operation goes to peers. Releasing after the accent preview
// commits it, moving away returns to the freehand samples.
export class HoldShape {
  private readonly svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  private readonly line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline')
  private readonly screen: Point[] = []
  private readonly raw: PointerData[] = []
  get full() { return this.raw.length >= 2048 }
  private frame = 0
  private fitted?: Point[]
  private timer?: ReturnType<typeof setTimeout>
  private anchor?: Point
  constructor() {
    this.svg.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:100'
    this.line.style.cssText = 'fill:none;stroke:var(--color-text);stroke-width:2;stroke-linejoin:round'
    this.svg.append(this.line)
    document.body.append(this.svg)
  }
  push(input: PointerData, event: PointerEvent) {
    const p = { x: event.clientX, y: event.clientY }
    this.raw.push(input)
    this.screen.push(p)
    if (this.anchor && Math.hypot(p.x-this.anchor.x, p.y-this.anchor.y) < 3) return
    this.anchor = p
    this.fitted = undefined
    clearTimeout(this.timer)
    if (!this.frame) this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.paint(this.fitted ?? this.screen)
    })
    this.timer = setTimeout(() => {
      const fit = fitShape(this.screen)
      if (!fit) return
      this.fitted = fit
      this.paint(fit)
    }, 550)
  }
  private paint(points: Point[]) {
    this.line.style.stroke = this.fitted ? 'var(--color-accent)' : 'var(--color-text)'
    this.line.setAttribute('points', points.map(p => p.x + ',' + p.y).join(' '))
  }
  finish(cancel = false) {
    this.destroy()
    if (!this.fitted || cancel) return this.raw
    // Reconstruct the screen-to-world similarity from the longest baseline
    // and a non-collinear sample, including mirrored / rotated views.
    const a = this.screen[0], u = this.raw[0]
    const farthest = (score: (p: Point) => number) => this.screen.reduce((best,p,i) =>
      score(p) > score(this.screen[best]) ? i : best, 0)
    const i = farthest(p => Math.hypot(p.x-a.x, p.y-a.y))
    const b = this.screen[i], v = this.raw[i]
    const cross = (p: Point) => (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
    const j = farthest(p => Math.abs(cross(p)))
    const c = this.screen[j], w = this.raw[j], det = cross(c)
    return this.raw.map((sample,k) => {
      const p = this.fitted![Math.min(k, this.fitted!.length-1)]
      const beta = Math.abs(det) > 1e-4 ? cross(p)/det : 0
      const alpha = Math.abs(b.x-a.x) > Math.abs(b.y-a.y)
        ? (p.x-a.x-beta*(c.x-a.x))/(b.x-a.x) : (p.y-a.y-beta*(c.y-a.y))/(b.y-a.y)
      return { ...sample, x: u.x+alpha*(v.x-u.x)+beta*(w.x-u.x), y: u.y+alpha*(v.y-u.y)+beta*(w.y-u.y) }
    })
  }
  destroy() { if (this.frame) cancelAnimationFrame(this.frame); clearTimeout(this.timer); this.svg.remove() }
}
