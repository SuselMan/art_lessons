import { differenceD, intersectD, inflatePathsD, EndType, JoinType, FillRule, unionD, type PathsD } from 'clipper2-ts'
import { blockedRowSpans, openingOfSoft } from '../../../engine/src/raster/floodFill'
import type { SelectionShape } from '@grafetto/shared'

// Join closed contours by walking to each and back along the same edge.
// The existing nonzero rasterizer cancels these paired edges, including on replay.
function joined(paths: PathsD): SelectionShape | null {
  if (!paths.length) return null
  const points: number[] = []
  const anchor = paths[0][0]
  for (const path of paths) {
    for (const p of path) points.push(p.x, p.y)
    if (paths.length > 1) points.push(path[0].x, path[0].y, anchor.x, anchor.y)
  }
  return { points }
}

export function outlines(points: number[]) {
  const loops: number[][] = []
  let start = 0
  for (let i = 6; i + 3 < points.length; i += 2) {
    if (i - start >= 6 && points[i] === points[start] && points[i + 1] === points[start + 1] &&
        points[i + 2] === points[0] && points[i + 3] === points[1]) {
      loops.push(points.slice(start, i))
      start = i + 4
    }
  }
  return start === points.length ? loops : [points]
}

function paths(shape: SelectionShape): PathsD {
  return outlines(shape.points).map(loop => {
    const path = []
    for (let i = 0; i < loop.length; i += 2) path.push({ x: loop[i], y: loop[i + 1] })
    return path
  })
}

export function combine(current: SelectionShape | null, incoming: SelectionShape | null, mode: unknown) {
  if (mode !== 'add' && mode !== 'subtract' && mode !== 'intersect') return incoming
  if (!incoming) return mode === 'intersect' ? null : current
  if (!current) return mode === 'add' ? incoming : null
  const op = mode === 'add' ? unionD : mode === 'intersect' ? intersectD : differenceD
  const result = joined(op(paths(current), paths(incoming), FillRule.NonZero, 3))
  if (result && current.feather) result.feather = current.feather
  return result
}

export function offsetSelection(shape: SelectionShape, amount: number) {
  if (!amount) return shape
  const loops = unionD(paths(shape), FillRule.NonZero, 3)
  const result = joined(inflatePathsD(loops, amount, JoinType.Round, EndType.Polygon, 2, 3, 0.2))
  if (result && shape.feather) result.feather = shape.feather
  return result
}

// Cut half a pixel off each staircase turn. Fractional edges are sampled by
// the same coverage rasterizer on the drawing client and during replay.
function smooth(loops: PathsD): PathsD {
  return loops.map(loop => loop.flatMap((p, i) => [-1, 1].map(step => {
    const q = loop[(i + step + loop.length) % loop.length]
    const scale = 0.5 / Math.max(1, Math.hypot(q.x - p.x, q.y - p.y))
    return { x: p.x + (q.x - p.x) * scale, y: p.y + (q.y - p.y) * scale }
  })))
}

/** Four-connected scanline flood. Compare premultiplied channels so invisible RGB cannot split a region. */
export function wand(image: ImageData, origin: { x: number; y: number }, x: number, y: number, tolerance: number,
  options: { contiguous?: boolean; gapClose?: number; antiAlias?: boolean } = {}) {
  const { data, width: w, height: h } = image
  const sx = Math.floor(x - origin.x), sy = Math.floor(y - origin.y)
  if (sx < 0 || sx >= w || sy < 0 || sy >= h) return null
  const seed = sy * w + sx
  const seen = new Uint8Array(w * h)
  const limit = tolerance * 255
  const alpha = data[4 * seed + 3]
  let open: Uint8Array | undefined
  function matches(i: number) {
    if (seen[i]) return false
    if (open) return !!open[i]
    const a = data[4 * i + 3]
    if (Math.abs(a - alpha) > limit) return false
    for (let c = 0; c < 3; c++) {
      if (Math.abs(data[4 * i + c] * a - data[4 * seed + c] * alpha) > limit * 255) return false
    }
    return true
  }
  const contiguous = options.contiguous !== false
  const gap = Math.min(3, Math.round(options.gapClose ?? 0))
  if (contiguous && gap > 0) {
    const soft = new Uint8Array(w * h)
    for (let i = 0; i < soft.length; i++) if (matches(i)) soft[i] = 255
    const blocked = blockedRowSpans(soft, w, h)
    for (let r = gap; r > 0; r--) {
      const candidate = openingOfSoft(soft, w, h, r, blocked)
      if (candidate[seed]) { open = candidate; break }
    }
  }
  const pending = contiguous ? [seed] : []
  let cursor = 0
  const columns = new Map<number, PathsD[number]>()
  const spans: PathsD = []
  while (pending.length || (!contiguous && cursor < seen.length)) {
    if (!contiguous) {
      while (cursor < seen.length && !matches(cursor)) cursor++
      if (cursor === seen.length) break
      pending.push(cursor)
    }
    const i = pending.pop()!
    if (seen[i]) continue
    const row = Math.floor(i / w) * w
    let l = i, r = i + 1
    while (l > row && matches(l - 1)) l--
    while (r < row + w && matches(r)) r++
    seen.fill(1, l, r)
    if (!contiguous) cursor = r
    else for (const offset of [-w, w]) {
      if (row + offset < 0 || row + offset >= seen.length) continue
      let inside = false
      for (let j = l; j < r; j++) {
        const match = matches(j + offset)
        if (!inside && match) pending.push(j + offset)
        inside = match
      }
    }
    const a = origin.x + l - row, b = origin.x + r - row, top = origin.y + row / w
    const key = (l - row) * (w + 1) + r - row
    const prev = columns.get(key)
    if (prev && prev[2].y === top) {
      prev[2].y = prev[3].y = top + 1
      continue
    }
    if (prev && prev[0].y === top + 1) {
      prev[0].y = prev[1].y = top
      continue
    }
    spans.push([{ x: a, y: top }, { x: b, y: top }, { x: b, y: top + 1 }, { x: a, y: top + 1 }])
    columns.set(key, spans[spans.length - 1])
    if (spans.length > 50000) throw Error('Selection too complex')
  }
  const loops = unionD(spans, FillRule.NonZero, 3)
  return joined(options.antiAlias ? smooth(loops) : loops)
}
