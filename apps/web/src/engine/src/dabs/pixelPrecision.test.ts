import { describe, expect, it } from 'vitest'
import type { BehaviorPlaced } from '../presets/brushBehavior'
import { applyPixelPrecision } from './pixelPrecision'

function dab(x: number, radius = 20): BehaviorPlaced {
  return {
    x, y: 30, radius, size: 2 * radius, aspect: 1, angle: 0, color: [0, 0, 0],
    flowScale: 1, flow: .3, ceiling: .4, pressure: .5, flipX: 1, flipY: 1,
    wetGrade: 0, edgeSoftness: 0, bleed: 0, opacityScale: 1, grainDepth: 0, distance: 0,
  }
}

describe('native Pixel dab precision', () => {
  it('uses the current allocation for integer size tolerances', () => {
    const policy = { level: 1 as const, auto: false, imprecisePosition: false }
    const original = applyPixelPrecision(dab(30), policy, 1)
    const bigger = dab(31, 21)
    expect(applyPixelPrecision(bigger, policy, 1, original)).toBe(original)
    expect(bigger.radius).toBe(20)
    const smaller = dab(29, 19)
    expect(applyPixelPrecision(smaller, policy, 1, original)).not.toBe(original)
    expect(applyPixelPrecision(dab(31, 21), { ...policy, level: 2 }, 1, original)).not.toBe(original)
  })

  it('retains the last generated subpixel phase and live flow across hits', () => {
    const policy = { level: 3 as const, auto: false, imprecisePosition: false }
    const original = applyPixelPrecision(dab(30.125), policy, 1)
    for (const x of [31.875, 32.625]) {
      const current = { ...dab(x), flow: .8 }
      expect(applyPixelPrecision(current, policy, 1, original)).toBe(original)
      expect(current.x).toBe(Math.floor(x) + .125)
      expect(current.flow).toBe(.8)
    }
    expect(applyPixelPrecision(dab(31.875), { ...policy, level: 4 }, 1, original)).not.toBe(original)
  })

  it('invalidates a gradient dab when source alpha changes independently of stroke opacity', () => {
    const policy = { level: 3 as const, auto: false, imprecisePosition: false }
    const original = applyPixelPrecision({ ...dab(30.125), sourceAlpha: .5 }, policy, 1)
    const changed = { ...dab(31.875), sourceAlpha: .25 }
    expect(applyPixelPrecision(changed, policy, 1, original)).not.toBe(original)
    const samePigment = { ...dab(31.875), sourceAlpha: .5, opacityScale: .7 }
    expect(applyPixelPrecision(samePigment, policy, 1, original)).toBe(original)
    expect(samePigment.opacityScale).toBe(.7)
  })

  it('uses the square allocation and preserves axial ratio for spiked dabs', () => {
    const policy = { level: 3 as const, auto: false, imprecisePosition: false }
    const original = applyPixelPrecision({ ...dab(35, 10), aspect: 2 }, policy, 2, undefined, { spikes: 5 })
    expect([original.width, original.height]).toEqual([40, 40])
    const current = { ...dab(36, 10), aspect: 2, flipX: -1 }
    expect(applyPixelPrecision(current, policy, 2, original, { spikes: 5 })).not.toBe(original)
  })

  it('uses the short side of the transformed raster source for automatic precision', () => {
    const policy = { level: 1 as const, auto: true, imprecisePosition: true }
    const source = { width: 80, height: 20 }
    const original = applyPixelPrecision(dab(30.125, 40), policy, 1, undefined, { sourceRect: source })
    expect([original.width, original.height]).toEqual([81, 20])
    expect(applyPixelPrecision(dab(31.875, 40), policy, 1, original, { sourceRect: source })).not.toBe(original)
    const quarterTurn = { ...dab(30, 40), angle: Math.PI / 2 }
    const rotated = applyPixelPrecision(quarterTurn, policy, 1, undefined, { sourceRect: source })
    expect([rotated.width, rotated.height]).toEqual([20, 80])
  })

  it('uses the selected pipe frame index and allocation as cache inputs', () => {
    const policy = { level: 3 as const, auto: false, imprecisePosition: false }
    const original = applyPixelPrecision({ ...dab(30.125), frameIndex: 0 }, policy, 1)
    const alternate = { ...dab(31.875), frameIndex: 1 }
    expect(applyPixelPrecision(alternate, policy, 1, original)).not.toBe(original)

    const frame = { x: 10, y: 10, width: 40, height: 24, subX: .125, subY: 0 }
    const first = applyPixelPrecision({ ...dab(30.125), frameIndex: 1 }, policy, 1, undefined, { frame })
    expect(first.height).toBe(24)
    const repeated = { ...dab(31.875), frameIndex: 1 }
    expect(applyPixelPrecision(repeated, policy, 1, first,
      { frame: { ...frame, x: 11, subX: .875 } })).toBe(first)
    expect(repeated.x).toBe(31.125)
  })

  it('uses the reflected right edge when aligning mirrored cache hits', () => {
    const policy = { level: 3 as const, auto: false, imprecisePosition: false }
    const original = applyPixelPrecision({ ...dab(-2.125), flipX: -1 }, policy, 1, undefined, { mirrorX: true })
    expect(original.subX).toBe(.125)
    const current = { ...dab(-.875), flipX: -1 }
    expect(applyPixelPrecision(current, policy, 1, original, { mirrorX: true })).toBe(original)
    expect(current.x).toBe(-.125)
  })

  it('switches auto at a minimum integer allocation of 30 only with a hint', () => {
    const policy = { level: 1 as const, auto: true, imprecisePosition: true }
    for (const [radius, reused] of [[14, false], [14.5, true]] as const) {
      const original = applyPixelPrecision(dab(30.125, radius), policy, 1)
      expect(applyPixelPrecision(dab(31.875, radius), policy, 1, original) === original).toBe(reused)
      expect(applyPixelPrecision(dab(31.875, radius), { ...policy, imprecisePosition: false }, 1, original)).not.toBe(original)
    }
  })
})
