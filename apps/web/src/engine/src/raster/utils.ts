export class ShaderProgramError extends Error {}

export function createShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new ShaderProgramError(`Shader compile error: ${info}`)
  }
  return shader
}

export function createProgram(gl: WebGLRenderingContext, vertSrc: string, fragSrc: string): WebGLProgram {
  const vert = createShader(gl, gl.VERTEX_SHADER, vertSrc)
  let frag: WebGLShader
  try { frag = createShader(gl, gl.FRAGMENT_SHADER, fragSrc) }
  catch (error) { gl.deleteShader(vert); throw error }
  const program = gl.createProgram()!
  gl.attachShader(program, vert)
  gl.attachShader(program, frag)
  gl.linkProgram(program)
  gl.deleteShader(vert)
  gl.deleteShader(frag)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new ShaderProgramError(`Program link error: ${info}`)
  }
  return program
}

export function getUniforms(
  gl: WebGLRenderingContext,
  program: WebGLProgram,
  names: string[],
): Record<string, WebGLUniformLocation | null> {
  const locs: Record<string, WebGLUniformLocation | null> = {}
  for (const name of names) {
    locs[name] = gl.getUniformLocation(program, name)
  }
  return locs
}

// Unit quad covering -0.5..0.5 (used for dab rendering)
export function createQuadBuffer(gl: WebGLRenderingContext): WebGLBuffer {
  const buf = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -0.5, -0.5,
     0.5, -0.5,
    -0.5,  0.5,
    -0.5,  0.5,
     0.5, -0.5,
     0.5,  0.5,
  ]), gl.STATIC_DRAW)
  return buf
}

// Full-screen quad covering -1..1 (used for display/composite passes)
export function createFullscreenQuad(gl: WebGLRenderingContext): WebGLBuffer {
  const buf = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1,  1, -1,  -1, 1,
    -1,  1,  1, -1,   1, 1,
  ]), gl.STATIC_DRAW)
  return buf
}
