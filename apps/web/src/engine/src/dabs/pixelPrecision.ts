import type { BrushBehavior } from '@grafetto/shared'
import type { BehaviorPlaced } from '../presets/brushBehavior'
import { autoSpikeAllocation } from '../raster/autoSpikes'

type Precision = NonNullable<BrushBehavior['precision']>
type DabShape = Pick<BehaviorPlaced, 'angle' | 'radius' | 'size' | 'aspect' | 'color' | 'sourceAlpha' | 'softnessScale' | 'lightnessStrength' | 'flipX' | 'flipY' | 'frameIndex'>
export type PixelPrecisionDab = DabShape & {
  width: number; height: number; centerX: number; centerY: number
  subX: number; subY: number
}

type FrameAllocation = Pick<PixelPrecisionDab, 'width' | 'height' | 'subX' | 'subY'> & { x: number; y: number }

type PrecisionStamp = Pick<BehaviorPlaced, 'x' | 'y' | 'radius' | 'size' | 'angle' | 'aspect'
  | 'softnessScale' | 'lightnessStrength' | 'color' | 'sourceAlpha' | 'flipX' | 'flipY' | 'frameIndex'>

type PrecisionGeometry = {
  spikes?: number
  sourceRect?: { width: number; height: number }
  frame?: FrameAllocation
  mirrorX?: boolean
  mirrorY?: boolean
  disableSubpixel?: boolean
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
export function applyPixelPrecision(stamp: PrecisionStamp, policy: Precision, tipAspect: number, last?: PixelPrecisionDab, geometry: PrecisionGeometry = {}): PixelPrecisionDab {
  const { angle, radius, size, aspect, softnessScale, lightnessStrength, color, sourceAlpha, flipX, flipY, frameIndex } = stamp
  const { x, y, subX, subY, width, height } = geometry.frame ?? pixelPrecisionAllocation(stamp, geometry)
  const level = policy.auto ? policy.imprecisePosition && Math.min(width, height) >= 30 ? 3 : 5 : policy.level
  const [rotation, sizeFraction, subpixel, softness, lightness, ratio] = tolerances[level - 1]
  if (last && frameIndex === last.frameIndex
      && flipX === last.flipX && flipY === last.flipY
      && sourceAlpha === last.sourceAlpha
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
    angle, radius, size, aspect, softnessScale, lightnessStrength, sourceAlpha, flipX, flipY, frameIndex, color: [...color],
    width, height, subX, subY, centerX: stamp.x - x, centerY: stamp.y - y,
  }
}

/**
 * A fixed selection uses the current request origin and the cached
 * mask dimensions. Its colour is always black in the native alpha8 space.
 */
export function placeMaskPrecision(stamp: PrecisionStamp, policy: Precision, tipAspect: number, last: PixelPrecisionDab | undefined, geometry: PrecisionGeometry) {
  const allocated = geometry.frame ? undefined : pixelPrecisionAllocation(stamp, geometry)
  const frame = geometry.frame ?? allocated!
  const maskStamp: PrecisionStamp = { ...stamp, color: [0, 0, 0] }
  if (geometry.disableSubpixel && allocated) {
    if (!geometry.mirrorX) maskStamp.x = allocated.x + allocated.hotspot.x
    if (!geometry.mirrorY) maskStamp.y = allocated.y + allocated.hotspot.y
  }
  const cache = applyPixelPrecision(maskStamp, policy, tipAspect, last, { frame })
  const { x, y, angle, radius, size, aspect, softnessScale } = maskStamp
  Object.assign(stamp, { x, y, angle, radius, size, aspect, softnessScale })
  return {
    cache,
    rect: { minX: frame.x, minY: frame.y, maxX: frame.x + cache.width, maxY: frame.y + cache.height },
  }
}

export function pixelPrecisionAllocation(stamp: PrecisionStamp, { spikes, sourceRect, mirrorX, mirrorY, disableSubpixel }: PrecisionGeometry): FrameAllocation & { hotspot: { x: number; y: number } } {
  const footprint = autoSpikeAllocation(stamp.radius, stamp.aspect, spikes)
  const cos = Math.abs(Math.cos(stamp.angle))
  const sin = Math.abs(Math.sin(stamp.angle))
  const sourceWidth = sourceRect?.width ?? 1
  const sourceHeight = sourceRect?.height ?? 1
  const longest = Math.max(sourceWidth, sourceHeight)
  const widthAxis = 2 * footprint.radius * footprint.aspect * sourceWidth / longest
  const heightAxis = 2 * footprint.radius * sourceHeight / longest
  const extentX = widthAxis * cos + heightAxis * sin
  const extentY = widthAxis * sin + heightAxis * cos
  const x = placementAxis(stamp.x, extentX, mirrorX, disableSubpixel)
  const y = placementAxis(stamp.y, extentY, mirrorY, disableSubpixel)
  return {
    x: x.origin, y: y.origin, subX: x.phase, subY: y.phase, width: x.size, height: y.size,
    hotspot: { x: x.hotspot, y: y.hotspot },
  }
}

function placementAxis(center: number, extent: number, mirror = false, disableSubpixel = false) {
  const hotspot = Math.max(1, extent) / 2
  const edge = mirror ? -(center + hotspot) : center - hotspot
  const whole = Math.floor(edge)
  const phase = disableSubpixel && !mirror ? 0 : edge - whole
  const size = allocation(extent, phase)
  return { origin: mirror ? -whole - size : whole, phase, size, hotspot }
}
