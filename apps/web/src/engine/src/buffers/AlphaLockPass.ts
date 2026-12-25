import { AccumulationBuffer } from './AccumulationBuffer'
import type { TiledLayerBuffer } from './TiledLayerBuffer'
import { createProgram } from '../raster/utils'

// Mixer and digital brushes can replace pixels, copy regions or change blend
// equations. Keep their working surfaces private and constrain the final tile
// writes once per batch. Only tiles actually written need a frozen copy.
export class AlphaLockPass {
  private readonly program: WebGLProgram
  private readonly triangle: WebGLBuffer
  private readonly pool: AccumulationBuffer[] = []
  private readonly gl: WebGLRenderingContext

  constructor(gl: WebGLRenderingContext) {
    this.gl = gl
    this.program = createProgram(gl, `
      attribute vec2 position;
      varying vec2 uv;
      void main(){ uv=position*.5+.5; gl_Position=vec4(position,0.,1.); }
    `, `
      precision highp float;
      varying vec2 uv;
      uniform sampler2D original, painted;
      void main(){
        vec4 a=texture2D(original,uv), b=texture2D(painted,uv);
        gl_FragColor=b.a>0. ? vec4(clamp(b.rgb/b.a,0.,1.)*a.a,a.a) : a;
      }
    `)
    this.triangle = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.triangle)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW)
  }

  private copy(tile: AccumulationBuffer) {
    const index = this.pool.findIndex(b => b.width === tile.width && b.height === tile.height)
    const copy = index < 0 ? new AccumulationBuffer(this.gl, tile.width, tile.height, 'nearest') : this.pool.splice(index, 1)[0]
    tile.copyRegionInto(copy, 0, 0, 0, 0, tile.width, tile.height)
    return copy
  }

  run<T>(layer: TiledLayerBuffer, paint: () => T): T {
    if (layer.beforeTileWrite) return paint()
    const { gl, program } = this
    const saved = new Map<AccumulationBuffer, AccumulationBuffer>()
    layer.suspendEviction()
    layer.beforeTileWrite = tile => {
      if (saved.has(tile)) return
      const binding = gl.getParameter(gl.TEXTURE_BINDING_2D)
      const framebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING)
      try { saved.set(tile, this.copy(tile)) }
      finally {
        gl.bindTexture(gl.TEXTURE_2D, binding)
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
      }
    }
    try { return paint() }
    finally {
      layer.beforeTileWrite = undefined
      try {
        for (const [tile, original] of saved) {
          const painted = this.copy(tile)
          tile.beginReplaceDraw()
          gl.useProgram(program)
          const pos = gl.getAttribLocation(program, 'position')
          gl.bindBuffer(gl.ARRAY_BUFFER, this.triangle)
          gl.enableVertexAttribArray(pos)
          gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
          gl.activeTexture(gl.TEXTURE0)
          gl.bindTexture(gl.TEXTURE_2D, original.texture)
          gl.uniform1i(gl.getUniformLocation(program, 'original'), 0)
          gl.activeTexture(gl.TEXTURE1)
          gl.bindTexture(gl.TEXTURE_2D, painted.texture)
          gl.uniform1i(gl.getUniformLocation(program, 'painted'), 1)
          gl.drawArrays(gl.TRIANGLES, 0, 3)
          gl.disableVertexAttribArray(pos)
          gl.activeTexture(gl.TEXTURE0)
          tile.endDraw()
          this.pool.push(painted)
        }
      } finally {
        this.pool.push(...saved.values())
        while (this.pool.length > 4) this.pool.pop()!.destroy()
        layer.resumeEviction()
      }
    }
  }

  destroy() {
    this.pool.forEach(buffer => buffer.destroy())
    this.gl.deleteBuffer(this.triangle)
    this.gl.deleteProgram(this.program)
  }
}
