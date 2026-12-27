export type Crop = { x: number; y: number; w: number; h: number }
export const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const
export type Handle = typeof handles[number]
const clamp = (n: number, min: number, max: number) => Math.round(Math.max(min, Math.min(max, n)))

export function sizeCrop(r: Crop, edge: Handle, w: number, h: number, ratio: number): Crop {
  if (ratio) {
    const byHeight = edge === 'n' || edge === 's' ||
      (edge.length === 2 && Math.abs(h - r.h) * ratio > Math.abs(w - r.w))
    const width = Math.max(100, 100 * ratio, Math.min(4096, 4096 * ratio, byHeight ? h * ratio : w))
    w = width
    h = width / ratio
  }
  w = clamp(w, 100, 4096)
  h = clamp(h, 100, 4096)
  const x = r.x + (edge.includes('w') ? r.w - w : edge.includes('e') ? 0 : Math.round((r.w - w) / 2))
  const y = r.y + (edge.includes('n') ? r.h - h : edge.includes('s') ? 0 : Math.round((r.h - h) / 2))
  return { x, y, w, h }
}

export function dragCrop(r: Crop, edge: Handle | 'move' | 'draw', dx: number, dy: number, ratio: number): Crop {
  if (edge === 'move') return { ...r, x: r.x + dx, y: r.y + dy }
  if (edge === 'draw') {
    edge = dy < 0 ? (dx < 0 ? 'nw' : 'ne') : (dx < 0 ? 'sw' : 'se')
    r = { ...r, w: 0, h: 0 }
  }
  return sizeCrop(r, edge, r.w + (edge.includes('w') ? -dx : edge.includes('e') ? dx : 0),
    r.h + (edge.includes('n') ? -dy : edge.includes('s') ? dy : 0), ratio)
}
