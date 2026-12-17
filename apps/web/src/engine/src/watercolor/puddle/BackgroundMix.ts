import type { WatercolorPasses } from '../../raster/WatercolorPasses'
import { puddleDimensions, puddleLowDimensions, type PuddleSize } from './PuddleDimensions'
import { createPuddleNoiseTexture } from './PortablePuddleNoise'
import type { ReadPuddleParameters } from './PuddleParameters'
import { AccumulationBuffer } from '../../buffers/AccumulationBuffer'
import { createProgram } from '../../raster/utils'
/** M70 background diffusion and spatial distortion outside selected pigment peaks.
 * Room M70 uses the offline lattice; Mini retains the approved legacy hash for reference. */
export function createBackgroundMix(
  gl: WebGLRenderingContext,
  size: PuddleSize,
  readParameters: ReadPuddleParameters,
  portableNoise = false,
  scale = 1,
  origin: [number, number] = [0, 0],
  m15?: { passes: WatercolorPasses; paperW: number; paperH: number },
  edgeStrength?: number,
) {
  const { width, height } = puddleDimensions(size),
    low = puddleLowDimensions(size)
  const noiseTexture = portableNoise ? createPuddleNoiseTexture(gl) : null
  let capturedStrength = 0.65,
    capturedDistortion = 0.6
  const make = () => new AccumulationBuffer(gl, low.width, low.height, 'linear')
  const eligible = make(),
    gate = make(),
    p0 = make(),
    c0 = make(),
    pa = make(),
    ca = make(),
    pb = make(),
    cb = make(),
    full = new AccumulationBuffer(gl, width, height)
  const vertex = 'attribute vec2 pos;varying vec2 uv;void main(){uv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}'
  const liveEdge = edgeStrength !== undefined
  const eligibility = createProgram(
    gl,
    vertex,
    liveEdge ? `
    precision highp float;
    varying vec2 uv;
    uniform sampler2D initial,reference,coverage;
    uniform vec2 margin;
    void main(){
      // Estimate local resistance without cloning hard silhouettes at ±12px.
      float weight=0., total=0.;
      for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
        vec2 d=vec2(float(x),float(y));
        vec2 p=uv+d*margin*.5;
        float a=texture2D(initial,p).a, b=texture2D(reference,p).a;
        float k=1./(1.+dot(d,d));
        total+=k*clamp((a-b)/max(.016,a),0.,1.);
        weight+=k;
      }
      vec4 cov=texture2D(coverage,uv);
      float gate=1.-smoothstep(.02,.18,total/weight);
      gl_FragColor=vec4(gate*cov.a*smoothstep(0.,.015,cov.b));
    }` :
    `precision highp float;varying vec2 uv;uniform sampler2D initial,reference,coverage;uniform vec2 margin;void main(){float peak=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 q=uv+vec2(float(x),float(y))*margin;float a=texture2D(initial,q).a,b=texture2D(reference,q).a;if(a>.004)peak=max(peak,clamp(1.-b/a,0.,1.));}vec4 cov=texture2D(coverage,uv);float g=(1.-smoothstep(.03,.12,peak))*cov.a*step(.002,cov.b);gl_FragColor=vec4(g);}`,
  )

  const copy = createProgram(
    gl,
    vertex,
    'precision highp float;varying vec2 uv;uniform sampler2D source;uniform vec2 texel;void main(){gl_FragColor=.25*(texture2D(source,uv+texel*.5)+texture2D(source,uv-texel*.5)+texture2D(source,uv+vec2(texel.x,-texel.y)*.5)+texture2D(source,uv+vec2(-texel.x,texel.y)*.5));}',
  )
  const protect = m15 ? createProgram(gl, vertex, `precision highp float;varying vec2 uv;uniform sampler2D eligible,initialP,initialC,goalP,goalC;uniform vec2 margin;float peak(vec3 x){return max(x.r,max(x.g,x.b));}void main(){float motion=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 q=uv+vec2(float(x),float(y))*margin;float p=texture2D(initialP,q).a,r=texture2D(goalP,q).a;vec3 c=texture2D(initialC,q).rgb,d=texture2D(goalC,q).rgb;motion=max(motion,max(abs(p-r)/max(.02,max(p,r)),peak(abs(c-d))/max(.02,max(peak(c),peak(d)))));}gl_FragColor=vec4(texture2D(eligible,uv).a*(1.-smoothstep(.035,.12,motion)));}`) : null
  const reconstruct = createProgram(
    gl,
    vertex,
    m15 ? 'precision highp float;varying vec2 uv;uniform sampler2D source,lowBefore,lowAfter,coverage;uniform float strength;void main(){vec4 delta=texture2D(lowAfter,uv)-texture2D(lowBefore,uv);float wet=step(.002,texture2D(coverage,uv).a);gl_FragColor=clamp(texture2D(source,uv)+strength*delta*wet,0.,1.);}' :
    `precision highp float;varying vec2 uv;uniform sampler2D source,lowBefore,lowAfter,coverage,eligible,raw,solvent;uniform float strength,distortion;uniform vec2 worldSize,worldOrigin;
 ${portableNoise ? 'uniform sampler2D noiseLattice;float hash(vec2 p){return texture2D(noiseLattice,(p+.5)/256.).r;}' : 'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}'}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);}
 vec2 flow(vec2 p){return vec2(noise(p/36.+vec2(17.,3.)),noise(p/36.+vec2(3.,51.)))*2.-1.+.35*(vec2(noise(p/13.+vec2(81.,7.)),noise(p/13.+vec2(8.,91.)))*2.-1.);}
 ${liveEdge ? `
 uniform float edgeStrength;
 void main(){
   vec2 world=uv*worldSize+worldOrigin;
   vec2 drift=flow(world);
   float grain=noise(world/4.7+vec2(23.,17.))-.5;
   vec2 offset=(drift*22.+vec2(grain,-grain)*3.)*distortion/worldSize;
   float wet=smoothstep(.002,.03,4.*texture2D(solvent,uv).a);
   vec2 to=uv+offset;
   // Limit excursions approaching the dry edge. Use identical coordinates
   // for pigment and chroma so the front cannot split into colour fringes.
   float path=min(texture2D(coverage,to).a,texture2D(coverage,uv+offset*.5).a);
   vec2 front=uv+offset*smoothstep(.05,.92,path);
   float g=texture2D(eligible,front).r;
   float own=texture2D(eligible,uv).r;
   float permission=mix(own,g,.72);
   float blend=smoothstep(.11,.88,permission);
   vec4 moving=mix(texture2D(lowAfter,uv),texture2D(lowAfter,front),g);
   vec4 base=texture2D(source,uv);
   vec4 wash=mix(base,moving,strength*blend);
   // A narrow deposition line, paired with a paler inner shoulder.
   // Uniform washes and the outer (dry) silhouette have no such front.
   float ridge=1.-smoothstep(.025,.19,abs(permission-.43));
   float shoulder=1.-smoothstep(.08,.35,abs(permission-.72));
   float interior=smoothstep(.65,.97,min(texture2D(coverage,uv).a,path));
   float amount=(ridge-.48*shoulder)*edgeStrength*strength*interior;
   wash+=amount*(.22+.16*grain)*wash;
   gl_FragColor=clamp(mix(texture2D(raw,uv),wash,wet),0.,1.);
 }` : `
 void main(){float ownGate=texture2D(eligible,uv).r;vec2 shifted=clamp(uv+flow(uv*worldSize+worldOrigin)*24.*distortion*ownGate/worldSize,vec2(0.),vec2(1.));float admissible=texture2D(eligible,shifted).r*step(.002,texture2D(coverage,shifted).a);vec4 displaced=mix(texture2D(lowAfter,uv),texture2D(lowAfter,shifted),admissible);float wet=step(.002,texture2D(coverage,uv).a);vec4 result=mix(texture2D(source,uv),displaced,strength*wet*ownGate);float fluid=smoothstep(0.,.03,4.*texture2D(solvent,uv).a);gl_FragColor=clamp(mix(texture2D(raw,uv),result,fluid),0.,1.);}`}`,
  )
  const smooth = createProgram(
    gl,
    vertex,
    'precision highp float;varying vec2 uv;uniform sampler2D source,eligible;uniform vec2 stride;void main(){vec4 own=texture2D(source,uv),value=own;float wi=texture2D(eligible,uv).r;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){if(x==0&&y==0)continue;vec2 p=uv+vec2(float(x),float(y))*stride;float wj=texture2D(eligible,p).r;value+=.08*min(wi,wj)*(texture2D(source,p)-own);}gl_FragColor=clamp(value,0.,1.);}',
  )
  const quad = gl.createBuffer()!
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  function draw(
    program: WebGLProgram,
    out: AccumulationBuffer,
    textures: Record<string, AccumulationBuffer>,
    uniform?: () => void,
  ) {
    out.beginReplaceDraw()
    gl.disable(gl.SCISSOR_TEST)
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    const a = gl.getAttribLocation(program, 'pos')
    gl.enableVertexAttribArray(a)
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    Object.entries(textures).forEach(([name, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t.texture)
      gl.uniform1i(gl.getUniformLocation(program, name), i)
    })
    uniform?.()
    gl.drawArrays(gl.TRIANGLES, 0, 6)
    out.endDraw()
    gl.activeTexture(gl.TEXTURE0)
  }
  return {
    capture(initial: AccumulationBuffer, reference: AccumulationBuffer, coverage: AccumulationBuffer) {
      capturedStrength = readParameters().backgroundStrength ?? 0.65
      capturedDistortion = readParameters().backgroundDistortion ?? 0.6
      draw(eligibility, eligible, { initial, reference, coverage }, () =>
        gl.uniform2f(gl.getUniformLocation(eligibility, 'margin'), 12 / (scale * width), 12 / (scale * height)),
      )
    },
    readEligibility: () => eligible.readPixels(),
    ops(
      p: AccumulationBuffer,
      c: AccumulationBuffer,
      coverage: AccumulationBuffer,
      initialP: AccumulationBuffer,
      initialC: AccumulationBuffer,
      solvent: AccumulationBuffer,
    ) {
      const strength = capturedStrength
      const distortion = capturedDistortion
      const setStrength = () => {
        gl.uniform1f(gl.getUniformLocation(reconstruct, 'strength'), strength)
        gl.uniform1f(gl.getUniformLocation(reconstruct, 'distortion'), distortion)
        gl.uniform2f(gl.getUniformLocation(reconstruct, 'worldSize'), width * scale, height * scale)
        gl.uniform2f(gl.getUniformLocation(reconstruct, 'worldOrigin'), ...origin)
        if (liveEdge) gl.uniform1f(gl.getUniformLocation(reconstruct, 'edgeStrength'), edgeStrength)
        if (noiseTexture) {
          gl.activeTexture(gl.TEXTURE6)
          gl.bindTexture(gl.TEXTURE_2D, noiseTexture)
          gl.uniform1i(gl.getUniformLocation(reconstruct, 'noiseLattice'), 6)
        }
      }
      const ops: Array<() => void> = []
      ops.push(() =>
        protect ? draw(protect, gate, { eligible, initialP, initialC, goalP: p, goalC: c }, () =>
          gl.uniform2f(gl.getUniformLocation(protect, 'margin'), 8 / (scale * width), 8 / (scale * height))) :
        draw(copy, gate, { source: eligible }, () => gl.uniform2f(gl.getUniformLocation(copy, 'texel'), 0, 0)),
      )
      ops.push(() => {
        for (const [source, out] of [
          [p, p0],
          [c, c0],
        ])
          draw(copy, out, { source }, () => gl.uniform2f(gl.getUniformLocation(copy, 'texel'), 1 / width, 1 / height))
      })
      let ps = p0,
        cs = c0
      for (const [i, radius] of (m15 ? [8, 16, 8, 4] : [2, 4, 8, 4]).entries()) {
        const pd = i % 2 ? pb : pa,
          cd = i % 2 ? cb : ca,
          P = ps,
          C = cs
        ops.push(() => {
          for (const [source, out] of [
            [P, pd],
            [C, cd],
          ])
            if (m15) {
              m15.passes.diffuseStep({ w: low.width, h: low.height, coverage: gate }, origin[0], -origin[1] - height * scale,
                width * scale / low.width, m15.paperW, m15.paperH, source, out, radius, i % 2 === 1, gate)
            } else draw(smooth, out, { source, eligible: gate }, () =>
              gl.uniform2f(
                gl.getUniformLocation(smooth, 'stride'),
                radius / (low.width * scale),
                radius / (low.height * scale),
              ),
            )
        })
        ps = pd
        cs = cd
      }
      const finalP = ps,
        finalC = cs
      ops.push(() => {
        draw(
          reconstruct,
          full,
          m15 ? { source: p, lowBefore: p0, lowAfter: finalP, coverage }
            : { source: p, lowAfter: finalP, coverage, eligible, raw: initialP, solvent },
          setStrength,
        )
        full.copyTo(p)
      })
      ops.push(() => {
        draw(
          reconstruct,
          full,
          m15 ? { source: c, lowBefore: c0, lowAfter: finalC, coverage }
            : { source: c, lowAfter: finalC, coverage, eligible, raw: initialC, solvent },
          setStrength,
        )
        full.copyTo(c)
      })
      return ops
    },
    readback() {
      return {
        gate: gate.readPixels(),
        beforeP: p0.readPixels(),
        afterP: pb.readPixels(),
        beforeC: c0.readPixels(),
        afterC: cb.readPixels(),
      }
    },
    destroy() {
      if (protect) gl.deleteProgram(protect)
      if (noiseTexture) gl.deleteTexture(noiseTexture)
      gl.useProgram(null)
      for (const p of [eligibility, copy, reconstruct, smooth]) gl.deleteProgram(p)
      gl.deleteBuffer(quad)
      for (const b of [eligible, gate, p0, c0, pa, ca, pb, cb, full]) b.destroy()
    },
  }
}
