import type { HomographyMatrixTuple } from './layerOperations.js'

export const MAX_IMAGE_BYTES = 40 * 1024 * 1024
export const MAX_IMAGE_PIXELS = 16 * 1024 * 1024
export const MAX_IMAGE_SIDE = 8192

export type PlacedImage = {
  sourceId: string
  width: number
  height: number
  matrix: HomographyMatrixTuple
}

export function validImageDimensions(w: number, h: number) {
  return [w, h].every(v => Number.isInteger(v) && v > 0 && v <= MAX_IMAGE_SIDE) && w * h <= MAX_IMAGE_PIXELS
}

export function validPlacement(m: HomographyMatrixTuple, w: number, h: number) {
  if (!Array.isArray(m) || m.length !== 9 || !m.every(Number.isFinite) || !validImageDimensions(w, h)) return false
  const [a,b,c,d,e,f,g,h0,i] = m
  if (Math.abs(a*(e*i-f*h0)-d*(b*i-c*h0)+g*(b*f-c*e)) < 1e-12) return false
  const xs: number[] = [], ys: number[] = []
  for (const x of [0,w]) for (const y of [0,h]) {
    const z = c*x + f*y + i
    if (!(z > 1e-8)) return false
    xs.push((a*x+d*y+g)/z)
    ys.push((b*x+e*y+h0)/z)
  }
  const span = (v: number[]) => Math.max(...v) - Math.min(...v)
  return [...xs,...ys].every(v => Math.abs(v) < 1e8) && span(xs)*span(ys) <= 64 * 1024 * 1024 &&
    Math.max(span(xs),span(ys)) <= 32768
}

export function validImagePayload(src: string) {
  if (typeof src !== 'string' || src.length > Math.ceil(MAX_IMAGE_BYTES / 3)*4 + 32 ||
      !/^data:image\/(png|jpeg|webp);base64,/.test(src)) return false
  const n = src.length - src.indexOf(',') - 1
  return n > 0 && n % 4 === 0 && n / 4 * 3 - (src.endsWith('==') ? 2 : src.endsWith('=') ? 1 : 0) <= MAX_IMAGE_BYTES
}

// Inspect the encoded dimensions before decoding a potentially huge bitmap.
// Limit the JPEG marker walk even for files with large metadata segments.
export function validImageHeader(src: string, width: number, height: number) {
  if (!validImagePayload(src) || !validImageDimensions(width, height)) return false
  const offset = src.indexOf(',') + 1
  try {
    const bytes = Uint8Array.from(atob(src.slice(offset, offset + 1024 * 1024)), c => c.charCodeAt(0))
    const view = new DataView(bytes.buffer)
    const matches = (w: number, h: number) => w === width && h === height || w === height && h === width
    if (src.startsWith('data:image/png;')) return view.getUint32(0) === 0x89504e47 &&
      view.getUint32(12) === 0x49484452 && matches(view.getUint32(16), view.getUint32(20))
    if (src.startsWith('data:image/webp;')) {
      if (view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57454250) return false
      switch (view.getUint32(12)) {
        case 0x56503858: return !(bytes[20] & 2) && matches(1+(view.getUint32(23,true) >>> 8), 1+(view.getUint32(26,true) >>> 8))
        case 0x56503820: return matches(view.getUint16(26,true)&16383, view.getUint16(28,true)&16383)
        case 0x5650384c: {
          const bits = view.getUint32(21,true)
          return matches(1+(bits&16383),1+((bits>>>14)&16383))
        }
      }
      return false
    }
    if (view.getUint16(0) !== 0xffd8) return false
    for (let i=2; i+9<bytes.length;) {
      if (bytes[i++] !== 0xff) return false
      while (bytes[i] === 0xff) i++
      const marker = bytes[i++]
      if (marker === 0xda || marker === 0xd9) return false
      if (marker >= 0xc0 && marker <= 0xc3) return matches(view.getUint16(i+5),view.getUint16(i+3))
      const size = view.getUint16(i)
      if (size < 2) return false
      i += size
    }
  } catch { return false }
  return false
}
