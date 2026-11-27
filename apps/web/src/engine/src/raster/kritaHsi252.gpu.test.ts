import { chromium } from '@playwright/test'
import { expect, it } from 'vitest'
import { createBrushCompositeFragment } from './brushBehaviorShaders'

// Opt in: GRAFETTO_GPU_TEST=1 pnpm exec vitest run apps/web/src/engine/src/raster/kritaHsi252.gpu.test.ts
it.skipIf(process.env.GRAFETTO_GPU_TEST!=='1')('compiles HSI shader and composites all eight modes with transparent and translucent bases', async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try {
  const page=await browser.newPage()
  const result=await page.evaluate((fragment)=>{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=1
   const gl=canvas.getContext('webgl',{premultipliedAlpha:true,preserveDrawingBuffer:true})
   if(!gl)throw Error('WebGL unavailable')
   const compile=(type:number,source:string)=>{const s=gl.createShader(type)!;gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)??'shader compile');return s}
   const program=gl.createProgram()!;gl.attachShader(program,compile(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}'));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)??'link');gl.useProgram(program)
   const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const loc=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0)
   const texture=(unit:number,name:string,rgba:number[])=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(rgba));gl.uniform1i(gl.getUniformLocation(program,name),unit)}
   gl.uniform2f(gl.getUniformLocation(program,'u_resolution'),1,1);gl.uniform1f(gl.getUniformLocation(program,'u_mode'),6);gl.uniform1f(gl.getUniformLocation(program,'u_opacity'),1);gl.uniform1f(gl.getUniformLocation(program,'u_physicalAccumulation'),1)
   const samples:number[][]=[]
   for(const [base,ink] of [[[0,0,0,0],[128,0,0,128]],[[64,64,64,128],[128,0,0,128]],[[32,64,96,128],[102,26,51,128]],[[64,128,192,255],[203,52,102,255]]]){texture(0,'u_original',base);texture(1,'u_strokeCoverage',ink);for(let mode=70;mode<=77;mode++){gl.uniform1f(gl.getUniformLocation(program,'u_blend'),mode);gl.drawArrays(gl.TRIANGLES,0,3);const pixel=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);samples.push([...pixel])}}
   return samples
  },createBrushCompositeFragment(true))
  for(const pixel of result.slice(0,8)){expect(pixel[0]).toBeCloseTo(128,0);expect(pixel.slice(1,3)).toEqual([0,0]);expect(pixel[3]).toBe(128)}
  // HSI color: red source over half-alpha gray; source blend = (1,.25,.25).
  for(const [actual,expected] of result[8].map((x,i)=>[x,[160,48,48,192][i]]))expect(Math.abs(actual-expected)).toBeLessThanOrEqual(2)
  // Independent source-derived HSI expectations, in mode order 70..77.
  // Inputs are premultiplied RGBA; compare with <=2 U8 units of GPU rounding.
  const expectedPartial=[[120,60,101,192],[117,63,102,192],[81,77,123,192],[74,77,130,192],[90,77,114,192],[81,75,119,192],[127,107,137,192],[67,45,73,192]]
  const expectedOpaque=[[212,61,111,255],[199,71,114,255],[56,128,200,255],[28,128,228,255],[92,128,164,255],[55,119,183,255],[239,247,255,255],[0,0,0,255]]
  for(const [offset,expected] of [[16,expectedPartial],[24,expectedOpaque]] as const)for(let mode=0;mode<8;mode++)for(let channel=0;channel<4;channel++)expect(Math.abs(result[offset+mode][channel]-expected[mode][channel])).toBeLessThanOrEqual(2)

 } finally {await browser.close()}
},30000)
