import type { HalftoneMultigrid } from '../../../../../../packages/shared/src/brushFilter'

type Point = [number, number]
type MultigridTexture = { width: number; height: number; pixels: Uint8ClampedArray }
const cache = new WeakMap<HalftoneMultigrid, MultigridTexture & { sourceWidth: number; sourceHeight: number }>()
const pointOn = ([x, y]: Point, [endX, endY]: Point, t: number): Point =>
  [x + (endX - x) * t, y + (endY - y) * t]

export function halftoneMultigrid(
  config: HalftoneMultigrid, sourceWidth: number, sourceHeight: number,
  gray: (color: readonly number[]) => number,
): MultigridTexture {
  const cached = cache.get(config)
  if (cached?.sourceWidth === sourceWidth && cached.sourceHeight === sourceHeight) return cached

  const factor = Math.min(1, 512 / Math.max(sourceWidth, sourceHeight))
  const width = Math.max(1, Math.ceil(sourceWidth * factor))
  const height = Math.max(1, Math.ceil(sourceHeight * factor))
  const canvas = typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(width, height)
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
  if (!context) throw Error('Multigrid rasterization requires a 2D context')
  const css = (value: number, alpha = 1) => {
    const byte = Math.round(255 * value)
    return `rgba(${byte},${byte},${byte},${alpha})`
  }
  context.fillStyle = css(gray(config.lineColor))
  context.fillRect(0, 0, width, height)
  context.scale(width / sourceWidth, height / sourceHeight)

  const { divisions, dimensions, offset, lineWidth, connector, connectorWidth } = config
  const scale = Math.hypot(sourceWidth, sourceHeight) / (2 * divisions)
  // Krita applies the line-width inset twice to the fill, and once to connectors.
  const inset = Number.isFinite(scale) ? Math.max(1 - lineWidth / scale, 0) : 0
  if (inset > 0) {
    const total = 2 * divisions + 1
    const axes = Array.from({ length: dimensions }, (_, i) => {
      const angle = 2 * Math.PI * i / dimensions
      return { x: Math.cos(angle), y: Math.sin(angle) }
    })
    const rotation = dimensions % 2 ? Math.PI / (2 * dimensions) : 0
    const cos = Math.cos(rotation), sin = Math.sin(rotation)
    const connectorColor = css(gray(config.connectorColor))
    const ramp = Array.from({ length: 256 }, (_, i) => {
      const at = i * 4
      return css(gray(config.rgba.slice(at, at + 3)), config.rgba[at + 3] / 255)
    })
    const polygon = (points: readonly Point[]) => {
      context.moveTo(...points[0])
      for (const point of points.slice(1)) context.lineTo(...point)
      context.closePath()
    }
    const ellipse = ([x, y]: Point, radius: number) => {
      if (radius <= 0) return
      context.moveTo(x + radius, y)
      context.arc(x, y, radius, 0, 2 * Math.PI)
    }
    const colorFactor = (ratio: number, weight: number) =>
      1 - (weight >= 0 ? ratio * weight : (1 - ratio) * -weight)
    for (let first = 0; first < dimensions; first++) {
      const a = axes[first]
      for (let n = divisions; n >= -divisions; n--) {
        const aOffset = n + offset
        for (let second = first + 1; second < dimensions; second++) {
          const b = axes[second]
          const determinant = a.y * b.x - b.y * a.x
          if (Math.abs(determinant) < 1e-12) continue
          const lengthA = Math.hypot(a.x + b.x, a.y + b.y)
          const lengthB = Math.hypot(a.x - b.x, a.y - b.y)
          const shapeRatio = Math.min(lengthA, lengthB) / Math.max(lengthA, lengthB)
          const crossRatio = (first + second) / (2 * dimensions)
          const colorShape = colorFactor(shapeRatio, config.ratios[0]) * colorFactor(crossRatio, config.ratios[2])
          for (let m = divisions; m >= -divisions; m--) {
            const bOffset = m + offset
            const x = (aOffset * b.x - bOffset * a.x) / determinant
            const y = (bOffset * a.y - aOffset * b.y) / determinant
            if (Math.abs(x * a.x - y * a.y) > total || Math.abs(x * b.x - y * b.y) > total) continue
            let sumX = 0, sumY = 0
            for (let i = 0; i < dimensions; i++) {
              const axis = axes[i]
              const index = i === first ? n : i === second ? m : Math.floor(x * axis.y + y * axis.x - offset + 1)
              sumX += index * axis.x
              sumY += index * axis.y
            }
            sumX += (a.x + b.x) / 2
            sumY += (a.y + b.y) / 2
            const center: Point = [sourceWidth / 2 + scale * (cos * sumX - sin * sumY),
              sourceHeight / 2 + scale * (sin * sumX + cos * sumY)]
            const extent = scale * inset
            if (center[0] + extent < 0 || center[1] + extent < 0
              || center[0] - extent > sourceWidth || center[1] - extent > sourceHeight) continue
            const vertex = (sa: number, sb: number): Point => {
              const vx = (a.x * sa + b.x * sb) * extent / 2
              const vy = (a.y * sa + b.y * sb) * extent / 2
              return [center[0] + cos * vx - sin * vy, center[1] + sin * vx + cos * vy]
            }
            const shape = [vertex(1, 1), vertex(-1, 1), vertex(-1, -1), vertex(1, -1)]
            const fill = shape.map(point => pointOn(center, point, inset))
            const indexRatio = (1 - Math.abs(2 * n / divisions)) * (1 - Math.abs(2 * m / divisions))
            const position = colorShape * colorFactor(indexRatio, config.ratios[1])
            context.fillStyle = ramp[Math.round(255 * Math.max(0, Math.min(1, position)))]
            context.beginPath()
            polygon(fill)
            context.fill()

            if (connector === 0 || connectorWidth <= 0) continue
            context.fillStyle = connectorColor
            const radius = connectorWidth / 2
            context.save()
            if (connector === 1 || connector === 2 || connector === 5) context.clip()
            context.beginPath()
            if (connector === 4) {
              ellipse(center, radius)
            } else if (connector === 5) {
              for (const point of shape) ellipse(point, radius)
            } else if (connector === 3) {
              for (let edge = 0; edge < 2; edge++) {
                const end = (edge + 1) % 4
                const opposite = (edge + 2) % 4
                const oppositeEnd = (edge + 3) % 4
                const lower = radius / scale
                polygon([pointOn(shape[edge], shape[end], .5 - lower), pointOn(shape[edge], shape[end], .5 + lower),
                  pointOn(shape[opposite], shape[oppositeEnd], .5 - lower), pointOn(shape[opposite], shape[oppositeEnd], .5 + lower)])
              }
            } else {
              for (let corner = 0; corner < 4; corner++) {
                const point = shape[corner]
                const previous = shape[(corner + 3) % 4]
                const next = shape[(corner + 1) % 4]
                const dot = (previous[0] - point[0]) * (next[0] - point[0])
                  + (previous[1] - point[1]) * (next[1] - point[1])
                const angle = Math.round(Math.acos(Math.max(-1, Math.min(1, dot / (extent * extent)))) * 180 / Math.PI)
                if (angle === 90 || (connector === 1 ? angle > 90 : angle < 90)) continue
                context.beginPath()
                ellipse(point, extent / 2 + radius)
                ellipse(point, extent / 2 - radius)
                context.fill('evenodd')
              }
              context.restore()
              continue
            }
            context.fill()
            context.restore()
          }
        }
      }
    }
  }

  const result = { width, height, sourceWidth, sourceHeight, pixels: context.getImageData(0, 0, width, height).data }
  cache.set(config, result)
  return result
}
