import type{BrushPattern}from'@grafetto/shared'
import type{PreparedBrushImageView}from'./PreparedBrushImageView'
import type{PolygonFillBatch}from'./PolygonFillBatch'
import type{SprayShapeBatch}from'./SprayShapeBatch'
import type {BehaviorPlaced} from '../presets/brushBehavior'
import type {AccumulationBuffer} from '../buffers/AccumulationBuffer'
import {TANGENT_WASH_GLSL} from '../raster/brushBehaviorShaders'
import {createProgram} from '../raster/utils'
import type {BrushParticle,Dab} from '@grafetto/shared'
import {planParticleChunks,type ParticleState} from '../presets/brushParticle'
import {particleWidePlacementChunks} from '../presets/particleWidePlacement'
const CORNERS=[[-1,-1],[1,-1],[-1,1],[-1,1],[1,-1],[1,1]] as const
const VERT=`attribute vec2 a_position;attribute vec2 a_local;attribute vec4 a_color;attribute vec2 a_extent;
uniform vec2 u_resolution;varying vec2 v_local;varying vec4 v_color;varying vec2 v_extent;
void main(){v_local=a_local;v_color=a_color;v_extent=a_extent;vec2 p=a_position/u_resolution*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}`
const FRAG=`precision highp float;varying vec2 v_local;varying vec4 v_color;varying vec2 v_extent;uniform float u_aa;uniform bool u_curveCaps;
void main(){bool sketchWide=!u_curveCaps&&v_extent.x<0.;
float halfLength=sketchWide?-v_extent.x-1.:abs(v_extent.x);
float width=abs(v_extent.y);
bool squareCap=u_curveCaps&&(v_local.x<0.?v_extent.x<0.:v_extent.y<0.);
float d=squareCap?max(abs(v_local.x)-halfLength,abs(v_local.y))-width
 :length(vec2(max(abs(v_local.x)-halfLength,0.),v_local.y))-width;
float edge=sketchWide?floor(clamp(-d,0.,1.)*256.)/256.:clamp(.5-d,0.,1.);
float a=(u_aa>.5?edge:(d<=0.?1.:0.))*v_color.a;if(a<=0.)discard;gl_FragColor=vec4(v_color.rgb*a,a);}`
const COPY_VERT=`attribute vec2 a_position;varying vec2 v_uv;void main(){v_uv=(a_position+1.)*.5;gl_Position=vec4(a_position,0.,1.);}`
const COPY_FRAG=`precision highp float;uniform sampler2D u_source;uniform float u_opacity;uniform vec4 u_flatColor;varying vec2 v_uv;void main(){vec4 ink=texture2D(u_source,v_uv);gl_FragColor=(u_flatColor.a>.5?vec4(u_flatColor.rgb*ink.a,ink.a):ink)*u_opacity;}`
const TANGENT_WASH_LINE_FRAG=`precision highp float;
uniform sampler2D u_source;
uniform sampler2D u_previous;
uniform vec4 u_parameters;
varying vec2 v_uv;
${TANGENT_WASH_GLSL}
void main() {
 vec4 line=texture2D(u_source,v_uv);
 if(line.a==0.0) discard;
 gl_FragColor=tangentWash(texture2D(u_previous,v_uv),line.rgb,line.a,
   u_parameters.x,u_parameters.y,u_parameters.z,u_parameters.w>0.5);
}`
const PATTERN_FRAG=`precision highp float;uniform sampler2D u_source;uniform sampler2D u_pattern;uniform vec2 u_phase;uniform vec2 u_size;uniform vec4 u_rect;uniform float u_side;uniform float u_opacity;varying vec2 v_uv;
void main(){
 vec2 pixel=vec2(floor(v_uv.x*u_size.x),u_size.y-1.-floor(v_uv.y*u_size.y));
 vec2 phase=mod(u_phase+pixel,u_rect.zw);
 vec2 uv=(u_rect.xy+phase+.5)/u_side;
 gl_FragColor=texture2D(u_pattern,uv)*(texture2D(u_source,v_uv).a*u_opacity);
}`
/** Clip the dominant axis to the tile before walking a one-pixel Sketch line.
 * Pixel ownership is evaluated in document coordinates so adjacent tiles agree. */
