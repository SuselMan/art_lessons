import type { PolygonPoint } from '../presets/brushExperiment'

interface Edge {
  x: number
  y: number
  endY: number
  slope: number
  direction: number
}

/** Visit filled runs using a signed winding count of arbitrary magnitude. */
export function polygonWindingSpans(
  points: readonly PolygonPoint[], width: number, height: number,
  originX: number, originY: number, sampleX: number, sampleY: number,
  span: (x0: number, x1: number, y: number) => void,
): void {
  const edges: Edge[] = []
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[j], b = points[i]
    if (a.y === b.y) continue
    const down = a.y < b.y
    const start = down ? a : b, end = down ? b : a
    const y = start.y - originY, endY = end.y - originY
    if (endY <= sampleY || y > height - 1 + sampleY) continue
    edges.push({
      x: start.x - originX, y, endY,
      slope: (end.x - start.x) / (end.y - start.y),
      direction: down ? 1 : -1,
    })
  }
  if (!edges.length) return
  edges.sort((a, b) => a.y - b.y)

  let next = 0
  let active: Edge[] = []
  for (let row = Math.max(0, Math.ceil(edges[0].y - sampleY)); row < height; row++) {
    const y = row + sampleY
    active = active.filter(edge => edge.endY > y)
    while (next < edges.length && edges[next].y <= y) {
      const edge = edges[next++]
      if (edge.endY > y) active.push(edge)
    }
    if (!active.length && next === edges.length) break

    const crossings = active.map(edge => ({
      x: edge.x + (y - edge.y) * edge.slope, direction: edge.direction,
    })).sort((a, b) => a.x - b.x)

    let winding = 0
    let start = 0
    for (let i = 0; i < crossings.length;) {
      const x = crossings[i].x
      const previous = winding
      do {
        winding += crossings[i++].direction
      } while (i < crossings.length && crossings[i].x === x)
      if (previous === 0 && winding !== 0) start = x
      if (previous !== 0 && winding === 0) {
        const x0 = Math.max(0, Math.ceil(start - sampleX))
        const x1 = Math.min(width, Math.ceil(x - sampleX))
        if (x1 > x0) span(x0, x1, row)
      }
    }
  }
}
