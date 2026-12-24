import { differenceD, FillRule, unionD, type PathsD } from 'clipper2-ts'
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
  if (mode !== 'add' && mode !== 'subtract') return incoming
  if (!incoming) return current
  if (!current) return mode === 'add' ? incoming : null
  const op = mode === 'add' ? unionD : differenceD
  return joined(op(paths(current), paths(incoming), FillRule.NonZero, 3))
}

/** Four-connected scanline flood. Compare premultiplied channels so invisible RGB cannot split a region. */
export function wand(image: ImageData, origin: { x: number; y: number }, x: number, y: number, tolerance: number) {
  const { data, width: w, height: h } = image
  const sx = Math.floor(x - origin.x), sy = Math.floor(y - origin.y)
  if (sx < 0 || sx >= w || sy < 0 || sy >= h) return null
  const seed = sy * w + sx
  const seen = new Uint8Array(w * h)
  const limit = tolerance * 255
  const alpha = data[4 * seed + 3]
  function matches(i: number) {
    if (seen[i]) return false
    const a = data[4 * i + 3]
    if (Math.abs(a - alpha) > limit) return false
    for (let c = 0; c < 3; c++) {
      if (Math.abs(data[4 * i + c] * a - data[4 * seed + c] * alpha) > limit * 255) return false
    }
    return true
  }
  const pending = [seed]
  const spans: PathsD = []
  while (pending.length) {
    const i = pending.pop()!
    if (seen[i]) continue
    const row = Math.floor(i / w) * w
    let l = i, r = i + 1
    while (l > row && matches(l - 1)) l--
    while (r < row + w && matches(r)) r++
    seen.fill(1, l, r)
    for (const offset of [-w, w]) {
      if (row + offset < 0 || row + offset >= seen.length) continue
      let inside = false
      for (let j = l; j < r; j++) {
        const match = matches(j + offset)
        if (!inside && match) pending.push(j + offset)
        inside = match
      }
    }
    const a = origin.x + l - row, b = origin.x + r - row, top = origin.y + row / w
    spans.push([{ x: a, y: top }, { x: b, y: top }, { x: b, y: top + 1 }, { x: a, y: top + 1 }])
    if (spans.length > 50000) throw Error('Selection too complex')
  }
  return joined(unionD(spans, FillRule.NonZero, 3))
}