function sketchLinePixels(
 line: readonly [number, number, number, number], aa: boolean,
 originX: number, originY: number, width: number, height: number,
 emit: (x: number, y: number, alpha: number) => void,
): void {
 const [x1,y1,x2,y2] = line.map(Math.floor)
 const dx = x2-x1, dy = y2-y1
 const vertical = Math.abs(dy) > Math.abs(dx) || (aa && Math.abs(dy) === Math.abs(dx))
 const start = vertical ? y1 : x1, end = vertical ? y2 : x2
 const minor = vertical ? x1 : y1, minorEnd = vertical ? x2 : y2
 const offset = vertical ? originY : originX
 const low = Math.max(Math.min(start,end), offset)
 const high = Math.min(Math.max(start,end), offset + (vertical ? height : width) - 1)
 const axial = dx === 0 || dy === 0
 const slope = start === end ? 0 : Math.fround((minorEnd-minor)/(end-start))
 const deposit = (major: number, secondary: number, alpha: number) => {
  const x = (vertical ? secondary : major) - originX
  const y = (vertical ? major : secondary) - originY
  if (alpha > 0 && x >= 0 && x < width && y >= 0 && y < height) emit(x,y,alpha)
 }
 for (let pos = low; pos <= high; pos++) {
  if (aa && axial && pos === start) continue
  const value = pos === end ? minorEnd : minor + (pos-start)*slope
  if (!aa || axial) {
   deposit(pos,Math.floor(value+.5),1)
  } else {
   const base = Math.floor(value), fraction = value-base
   // KisPainter uses the lower Y coordinate as the first steep endpoint gain.
   const gain = vertical && pos === Math.min(start,end) ? pos : pos === start || pos === end ? .5 : 1
   deposit(pos,base,(Math.trunc((1-fraction)*gain*255) & 255)/255)
   deposit(pos,base+1,(Math.trunc(fraction*gain*255) & 255)/255)
  }
 }
}
// Within one float32 exponent interval, the grid spacing stays constant.
// Once two consecutive additions give the same increment, even half-ULP
// ties repeat that increment. Jump to just before the next grid boundary.
function advanceDynaEdge(value:number,slope:number,steps:number):number{
 while(steps>0){
  const next=Math.fround(value+slope)
  if(next===value)return value
  const delta=next-value
  if(steps>2&&value!==0&&Math.fround(next+slope)-next===delta){
   const lower=2**Math.max(-126,Math.floor(Math.log2(Math.abs(value))))
   const boundary=Math.sign(value)*(Math.sign(delta)===Math.sign(value)?lower*2:lower)
   const jump=Math.min(steps,Math.ceil((boundary-value)/delta)-1)
   if(jump>1){value+=jump*delta;steps-=jump;continue}
  }
  value=next
  steps--
 }
 return value
}
// Krita 3.1 drawThickLine(start,end,1,1) uses integer endpoints and a
// single float edge accumulator. The two endpoint fringes use input order.
function dynaLinePixels(line: readonly [number,number,number,number],originX:number,originY:number,
 width:number,height:number,emit:(x:number,y:number,weight:number)=>void):void{
 // Qt 5 qRound(-1.5) gives -1, matching Math.round for negative ties.
 const [x0,y0,x1,y1]=line.map(Math.round)
 const vertical=Math.abs(y1-y0)>=Math.abs(x1-x0)
 const put=(major:number,minor:number,weight:number)=>{
  const x=(vertical?minor:major)-originX,y=(vertical?major:minor)-originY
  if(x>=0&&x<width&&y>=0&&y<height)emit(x,y,weight)
 }
 let start=vertical?y0:x0,end=vertical?y1:x1
 let a=vertical?x0:y0,b=vertical?x1:y1
 put(start,a,1)
 put(end,b,1)
 if(start===end)return
 if(a!==b){put(start,a-1,.25);put(end,b+1,.25)}
 if(end<start){[start,end]=[end,start];[a,b]=[b,a]}
 const origin=vertical?originY:originX
 const first=Math.max(start+1,origin),last=Math.min(end-1,origin+(vertical?height:width)-1)
 if(first>last)return
 const slope=Math.fround((b-a)/(end-start))
 let minor=advanceDynaEdge(Math.fround(a),slope,first-start-1)
 for(let pos=first;pos<=last;pos++){
  minor=Math.fround(minor+slope)
  const base=Math.floor(minor),fraction=minor-base
  put(pos,base,1-fraction)
  if(slope!==0&&slope!==1)put(pos,base+1,fraction)
 }
}
const DYNA_VERT=`attribute vec2 a_position;attribute vec4 a_color;uniform vec2 u_resolution;varying vec4 v_color;
void main(){v_color=a_color;vec2 p=a_position/u_resolution*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}`
const DYNA_FRAG=`precision highp float;uniform sampler2D u_previous;uniform vec2 u_resolution;varying vec4 v_color;
void main(){
 float previous=texture2D(u_previous,gl_FragCoord.xy/u_resolution).a;
 // KisPainter passes this interpolated SOURCE opacity to compositeOnePixel
 // with COMPOSITE_OVER. beginDraw performs that second, distinct operation.
 float sourceAlpha=floor(mix(previous,1.,v_color.a)*255.+.5)/255.;
 gl_FragColor=vec4(v_color.rgb*sourceAlpha,sourceAlpha);
}`
/** One temporary request image preserves group opacity at intersecting lines.
 * Both images are the existing coverage/ceiling scratch; no new tile surfaces. */
