import type { BrushBehavior } from '@grafetto/shared'
import type { BehaviorPlaced } from '../presets/brushBehavior'
import { autoSpikeAllocation } from '../raster/autoSpikes'

type Precision = NonNullable<BrushBehavior['precision']>
type DabShape = Pick<BehaviorPlaced, 'angle' | 'radius' | 'size' | 'aspect' | 'color' | 'softnessScale' | 'lightnessStrength' | 'flipX' | 'flipY'>
export type PixelPrecisionDab = DabShape & {
  width: number; height: number; centerX: number; centerY: number
  subX: number; subY: number
}

const epsilon = 1e-6
const degree = Math.PI / 180
const tolerances = [
  [degree, .05, 1, .01, .01, .05],
  [degree, .01, 1, .01, .01, .01],
  [degree, 0, 1, .01, .01, epsilon],
  [degree, 0, .5, .01, .01, epsilon],
  [epsilon, 0, epsilon, epsilon, epsilon, epsilon],
] as const

function allocation(extent: number, subpixel: number): number {
  const offset = subpixel < epsilon ? 0 : subpixel
  const span = extent + subpixel - offset
  const rounded = Math.round(span)
  return Math.max(1, Math.ceil(offset + (Math.abs(span - rounded) < epsilon ? rounded : span)))
}

/** Reuse the last generated footprint at the current integer origin. */
export function applyPixelPrecision(stamp: BehaviorPlaced, policy: Precision, tipAspect: number, last?: PixelPrecisionDab, spikes?: number, sourceRect?: { width: number; height: number }): PixelPrecisionDab {
  const { angle, radius, size, aspect, softnessScale, lightnessStrength, color, flipX, flipY } = stamp
  const footprint = autoSpikeAllocation(radius, aspect, spikes)
  const cos = Math.abs(Math.cos(angle))
  const sin = Math.abs(Math.sin(angle))
  const sourceWidth = sourceRect?.width ?? 1
  const sourceHeight = sourceRect?.height ?? 1
  const longest = Math.max(sourceWidth, sourceHeight)
  const widthAxis = 2 * footprint.radius * footprint.aspect * sourceWidth / longest
  const heightAxis = 2 * footprint.radius * sourceHeight / longest
  const extentX = widthAxis * cos + heightAxis * sin
  const extentY = widthAxis * sin + heightAxis * cos
  const left = stamp.x - Math.max(1, extentX) / 2
  const top = stamp.y - Math.max(1, extentY) / 2
  const x = Math.floor(left)
  const y = Math.floor(top)
  const subX = left - x
  const subY = top - y
  const width = allocation(extentX, subX)
  const height = allocation(extentY, subY)
  const level = policy.auto ? policy.imprecisePosition && Math.min(width, height) >= 30 ? 3 : 5 : policy.level
  const [rotation, sizeFraction, subpixel, softness, lightness, ratio] = tolerances[level - 1]
  if (last
      && flipX === last.flipX && flipY === last.flipY
      && color.every((channel, i) => channel === last.color[i])
      && Math.abs(angle - last.angle) <= rotation
      && Math.abs(width - last.width) <= Math.trunc(sizeFraction * width)
      && Math.abs(height - last.height) <= Math.trunc(sizeFraction * height)
      && Math.abs(subX - last.subX) <= subpixel
      && Math.abs(subY - last.subY) <= subpixel
      && Math.abs((softnessScale ?? 1) - (last.softnessScale ?? 1)) <= softness
      && Math.abs((lightnessStrength ?? 1) - (last.lightnessStrength ?? 1)) <= lightness
      && Math.abs(tipAspect / aspect - tipAspect / last.aspect) <= ratio) {
    Object.assign(stamp, {
      x: x + last.centerX, y: y + last.centerY,
      angle: last.angle, radius: last.radius, size: last.size, aspect: last.aspect,
      softnessScale: last.softnessScale, lightnessStrength: last.lightnessStrength,
    })
    return last
  }
  return {
    angle, radius, size, aspect, softnessScale, lightnessStrength, flipX, flipY, color: [...color],
    width, height, subX, subY, centerX: stamp.x - x, centerY: stamp.y - y,
  }
}
