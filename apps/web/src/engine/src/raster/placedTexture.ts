import type { AccumulationBuffer } from '../buffers/AccumulationBuffer'
import type { BlitPasses } from './blitPasses'
import { composeMatrix, invertMatrix, translationMatrix, type Matrix3 } from './matrix'

// One premultiplied upload per source, shared by every destination tile.
// The transform shader performs its own interpolation at texel centres.
export function placedTexture(gl: WebGLRenderingContext, image: HTMLImageElement) {
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
  } finally {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const source = { texture, width: image.naturalWidth, height: image.naturalHeight }
  return {
    image,
    destroy: () => gl.deleteTexture(texture),
    draw(passes: BlitPasses, target: AccumulationBuffer, x: number, y: number, matrix: Matrix3) {
      const inverse = composeMatrix(invertMatrix(matrix), translationMatrix(x, y))
      target.beginDraw()
      passes.transform(source, inverse, target.width, target.height, target.fbo)
      target.endDraw()
    },
  }
}
