import { LAYER_BLEND_MODES } from '@grafetto/shared'
import { AccumulationBuffer } from '../buffers/AccumulationBuffer'
import type { CompositeItem } from './LayerCompositor'
import { DISPLAY_VERT } from './shaders'
import { createProgram, getUniforms } from './utils'

// Inputs are premultiplied. Only the overlap uses the blend function. The
// fixed-function stage finishes source-over, or source-atop inside a clip group.
const FRAGMENT = `
  precision highp float;
  varying vec2 v_uv;
  uniform sampler2D u_source, u_back;
  uniform int u_mode;
  uniform bool u_atop;
  void main() {
    vec4 s = texture2D(u_source, v_uv);
    if (u_mode == 4) {
      // Unpainted pixels preserve the layer. Black conceals, white restores.
      gl_FragColor = vec4(0., 0., 0., clamp(s.a - dot(s.rgb, vec3(.2126,.7152,.0722)), 0., 1.));
      return;
    }
    vec4 d = texture2D(u_back, v_uv);
    vec3 a = s.rgb / max(s.a, 1.0/255.0);
    vec3 b = d.rgb / max(d.a, 1.0/255.0);
    vec3 c = a;
    if (u_mode == 1) c = a*b;
    if (u_mode == 2) c = a+b-a*b;
    if (u_mode == 3) c = mix(2.0*a*b, 1.0-2.0*(1.0-a)*(1.0-b), step(vec3(0.5), b));
    gl_FragColor = vec4(mix(s.rgb, c*s.a, u_atop ? 1.0 : d.a), s.a);
  }`

export function createLayerBlend(gl: WebGLRenderingContext) {
  const program = createProgram(gl, DISPLAY_VERT, FRAGMENT)
  const u = getUniforms(gl, program, ['u_source', 'u_back', 'u_mode', 'u_atop'])
  const pos = gl.getAttribLocation(program, 'a_position')
  return (quad: WebGLBuffer, items: readonly CompositeItem[], target: AccumulationBuffer,
    draw: (item: CompositeItem, into: AccumulationBuffer) => void,
    scratch?: [AccumulationBuffer, AccumulationBuffer]) => {
    const owned: AccumulationBuffer[] = []
    function allocate() {
      const buf = new AccumulationBuffer(gl, target.width, target.height, 'nearest')
      owned.push(buf)
      return buf
    }
    try {
      const [source, back] = scratch ?? [allocate(), allocate()]
      let group: AccumulationBuffer | undefined
      function blend(item: CompositeItem, src: AccumulationBuffer, dest: AccumulationBuffer, atop: boolean) {
        gl.activeTexture(gl.TEXTURE0)
        if (!item.mask) dest.copyTo(back)
        gl.bindFramebuffer(gl.FRAMEBUFFER, dest.fbo)
        gl.viewport(0, 0, target.width, target.height)
        gl.useProgram(program)
        gl.bindBuffer(gl.ARRAY_BUFFER, quad)
        gl.enableVertexAttribArray(pos)
        gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
        gl.bindTexture(gl.TEXTURE_2D, src.texture)
        gl.uniform1i(u.u_source, 0)
        gl.activeTexture(gl.TEXTURE1)
        gl.bindTexture(gl.TEXTURE_2D, back.texture)
        gl.uniform1i(u.u_back, 1)
        gl.uniform1i(u.u_mode, item.mask ? 4 : LAYER_BLEND_MODES.indexOf(item.blendMode ?? 'normal'))
        gl.uniform1i(u.u_atop, Number(atop))
        gl.activeTexture(gl.TEXTURE0)
        gl.enable(gl.BLEND)
        gl.blendFunc(item.mask ? gl.ZERO : atop ? gl.DST_ALPHA : gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
        gl.disable(gl.BLEND)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      }
      for (let i = 0; i < items.length; i++) {
        const base = items[i]
        if (base.clipBase) continue // display filter excluded its base
        if (items[i + 1]?.clipBase === base.id) {
          group ??= allocate()
          group.clear()
          draw(base, group)
          while (items[i + 1]?.clipBase === base.id) {
            const clip = items[++i]
            source.clear()
            draw(clip, source)
            // Mask the clipped paint before compositing it. Cutting the
            // group itself would punch a hole through the base as well.
            while (items[i + 1]?.mask && items[i + 1].clipBase === clip.id) {
              const mask = items[++i]
              back.clear()
              draw(mask, back)
              blend(mask, back, source, false)
            }
            blend(clip, source, group, true)
          }
          blend(base, group, target, false)
        } else if (base.blendMode && base.blendMode !== 'normal') {
          source.clear()
          draw(base, source)
          blend(base, source, target, false)
        } else draw(base, target)
      }
    } finally {
      for (const buffer of owned) buffer.destroy()
    }
  }
}
