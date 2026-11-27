import { expect, it } from 'vitest'
import { roundMarker258Admitted } from './roundMarker258.wip'
import { decodeRoundMarkerGeometry, encodeRoundMarkerGeometry } from './roundMarker258Wire.wip'

it('keeps the source double at the admission boundary in a binary suffix', () => {
  const bytes = encodeRoundMarkerGeometry(.01, 1)
  const restored = decodeRoundMarkerGeometry(bytes)
  expect(restored).toEqual({size:.01, scale:1})
  expect(roundMarker258Admitted(restored.size, restored.scale)).toBe(true)
  expect(roundMarker258Admitted(Math.fround(restored.size), 1)).toBe(false)
})

it('rejects truncation and non-finite or out-of-range data', () => {
  const bytes=encodeRoundMarkerGeometry(30,.5)
  expect(() => decodeRoundMarkerGeometry(bytes.subarray(1))).toThrow(RangeError)
  new DataView(bytes.buffer).setFloat64(8,Infinity,true)
  expect(() => decodeRoundMarkerGeometry(bytes)).toThrow(RangeError)
  expect(() => encodeRoundMarkerGeometry(0,1)).toThrow(RangeError)
})
