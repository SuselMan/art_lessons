import { isPixelModuloMode, rgbBlendCode, type PixelModuloMode } from '@grafetto/shared'
import { createModuloTexture } from './kritaModulo'
import { BRUSH_BLEND_GLSL, createBrushBlendGLSL, MODULO_BLEND_GLSL } from './brushBehaviorShaders'
import { AccumulationBuffer } from '../buffers/AccumulationBuffer'
import type { CompositeItem } from './LayerCompositor'
import { DISPLAY_VERT } from './shaders'
import { createProgram, getUniforms } from './utils'

// Inputs are premultiplied. Only the overlap uses the blend function. The
// fixed-function stage finishes source-over, or source-atop inside a clip group.
export function layerBlendFragment(extended: boolean) {
  return `
  precision highp float;
  varying vec2 v_uv;
  uniform sampler2D u_source, u_back, u_before;
  uniform int u_mode;
  uniform bool u_atop;
  ${extended ? createBrushBlendGLSL() + MODULO_BLEND_GLSL : BRUSH_BLEND_GLSL}
  void main() {
    vec4 s = texture2D(u_source, v_uv);
    if (u_mode == -1 || u_mode == -2) {
      // Unpainted pixels preserve the layer. Black conceals, white restores.
      float hide = clamp(s.a - dot(s.rgb, vec3(.2126,.7152,.0722)), 0., 1.);
      gl_FragColor = u_mode == -2
        ? mix(texture2D(u_back, v_uv), texture2D(u_before, v_uv), hide)
        : vec4(0., 0., 0., hide);
      return;
    }
    if (s.a == 0.0 && u_mode != 100) {
      gl_FragColor = vec4(0.0);
      return;
    }
    vec4 d = texture2D(u_back, v_uv);
    vec3 a = s.rgb / max(s.a, 1.0/255.0);
    vec3 b = d.rgb / max(d.a, 1.0/255.0);
    ${extended ? `if (u_mode == 100) {
      // SAI luminosity adds straight RGB weighted by source coverage.
      float alpha = u_atop ? d.a : s.a + d.a * (1.0 - s.a);
      gl_FragColor = vec4(roundLightenU8(b + a*s.a)*alpha, alpha);
      return;
    }
    ` : ''}
    vec3 c = ${extended ? 'u_mode == 92 ? moduloBlend(b,a) : ' : ''}brushBlend(b,a,float(u_mode));
    gl_FragColor = vec4(mix(s.rgb, c*s.a, u_atop ? 1.0 : d.a), s.a);
  }`
}

export function createLayerBlend(gl: WebGLRenderingContext) {
  // The common modes and masks do not need to compile the extended Krita bank.
  function compile(extended: boolean) {
    const program = createProgram(gl, DISPLAY_VERT, layerBlendFragment(extended))
    const u = getUniforms(gl, program, ['u_source', 'u_back', 'u_before', 'u_mode', 'u_atop', 'u_moduloTable'])
    return { program, u, pos: gl.getAttribLocation(program, 'a_position') }
  }
  let basic: ReturnType<typeof compile> | undefined
  let extended: ReturnType<typeof compile> | undefined
  const tables = new Map<PixelModuloMode, WebGLTexture>()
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
      function blend(item: CompositeItem, src: AccumulationBuffer, dest: AccumulationBuffer, atop: boolean, before?: AccumulationBuffer) {
        const mode = before ? -2 : item.mask ? -1 : rgbBlendCode(item.blendMode)
        const { program, u, pos } = mode <= 25 ? basic ??= compile(false) : extended ??= compile(true)
        gl.activeTexture(gl.TEXTURE0)
        if (!item.mask || before) dest.copyTo(back)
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
        if (before) {
          gl.activeTexture(gl.TEXTURE2)
          gl.bindTexture(gl.TEXTURE_2D, before.texture)
        }
        gl.uniform1i(u.u_before, before ? 2 : 1)
        if (isPixelModuloMode(item.blendMode)) {
          gl.activeTexture(gl.TEXTURE3)
          const table = tables.get(item.blendMode) ?? createModuloTexture(gl, item.blendMode)
          tables.set(item.blendMode, table)
          gl.bindTexture(gl.TEXTURE_2D, table)
        }
        gl.uniform1i(u.u_moduloTable, mode === 92 ? 3 : 1)
        gl.uniform1i(u.u_mode, mode)
        gl.uniform1i(u.u_atop, Number(atop))
        gl.activeTexture(gl.TEXTURE0)
        if (before || mode === 100) gl.disable(gl.BLEND)
        else gl.enable(gl.BLEND)
        gl.blendFunc(item.mask ? gl.ZERO : atop ? gl.DST_ALPHA : gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
        gl.disable(gl.BLEND)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      }
      // Keep pass-through blending. Capture the backdrop once per masked
      // folder, then interpolate against it after all children have drawn.
      const starts = new Map<string, Set<string>>()
      const saved = new Map<string, AccumulationBuffer>()
      const free: AccumulationBuffer[] = []
      const visible = new Set(items.filter(row => !row.clipBase).map(row => row.id))
      for (const mask of items) {
        const first = mask.folderMembers?.find(id => visible.has(id))
        if (!first || !mask.clipBase) continue
        const ids = starts.get(first) ?? new Set<string>()
        ids.add(mask.clipBase)
        starts.set(first, ids)
      }
      for (let i = 0; i < items.length; i++) {
        const base = items[i]
        if (base.folderMembers && base.clipBase) {
          const before = saved.get(base.clipBase)
          if (!before) continue
          source.clear()
          draw(base, source)
          blend(base, source, target, false, before)
          if (items[i + 1]?.clipBase !== base.clipBase) {
            saved.delete(base.clipBase)
            free.push(before)
          }
          continue
        }
        for (const id of starts.get(base.id) ?? []) {
          const before = free.pop() ?? allocate()
          gl.activeTexture(gl.TEXTURE0)
          target.copyTo(before)
          saved.set(id, before)
        }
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
