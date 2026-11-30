import {PIXEL_MODULO_MODES, type PixelModuloMode} from '@grafetto/shared'
import tableUrl from './kritaModulo.bin?url&inline'

/** The bake stores one byte per destination (x), source (y) and blend mode. */
export function createModuloTexture(gl: WebGLRenderingContext, mode: PixelModuloMode): WebGLTexture {
  const offset = PIXEL_MODULO_MODES.indexOf(mode) * 65536
  const encoded = tableUrl.slice(tableUrl.indexOf(',') + 1)
  // Decode just this mode, extending the slice to whole base64 groups.
  const firstGroup = Math.floor(offset / 3)
  const lastGroup = Math.ceil((offset + 65536) / 3)
  const data = atob(encoded.slice(firstGroup * 4, lastGroup * 4))
  const start = offset % 3
  const bytes = Uint8Array.from(data.slice(start, start + 65536), c => c.charCodeAt(0))
  const texture = gl.createTexture()
  if (!texture) throw Error('Could not create the Pixel Modulo channel table')
  const previous = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null
  try {
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 256, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, bytes)
    return texture
  } catch (error) {
    gl.deleteTexture(texture)
    throw error
  } finally {
    gl.bindTexture(gl.TEXTURE_2D, previous)
  }
}
