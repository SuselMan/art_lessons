import type {KritaSpatialFilter} from '@grafetto/shared'
import {qtRandomDouble} from './kritaQtRandom'

// Inner and outer highlight bands from Raindrops. The angular lower bound is
// exclusive and the upper bound inclusive.
const bands = [
  [.9, [[-2.25, 0, -80], [-2.5, -2.25, -40], [0, .25, -40]]],
  [.8, [[-1.5, -.75, -40], [-.75, .1, -30], [-2.35, -1.5, -30]]],
  [.7, [[-2, -.1, -20], [1.9, 2.5, 60]]],
  [.6, [[-1.75, -.5, -20], [-.25, 0, 20], [-2.25, -2, 20]]],
  [.5, [[-.5, -.25, 30], [-2, -1.75, 30]]],
  [.4, [[-1.75, -.5, 40]]],
  [.3, [[-2.25, 0, 30]]],
  [.2, [[-1.75, -.5, 20]]],
] as const

function brightness(distance: number, dropRadius: number, angle: number) {
  for (const [radius, angles] of bands) {
    if (distance < radius*dropRadius) continue
    for (const [min, max, value] of angles) if (angle > min && angle <= max) return value
    return 0
  }
  return 0
}

export function applyRaindrops(config: Extract<KritaSpatialFilter, {kind: 'raindrops'}>, source: Uint8Array,
  output: Uint8Array, width: number, height: number, side: number) {
  const random = qtRandomDouble(config.seed)
  const occupied = new Uint8Array(width*height)
  const offset = (x: number, y: number) => 4*((side-1-y)*side+x)
  const inBounds = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < height
  const fishEye = config.fishEyes / 100

  function hasDrop(x: number, y: number, radius: number) {
    const right = Math.min(width-1, x+radius)
    for (let row = Math.max(0, y-radius); row <= Math.min(height-1, y+radius); row++) {
      for (let col = Math.max(0, x-radius); col <= right; col++) {
        if (occupied[row*width+col]) return true
      }
    }
    return false
  }

  for (let drop = 0; drop <= config.number; drop++) {
    const diameter = 5 + Math.trunc(random()*(config.dropSize-5))
    const radius = Math.floor(diameter/2)
    const scale = radius/Math.log(1+fishEye*radius)
    let x = 0, y = 0, attempts = 0
    do {
      x = Math.trunc(random()*(width-1))
      y = Math.trunc(random()*(height-1))
      attempts++
    } while (hasDrop(x, y, radius) && attempts < 10000)
    if (attempts === 10000) break

    for (let dy = -radius; dy < diameter-radius; dy++) {
      for (let dx = -radius; dx < diameter-radius; dx++) {
        const distance = Math.sqrt(dx*dx+dy*dy)
        if (distance > radius || !inBounds(x+dx, y+dy)) continue
        const angle = Math.atan2(dy, dx)
        const refracted = (Math.exp(distance/scale)-1)/fishEye
        const sx = x + Math.trunc(refracted*Math.cos(angle))
        const sy = y + Math.trunc(refracted*Math.sin(angle))
        if (!inBounds(sx, sy)) continue
        const src = offset(sx, sy), dst = offset(x+dx, y+dy)
        const light = brightness(distance, radius, angle)
        const alpha = source[src+3]
        for (let c = 0; c < 3; c++) {
          const value = alpha ? Math.round(source[src+c]*255/alpha) : 0
          output[dst+c] = Math.min(255, Math.max(0, value+light))
        }
        output[dst+3] = 255
        occupied[(y+dy)*width+x+dx] = 1
      }
    }

    const blur = Math.floor(diameter/25) + 1
    const limit = (radius*1.1)**2
    for (let dy = -radius-blur; dy < diameter-radius+blur; dy++) {
      for (let dx = -radius-blur; dx < diameter-radius+blur; dx++) {
        const px = x+dx, py = y+dy
        if (dx*dx + dy*dy > limit || !inBounds(px, py)) continue
        let red = 0, green = 0, blue = 0, count = 0
        for (let sy = Math.max(0,py-blur); sy <= Math.min(height-1,py+blur); sy++) {
          for (let sx = Math.max(0,px-blur); sx <= Math.min(width-1,px+blur); sx++) {
            const src = offset(sx, sy), alpha = output[src+3]
            if (alpha) {
              red += Math.round(output[src]*255/alpha)
              green += Math.round(output[src+1]*255/alpha)
              blue += Math.round(output[src+2]*255/alpha)
            }
            count++
          }
        }
        const dst = offset(px, py)
        output[dst] = Math.trunc(red/count)
        output[dst+1] = Math.trunc(green/count)
        output[dst+2] = Math.trunc(blue/count)
        output[dst+3] = 255
      }
    }
  }
}
