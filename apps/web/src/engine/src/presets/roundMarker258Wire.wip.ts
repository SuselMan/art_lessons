/** Inactive binary suffix prototype; not part of the stroke codec yet.
 * A future versioned dab layout may append these two little-endian float64s.
 * Both fields are mandatory, so malformed and missing data fail closed.
 */
export function encodeRoundMarkerGeometry(size: number, scale: number): Uint8Array {
  validate(size, scale)
  const result = new Uint8Array(16)
  const view = new DataView(result.buffer)
  view.setFloat64(0, size, true)
  view.setFloat64(8, scale, true)
  return result
}

export function decodeRoundMarkerGeometry(bytes: Uint8Array): { size: number; scale: number } {
  if (bytes.byteLength !== 16) throw new RangeError('Invalid Round Marker geometry length')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const size = view.getFloat64(0, true), scale = view.getFloat64(8, true)
  validate(size, scale)
  return { size, scale }
}

function validate(size: number, scale: number): void {
  if (!Number.isFinite(size) || size <= 0 || size > 100000 ||
      !Number.isFinite(scale) || scale < 0 || scale > 1)
    throw new RangeError('Invalid Round Marker geometry')
}
