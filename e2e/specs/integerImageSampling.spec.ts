import { expect, test } from '@playwright/test'
import { integerImageSamplingGLSL } from '../../apps/web/src/engine/src/raster/integerImageSampling'
import fixtures from '../../apps/web/src/engine/src/raster/affineImageSpan16.full-qt-fixtures.json'

for (const channel of ['r', 'a'] as const) {
  test(`integer pyramid residual matches Qt grayscale coverage on ${channel}`, async ({ page }) => {
    const cases = fixtures.cases.filter(c => [0, 1, 2].includes(c.index))
    // A native identity dab copies the unbordered source without interpolation.
    const level = cases[2]
    const identity = { ...level, width: level.levelWidth-2, height: level.levelHeight-2,
      inverse: [1,0,0,1,1,1], mask: [] as number[] }
    for (let y=1; y<level.levelHeight-1; y++) {
      for (let x=1; x<level.levelWidth-1; x++) {
        identity.mask.push(255-level.levelPremul[4*(y*level.levelWidth+x)])
      }
    }
    cases.push(identity)
    const result = await page.evaluate(({ cases, fragment, channel }) => {
      const canvas = document.createElement('canvas')
      const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false })!
      const program = gl.createProgram()!
      for (const [type, source] of [
        [gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'],
        [gl.FRAGMENT_SHADER, `precision highp float;
          ${fragment}
          uniform sampler2D image;
          uniform mat3 inverse;
          uniform vec2 size;
          void main(){
            vec2 uv=(inverse*vec3(gl_FragCoord.xy,1.)).xy/size;
            float coverage=integerImageSample(image,uv,1.,vec4(0.,0.,100.,100.),vec4(0.,0.,size)).${channel};
            gl_FragColor=vec4(coverage,0.,0.,1.);
          }`],
      ] as const) {
        const shader = gl.createShader(type)!
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!)
        gl.attachShader(program, shader)
      }
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!)
      gl.useProgram(program)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW)
      const position = gl.getAttribLocation(program, 'p')
      gl.enableVertexAttribArray(position)
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      for (const param of [gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER]) gl.texParameteri(gl.TEXTURE_2D, param, gl.NEAREST)
      for (const param of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, param, gl.CLAMP_TO_EDGE)
      gl.disable(gl.DITHER)
      const format = channel === 'r' ? gl.LUMINANCE : gl.ALPHA
      return cases.map(c => {
        const [a,b,d,e,x,y] = c.inverse
        gl.uniformMatrix3fv(gl.getUniformLocation(program, 'inverse'), false, [a,b,0,d,e,0,x,y,1])
        gl.uniform2f(gl.getUniformLocation(program, 'size'), c.levelWidth, c.levelHeight)
        const pixels = Uint8Array.from(c.levelPremul.filter((_, i) => i % 4 === 0), gray => 255-gray)
        gl.texImage2D(gl.TEXTURE_2D, 0, format, c.levelWidth, c.levelHeight, 0, format, gl.UNSIGNED_BYTE, pixels)
        gl.viewport(0, 0, c.width, c.height)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const out = new Uint8Array(c.width*c.height*4)
        gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, out)
        return Array.from(out.filter((_, i) => i % 4 === 0))
      })
    }, { cases, fragment: integerImageSamplingGLSL(channel), channel })
    for (const [i, actual] of result.entries()) expect(actual).toEqual(cases[i].mask)
  })
}
