import { describe, expect, it } from 'vitest'
import { roundMarker258Admitted } from './roundMarker258.wip'

describe('experimental Round Marker admission', () => {
  it('distinguishes equal rendered diameters with different source scales', () => {
    expect(roundMarker258Admitted(Math.fround(.3), 1)).toBe(true)
    expect(roundMarker258Admitted(30, Math.fround(.01))).toBe(false)
    expect(roundMarker258Admitted(Math.fround(.1), 1)).toBe(true)
    expect(roundMarker258Admitted(30, 0)).toBe(false)
  })
  it('requires representable captured inputs', () => {
    for (const [size, scale] of [[0, 1], [1, -1], [1, 2], [NaN, 1], [1, Infinity]])
      expect(() => roundMarker258Admitted(size, scale)).toThrow(RangeError)
  })
  it('documents the float32 admission boundary loss', () => {
    const nativeDiameter = .01
    expect(nativeDiameter >= .01).toBe(true)
    expect(roundMarker258Admitted(nativeDiameter, 1)).toBe(true)
    expect(roundMarker258Admitted(Math.fround(nativeDiameter), 1)).toBe(false)
  })
})
