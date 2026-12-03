import type {BrushFilter} from '@grafetto/shared'
import type {WorldRect} from '../buffers/tileMath'

type PaintedBlur = Extract<BrushFilter, {kind: 'lensBlur' | 'motionBlur'}>
type Point = {x: number; y: number}
interface KernelGeometry {
  width: number
  height: number
  haloX: number
  haloY: number
  vertices?: Point[]
  direction?: Point
  radius?: number
}

export function isPaintedBlur(filter: BrushFilter | undefined): filter is PaintedBlur {
  return filter?.kind === 'lensBlur' || filter?.kind === 'motionBlur'
}

function kernelGeometry(filter: PaintedBlur): KernelGeometry {
  const angle = filter.angle * Math.PI / 180
  if (filter.kind === 'motionBlur') {
    const direction = {x: Math.cos(angle), y: Math.sin(angle)}
    const radius = filter.length / 2
    const hx = Math.ceil(Math.abs(radius * direction.x)), hy = Math.ceil(Math.abs(radius * direction.y))
    return {width: 2*hx + 1, height: 2*hy + 1, haloX: hx, haloY: hy, direction, radius}
  }
  const haloX = 2*filter.halfWidth, haloY = 2*filter.halfHeight
  if (!filter.radius || !filter.sides) return {width: 1, height: 1, haloX, haloY}
  // Krita builds the iris first, then rotates its vertices with QTransform.
  const cos = filter.angle === 90 || filter.angle === 270 ? 0
    : filter.angle === 180 ? -1 : Math.cos(angle)
  const sin = filter.angle === 90 ? 1
    : filter.angle === 270 ? -1 : filter.angle === 180 ? 0 : Math.sin(angle)
  const step = 2 * Math.PI / filter.sides
  const diameter = 2 * filter.radius
  let a = 0
  const vertices = Array.from({length: filter.sides}, () => {
    const x = .5 * Math.cos(a), y = .5 * Math.sin(a)
    a += step
    return {x: x * (cos * diameter) - y * (sin * diameter),
      y: x * (sin * diameter) + y * (cos * diameter)}
  })
  const minX = Math.min(...vertices.map(v => v.x)), maxX = Math.max(...vertices.map(v => v.x))
  const minY = Math.min(...vertices.map(v => v.y)), maxY = Math.max(...vertices.map(v => v.y))
  return {width: Math.ceil(maxX) - Math.floor(minX), height: Math.ceil(maxY) - Math.floor(minY),
    haloX, haloY, vertices: vertices.map(v => ({x: v.x - minX, y: v.y - minY}))}
}

export function planPaintedBlur(filter: PaintedBlur, area: WorldRect) {
  const bounds = {minX: Math.floor(area.minX), minY: Math.floor(area.minY), maxX: Math.ceil(area.maxX), maxY: Math.ceil(area.maxY)}
  const {width, height, haloX, haloY} = kernelGeometry(filter)
  const expand = (x: number, y: number) => ({minX: bounds.minX-x, minY: bounds.minY-y, maxX: bounds.maxX+x, maxY: bounds.maxY+y})
  const needed = expand(Math.max(haloX, Math.floor(width/2)), Math.max(haloY, Math.floor(height/2)))
  const side = Math.max(needed.maxX-needed.minX, needed.maxY-needed.minY)
  if (side < 1 || !Object.values(needed).every(Number.isSafeInteger) || !Number.isSafeInteger(side)) throw Error('Invalid painted blur geometry')
  return {bounds, needed, update: expand(haloX, haloY), side}
}

function irisEdges(vertices: Point[]) {
  return vertices.map((start, i) => {
    const end = vertices[(i+1) % vertices.length]
    const dx = end.x-start.x, dy = end.y-start.y, length = Math.hypot(dx, dy)
    const nx = -dy/length, ny = dx/length
    // The white brush is inside QPainter's default one-pixel black outline.
    return {nx, ny, edge: nx*start.x + ny*start.y + .5}
  })
}

/** Approximate the Qt antialias coverage before performing byte-mask convolution. */
export function rasterPaintedBlur(filter: PaintedBlur) {
  const shape = kernelGeometry(filter)
  const {width, height} = shape
  if (width === 1 && height === 1) return {width, height, bytes: Uint8Array.of(255)}
  const edges = shape.vertices ? irisEdges(shape.vertices) : []
  const direction = shape.direction
  const extent = (shape.radius ?? 0) + .5
  const bytes = new Uint8Array(width*height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let coverage = 0
      for (let sy = 0; sy < 4; sy++) {
        for (let sx = 0; sx < 4; sx++) {
          const px = x + (sx + .5)/4, py = y + (sy + .5)/4
          if (direction) {
            const cx = px - width/2, cy = py - height/2
            if (Math.abs(cx*direction.x + cy*direction.y) <= extent && Math.abs(cy*direction.x - cx*direction.y) <= .5) coverage++
          } else if (edges.every(edge => px*edge.nx + py*edge.ny >= edge.edge)) coverage++
        }
      }
      bytes[y*width+x] = Math.round(255*coverage/16)
    }
  }
  return {width, height, bytes}
}

export const PAINTED_BLUR_GLSL = `precision highp float;
uniform sampler2D u_source, u_kernel;
uniform vec2 u_resolution, u_kernelSize;
void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  vec2 center = floor((u_kernelSize - 1.) / 2.);
  vec4 sum = vec4(0.);
  float total = 0.;
  for (int j = 0; j <= 200; j++) {
    if (float(j) >= u_kernelSize.y) break;
    for (int i = 0; i <= 200; i++) {
      if (float(i) >= u_kernelSize.x) break;
      vec2 index = vec2(float(i), float(j));
      float weight = texture2D(u_kernel, (index + .5) / u_kernelSize).r;
      if (weight > 0.) {
        vec2 shift = center - index;
        sum += weight * texture2D(u_source, uv + vec2(shift.x, -shift.y) / u_resolution);
        total += weight;
      }
    }
  }
  gl_FragColor = total > 0. ? sum / total : vec4(0.);
}`