export class SketchLineBatch{
 private readonly gl:WebGLRenderingContext
 private program?:WebGLProgram
 private dynaProgram?:WebGLProgram
 private composite?:WebGLProgram
 private tangentWashProgram?:WebGLProgram
 private patternComposite?:WebGLProgram
 private buffer?:WebGLBuffer
 private quad?:WebGLBuffer
 private readonly data:Float32Array
 private particleWideActive=false
 constructor(gl:WebGLRenderingContext,staging=new Float32Array(2048*6*10)){if(staging.length!==2048*6*10)throw RangeError('Exact line staging required');this.gl=gl;this.data=staging}
 assertPrepared():void{if(!this.program||!this.composite||!this.buffer||!this.quad)throw Error('Line programs are not prepared')}
 paintRequest(stamps:readonly BehaviorPlaced[],request:AccumulationBuffer,originX:number,originY:number,aa=true,additive=true,limit:4097|8192=4097):void{
  this.assertPrepared();if(!stamps.length)return
  if(stamps.length>limit||stamps.some(s=>s.group!==stamps[0].group))throw Error('Bristle requires one bounded line request')
  this.paint(stamps,request,request,originX,originY,aa,additive,true)
 }
 reset():void{this.dynaProgram=undefined;this.program=undefined;this.composite=undefined;this.patternComposite=undefined;this.tangentWashProgram=undefined;this.buffer=undefined;this.quad=undefined}
 destroy():void{const gl=this.gl;if(this.dynaProgram)gl.deleteProgram(this.dynaProgram);if(this.program)gl.deleteProgram(this.program);if(this.composite)gl.deleteProgram(this.composite);if(this.patternComposite)gl.deleteProgram(this.patternComposite);if(this.tangentWashProgram)gl.deleteProgram(this.tangentWashProgram);if(this.buffer)gl.deleteBuffer(this.buffer);if(this.quad)gl.deleteBuffer(this.quad);this.reset()}
 assertPatternPrepared():void{this.assertPrepared();if(!this.patternComposite)throw Error('Pattern program is not prepared')}
 prepareTangentWashLines():void{
  this.prepare()
  this.tangentWashProgram??=createProgram(this.gl,COPY_VERT,TANGENT_WASH_LINE_FRAG)
 }
 paintTangentWashLines(stamps:readonly BehaviorPlaced[],coverage:AccumulationBuffer,temporary:AccumulationBuffer,
  previous:AccumulationBuffer,originX:number,originY:number,hard:boolean):void{
  const gl=this.gl, program=this.tangentWashProgram
  if(!program)throw Error('Tangent Wash line program is not prepared')
  for(let first=0;first<stamps.length;){
   const state=stamps[first]
   let end=first+1
   while(end<stamps.length && stamps[end].group===state.group)end++
   // KisPainter draws opaque DDA pixels into a temporary device before the
   // parent painter applies its retained opacity and flow to the whole request.
   this.paint(stamps.slice(first,end).map(s=>({...s,flow:1})),temporary,temporary,originX,originY,false,false,true)
   gl.activeTexture(gl.TEXTURE7)
   coverage.copyRegionInto(previous,0,0,0,0,coverage.width,coverage.height)
   coverage.beginReplaceDraw()
   gl.useProgram(program)
   gl.activeTexture(gl.TEXTURE0)
   gl.bindTexture(gl.TEXTURE_2D,temporary.texture)
   gl.uniform1i(gl.getUniformLocation(program,'u_source'),0)
   gl.activeTexture(gl.TEXTURE1)
   gl.bindTexture(gl.TEXTURE_2D,previous.texture)
   gl.uniform1i(gl.getUniformLocation(program,'u_previous'),1)
   gl.uniform4f(gl.getUniformLocation(program,'u_parameters'),state.ceiling,state.flow,state.washAverage??state.ceiling,hard?1:0)
   gl.bindBuffer(gl.ARRAY_BUFFER,this.quad!)
   const position=gl.getAttribLocation(program,'a_position')
   gl.enableVertexAttribArray(position)
   gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0)
   gl.drawArrays(gl.TRIANGLES,0,6)
   gl.disableVertexAttribArray(position)
   coverage.endDraw()
   first=end
  }
 }
 preparePattern():void{this.prepare();this.patternComposite??=createProgram(this.gl,COPY_VERT,PATTERN_FRAG)}
 prepare():void{
  const gl=this.gl
  this.program??=createProgram(gl,VERT,FRAG);this.composite??=createProgram(gl,COPY_VERT,COPY_FRAG);this.buffer??=gl.createBuffer()!
  if(!this.quad){this.quad=gl.createBuffer()!;gl.bindBuffer(gl.ARRAY_BUFFER,this.quad);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW)}
 }
 /** Replace gesture coverage with its latest closed shape. Dirty bounds
  * include the previous shape, so shrinking/moving contours restore original. */
 paintPolygon(stamps:readonly BehaviorPlaced[],coverage:AccumulationBuffer,temporary:AccumulationBuffer,originX:number,originY:number,polygons:PolygonFillBatch,pattern?:{pattern:BrushPattern;view?:PreparedBrushImageView},replace=true):void{
  const last=stamps.at(-1);if(!last?.polygon)return
  if(pattern)this.assertPatternPrepared();else this.prepare()
  if(pattern?.pattern.kind==='rgba'){if(!pattern.view)throw Error('Missing prepared pattern view');pattern.view.assertCurrent()}
  polygons.paintMask(temporary,last.polygon,originX,originY);if(replace)coverage.clear()
  if(pattern?.pattern.kind==='none')return
  const gl=this.gl,program=pattern?this.patternComposite!:this.composite!
  coverage.beginDraw();gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,temporary.texture)
  gl.uniform1i(gl.getUniformLocation(program,'u_source'),0);gl.uniform1f(gl.getUniformLocation(program,'u_opacity'),last.ceiling)
  if(pattern?.pattern.kind==='rgba'){
    const p=pattern.pattern,r=p.sourceRect
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,pattern.view!.texture);gl.uniform1i(gl.getUniformLocation(program,'u_pattern'),1)
    // KoPattern repeats from document zero. Reduce the tile origin in
    // double precision to keep texel offsets at distant document coordinates.
    const wrap=(value:number,period:number)=>(value%period+period)%period
    gl.uniform2f(gl.getUniformLocation(program,'u_phase'),wrap(originX,r.width),wrap(originY,r.height))
    gl.uniform2f(gl.getUniformLocation(program,'u_size'),coverage.width,coverage.height)
    gl.uniform4f(gl.getUniformLocation(program,'u_rect'),r.x,r.y,r.width,r.height);gl.uniform1f(gl.getUniformLocation(program,'u_side'),p.side)
  }else gl.uniform4f(gl.getUniformLocation(program,'u_flatColor'),...last.color,1)
  gl.bindBuffer(gl.ARRAY_BUFFER,this.quad!);const position=gl.getAttribLocation(program,'a_position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,6);gl.disableVertexAttribArray(position);coverage.endDraw()
 }
 /** Every polygon of the request reaches the canvas, in request order.
  * Each polygon is rasterised and composited on its own, so overlapping
  * shapes keep their own coverage instead of collapsing into one union.
  * `replace` clears the gesture coverage before the FIRST polygon only. */
 paintPolygonSeries(stamps:readonly BehaviorPlaced[],coverage:AccumulationBuffer,temporary:AccumulationBuffer,originX:number,originY:number,polygons:PolygonFillBatch,pattern?:{pattern:BrushPattern;view?:PreparedBrushImageView},replace=true):void{
  let first=true
  for(const stamp of stamps){
   if(!stamp.polygon)continue
   this.paintPolygon([stamp],coverage,temporary,originX,originY,polygons,pattern,replace&&first)
   first=false
  }
 }
 /** Native Particle adds bilinear point weights inside one request image,
  * then composites that image OVER once. Reuses both existing batch programs. */
 paintParticlePoints(stamps:readonly BehaviorPlaced[],coverage:AccumulationBuffer,temporary:AccumulationBuffer,originX:number,originY:number,shapes:SprayShapeBatch):void{
  this.prepare();const gl=this.gl,program=this.composite!
  for(let first=0;first<stamps.length;){
   let end=first+1;while(end<stamps.length&&stamps[end].group===stamps[first].group)end++
   temporary.clear();temporary.beginDraw();gl.blendFunc(gl.ONE,gl.ONE)
   try{shapes.paint(stamps.slice(first,end).map(s=>({...s,ceiling:1})),'bilinear',originX,originY,temporary.width,temporary.height)}finally{temporary.endDraw()}
   coverage.beginDraw();gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,temporary.texture)
   gl.uniform1i(gl.getUniformLocation(program,'u_source'),0);gl.uniform1f(gl.getUniformLocation(program,'u_opacity'),stamps[first].ceiling)
   gl.uniform4f(gl.getUniformLocation(program,'u_flatColor'),...stamps[first].color,1)
   gl.bindBuffer(gl.ARRAY_BUFFER,this.quad!);const position=gl.getAttribLocation(program,'a_position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,6);gl.disableVertexAttribArray(position);coverage.endDraw()
   first=end
  }
 }
 /** Private-stage prototype: create the solver stream internally before GL.
  * The returned state is not published; caller must commit it transactionally. */
 paintParticlePlannedGroup(p:BrushParticle,dab:Dab,state:ParticleState,color:[number,number,number],settings:{flow:number;ceiling:number;pressure:number;distance:number;sizeMultiplier:number},coverage:AccumulationBuffer,temporary:AccumulationBuffer,originX:number,originY:number,shapes:SprayShapeBatch):ParticleState{
  if(this.particleWideActive)throw Error('Particle wide rendering reentry')
  this.particleWideActive=true
  try{
   const plan=planParticleChunks(p,dab,state,color)
   const {flow,ceiling,pressure,distance,sizeMultiplier}=settings
   if(![flow,ceiling,pressure].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||!Number.isFinite(distance)||distance<0||distance>Number.MAX_SAFE_INTEGER||!Number.isFinite(sizeMultiplier)||sizeMultiplier<.5||sizeMultiplier>100)throw RangeError('Invalid wide Particle placement settings')
   this.paintParticleGroupChunks(particleWidePlacementChunks(plan,flow,ceiling,pressure,distance,sizeMultiplier),coverage,temporary,originX,originY,shapes)
   return plan.finalState
  }finally{this.particleWideActive=false}
 }
 /** Private WIP: accumulate one logical Particle group across bounded chunks,
  * then composite once. Only use against a disposable private stage. */
 paintParticleGroupChunks(chunks:Iterable<readonly BehaviorPlaced[]>,coverage:AccumulationBuffer,temporary:AccumulationBuffer,originX:number,originY:number,shapes:SprayShapeBatch):void{
  this.prepare();const gl=this.gl,program=this.composite!
  let first:{group:number|undefined;ceiling:number;color:[number,number,number]}|undefined,total=0,chunkCount=0
  temporary.clear();temporary.beginDraw();gl.blendFunc(gl.ONE,gl.ONE)
  try{
   for(const chunk of chunks){
    if(++chunkCount>150000)throw RangeError('Particle stream exceeds chunk limit')
    if(!chunk.length||chunk.length>2048)throw RangeError('Invalid particle chunk size')
    total+=chunk.length;if(total>150000)throw RangeError('Particle group exceeds 150000')
    for(const stamp of chunk){
     if(!first)first={group:stamp.group,ceiling:stamp.ceiling,color:[...stamp.color]}
     if(stamp.group!==first.group||stamp.ceiling!==first.ceiling||stamp.color.some((value,i)=>value!==first!.color[i]))throw Error('Particle group changed during stream')
    }
    if(chunk.length)shapes.paint(chunk.map(s=>({...s,ceiling:1})),'bilinear',originX,originY,temporary.width,temporary.height)
   }
  }finally{temporary.endDraw()}
  if(!first)return
  coverage.beginDraw()
  try{
   gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,temporary.texture)
   gl.uniform1i(gl.getUniformLocation(program,'u_source'),0);gl.uniform1f(gl.getUniformLocation(program,'u_opacity'),first.ceiling)
   gl.uniform4f(gl.getUniformLocation(program,'u_flatColor'),...first.color,1)
   gl.bindBuffer(gl.ARRAY_BUFFER,this.quad!);const position=gl.getAttribLocation(program,'a_position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,6);gl.disableVertexAttribArray(position)
  }finally{coverage.endDraw()}
 }
 /** Build each path with opaque geometry before applying its path opacity,
  * then apply request opacity once across connection/curve intersections.
  * The third image is the existing pooled brushCeilingCopy scratch. */
 paintCurves(stamps:readonly BehaviorPlaced[],coverage:AccumulationBuffer,request:AccumulationBuffer,path:AccumulationBuffer,originX:number,originY:number,squareCaps=false):void{
  this.prepare()
  for(let first=0;first<stamps.length;){
   let end=first+1;while(end<stamps.length&&stamps[end].requestGroup===stamps[first].requestGroup)end++
   request.clear()
   this.paint(stamps.slice(first,end).map(s=>({...s,ceiling:s.pathOpacity??1,flow:1})),request,path,originX,originY,true,false,false,squareCaps)
   this.compositeRequest(request,coverage,stamps[first].ceiling)
   first=end
  }
 }
 private compositeRequest(request:AccumulationBuffer,coverage:AccumulationBuffer,opacity:number):void{
   const gl=this.gl,program=this.composite!
   coverage.beginDraw();gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,request.texture)
   gl.uniform1i(gl.getUniformLocation(program,'u_source'),0);gl.uniform1f(gl.getUniformLocation(program,'u_opacity'),opacity)
   gl.uniform4f(gl.getUniformLocation(program,'u_flatColor'),0,0,0,0)
   gl.bindBuffer(gl.ARRAY_BUFFER,this.quad!);const position=gl.getAttribLocation(program,'a_position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,6);gl.disableVertexAttribArray(position);coverage.endDraw()
 }
 paintDynaRequests(stamps:readonly BehaviorPlaced[],coverage:AccumulationBuffer,request:AccumulationBuffer,temporary:AccumulationBuffer,
  originX:number,originY:number,polygons:PolygonFillBatch,wash:boolean):void{
  this.prepare()
  for(let first=0;first<stamps.length;){
   let end=first+1
   while(end<stamps.length&&stamps[end].requestGroup===stamps[first].requestGroup)end++
   request.clear()
   for(let i=first;i<end;i++){
    const stamp=stamps[i]
    if(stamp.sketchLine)this.paintDynaLines([stamp],request,temporary,originX,originY)
    else if(stamp.polygon)this.paintPolygon([{...stamp,ceiling:1}],request,temporary,originX,originY,polygons,undefined,false)
   }
   // Dyna uses one foreground, full flow and opaque indirect painter.
   // AlphaDarken then reduces to dst + (1 - dst) * requestAlpha.
   this.compositeRequest(request,coverage,wash?1:stamps[first].ceiling)
   first=end
  }
 }
 /** Draw into the current Dyna request before its parent painter applies opacity. */
 paintDynaLines(stamps:readonly BehaviorPlaced[],coverage:AccumulationBuffer,temporary:AccumulationBuffer,originX:number,originY:number):void{
  this.prepare()
  const gl=this.gl,program=this.dynaProgram??=createProgram(gl,DYNA_VERT,DYNA_FRAG)
  for(const stamp of stamps){
   if(!stamp.sketchLine)continue
   coverage.copyTo(temporary)
   coverage.beginDraw()
   gl.useProgram(program)
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,temporary.texture)
   gl.uniform1i(gl.getUniformLocation(program,'u_previous'),0)
   gl.uniform2f(gl.getUniformLocation(program,'u_resolution'),coverage.width,coverage.height)
   gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer!)
   const position=gl.getAttribLocation(program,'a_position'),color=gl.getAttribLocation(program,'a_color')
   gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,24,0)
   gl.enableVertexAttribArray(color);gl.vertexAttribPointer(color,4,gl.FLOAT,false,24,8)
   let vertices=0
   const flush=()=>{
    if(!vertices)return
    gl.bufferData(gl.ARRAY_BUFFER,this.data.subarray(0,vertices*6),gl.STREAM_DRAW)
    gl.drawArrays(gl.TRIANGLES,0,vertices);vertices=0
   }
   try{
    dynaLinePixels(stamp.sketchLine,originX,originY,coverage.width,coverage.height,(x,y,weight)=>{
     if(vertices===2048*6)flush()
     for(const [a,b] of CORNERS){
      const offset=vertices++*6
      this.data[offset]=x+(a+1)*.5;this.data[offset+1]=y+(b+1)*.5
      this.data[offset+2]=stamp.color[0];this.data[offset+3]=stamp.color[1];this.data[offset+4]=stamp.color[2]
      this.data[offset+5]=weight
     }
    })
    flush()
   }finally{gl.disableVertexAttribArray(position);gl.disableVertexAttribArray(color);coverage.endDraw()}
  }
 }
 paint(stamps:readonly BehaviorPlaced[],coverage:AccumulationBuffer,temporary:AccumulationBuffer,originX:number,originY:number,aa:boolean,additive=false,requestOnly=false,squareCaps=false):void{
  if(requestOnly)this.assertPrepared();else this.prepare();const gl=this.gl,program=this.program!,composite=this.composite!
  for(let first=0;first<stamps.length;){
   let end=first+1;while(end<stamps.length&&stamps[end].group===stamps[first].group)end++
   temporary.clear();temporary.beginDraw();if(additive)gl.blendFunc(gl.ONE,gl.ONE);gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer!)
   gl.uniform2f(gl.getUniformLocation(program,'u_resolution'),coverage.width,coverage.height);gl.uniform1f(gl.getUniformLocation(program,'u_aa'),aa?1:0)
   gl.uniform1i(gl.getUniformLocation(program,'u_curveCaps'),squareCaps?1:0)
   const attributes=[['a_position',2,0],['a_local',2,2],['a_color',4,4],['a_extent',2,8]] as const
   const locations=attributes.map(([name,size,offset])=>{const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,40,offset*4);return loc})
   let vertices=0
   const flush=()=>{if(vertices){gl.bufferData(gl.ARRAY_BUFFER,this.data.subarray(0,vertices*10),gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLES,0,vertices);vertices=0}}
   try{
    for(let i=first;i<end;i++){
     const s=stamps[i],length=(s.segmentLength??0)*.5,width=s.radius,cx=s.x-originX,cy=s.y-originY,rx=length+width+1,ry=width+1
     if (s.sketchLine && s.size === 1) {
      sketchLinePixels(s.sketchLine,aa,originX,originY,temporary.width,temporary.height,(x,y,alpha)=>{
       if (vertices===2048*6) flush()
       for (const [a,b] of CORNERS) {
        const at=vertices++*10, d=this.data
        d[at]=x+(a+1)*.5; d[at+1]=y+(b+1)*.5
        d[at+2]=0; d[at+3]=0
        d[at+4]=s.color[0]; d[at+5]=s.color[1]; d[at+6]=s.color[2]
        d[at+7]=s.flow*alpha; d[at+8]=0; d[at+9]=1
       }
      })
      continue
     }
     if (s.sketchLine) {
      const [startX,startY,endX,endY]=s.sketchLine
      const x1=Math.floor(startX), y1=Math.floor(startY)
      const dx=Math.floor(endX)-x1, dy=Math.floor(endY)-y1
      if (!dx && !dy) continue
      const span=Math.hypot(dx,dy), c=dx/span, sn=dy/span
      const subPixel=Math.abs(dx)>Math.abs(dy)?startX-x1:startY-y1
      const halfWidth=s.size*.5+subPixel, halfLength=span*.5
      // Fragment centers sample the integer coordinates used by KisPainter.
      const centerX=x1+dx*.5-originX+.5, centerY=y1+dy*.5-originY+.5
      if (vertices===2048*6) flush()
      for (const [a,b] of CORNERS) {
       const at=vertices++*10, d=this.data
       const lx=a*(halfLength+halfWidth+1), ly=b*(halfWidth+1)
       d[at]=centerX+lx*c-ly*sn; d[at+1]=centerY+lx*sn+ly*c
       d[at+2]=lx; d[at+3]=ly
       d[at+4]=s.color[0]; d[at+5]=s.color[1]; d[at+6]=s.color[2]
       d[at+7]=s.flow; d[at+8]=-halfLength-1; d[at+9]=halfWidth
      }
      continue
     }
     if(cx+rx+ry<0||cy+rx+ry<0||cx-rx-ry>coverage.width||cy-rx-ry>coverage.height)continue
     if(vertices===2048*6)flush()
     const c=Math.cos(s.angle),sn=Math.sin(s.angle),d=this.data
     // Curve mode uses the extent signs to flag the two square endpoints.
     for(const [a,b]of CORNERS){const at=vertices++*10;d[at]=cx+a*rx*c-b*ry*sn;d[at+1]=cy+a*rx*sn+b*ry*c;d[at+2]=a*rx;d[at+3]=b*ry;d[at+4]=s.color[0];d[at+5]=s.color[1];d[at+6]=s.color[2];d[at+7]=s.flow;d[at+8]=s.curveStart?-length:length;d[at+9]=s.curveEnd?-width:width}
    }
    flush()
   }finally{for(const loc of locations)gl.disableVertexAttribArray(loc);temporary.endDraw()}
   if(requestOnly){first=end;continue}
   coverage.beginDraw();gl.useProgram(composite);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,temporary.texture)
   gl.uniform1i(gl.getUniformLocation(composite,'u_source'),0);gl.uniform1f(gl.getUniformLocation(composite,'u_opacity'),stamps[first].ceiling)
   gl.uniform4f(gl.getUniformLocation(composite,'u_flatColor'),0,0,0,0)
   gl.bindBuffer(gl.ARRAY_BUFFER,this.quad!);const position=gl.getAttribLocation(composite,'a_position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,6);gl.disableVertexAttribArray(position);coverage.endDraw()
   first=end
  }
 }
}
