import { describe, expect, it } from 'vitest'
import type { BrushDescriptor } from '@grafetto/shared'
import { airbrushHostInterval, KRITA_AIRBRUSH_HOST_INTERVAL_MS } from './airbrushHostInterval'

const timed = (rate: number, hostRate: number): BrushDescriptor => ({
  version: 195,
  behavior: { version: 2, timing: { version: 2, rate, hostRate, ignoreDistanceSpacing: false, updateSpacingBetweenDabs: false } },
} as unknown as BrushDescriptor)

describe('Krita host airbrush tick', () => {
  it('is 1 ms for every v2 host rate, including the LONG_TIME zero', () => {
    for (const hostRate of [0, 1, 20, 1000]) expect(airbrushHostInterval(timed(20, hostRate)), String(hostRate)).toBe(KRITA_AIRBRUSH_HOST_INTERVAL_MS)
    expect(KRITA_AIRBRUSH_HOST_INTERVAL_MS).toBe(1)
  })
})
