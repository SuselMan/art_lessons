import{FILTER_GAUSSIAN_BLUR_GLSL}from'./filterGaussianKernel'
import{FILTER_POINTWISE_GLSL}from'./filterPointwise'
import{isPosterizeBrushFilter,type BrushFilter}from'@grafetto/shared'
import{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import type{ILayerBuffer,PaintTarget}from'../buffers/ILayerBuffer'
import type{BrushScratch}from'./BrushPainter'
import type{WorldRect}from'../buffers/tileMath'
import{CanvasProjectionSampler}from'../raster/CanvasProjectionSampler'
import{createProgram,createFullscreenQuad}from'../raster/utils'
import{filterKernel,filterReach}from'../presets/brushFilter'
const VERT=`attribute vec2 a_position;uniform vec2 u_resolution;uniform vec4 u_rect;void main(){vec2 p=(u_rect.xy+(a_position*.5+.5)*u_rect.zw)/u_resolution*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}`
const BLUR=FILTER_GAUSSIAN_BLUR_GLSL
// Two adjacent coefficients share one linear texture sample on either side.
const WIDE_BLUR=`precision highp float;
uniform sampler2D u_source;
uniform vec2 u_resolution,u_step,u_kernel;
void main(){
 vec2 uv=gl_FragCoord.xy/u_resolution;
 vec4 color=texture2D(u_source,uv);
 float total=1.,weight=1.,ratio=u_kernel.y;
 float ratioStep=ratio*ratio;
 for(int i=1;i<=93;i+=2){
  float x=float(i);
  if(x>u_kernel.x)break;
  float a=weight*ratio;
  ratio*=ratioStep;
  weight=a*ratio;
  ratio*=ratioStep;
  float b=x+1.<=u_kernel.x?weight:0.;
  float pair=a+b;
  vec2 offset=(x+b/pair)*u_step;
  color+=pair*(texture2D(u_source,uv+offset)+texture2D(u_source,uv-offset));
  total+=2.*pair;
 }
 gl_FragColor=color/total;
}`
const COMPOSITE=`precision highp float;uniform sampler2D u_original;uniform sampler2D u_mask;uniform sampler2D u_filtered;uniform vec2 u_resolution;uniform vec3 u_patch;uniform vec4 u_filter;
${FILTER_POINTWISE_GLSL}
vec3 straight(vec4 c){return c.a>0.?c.rgb/c.a:vec3(0.);}
void main(){vec2 uv=gl_FragCoord.xy/u_resolution,pixel=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);vec4 original=texture2D(u_original,uv);float mask=texture2D(u_mask,uv).a;vec4 filtered;if(u_filter.w>1.5){filtered=filterPointwise(original,u_filter);}else{vec4 blur=texture2D(u_filtered,vec2((pixel.x-u_patch.x)/u_patch.z,1.-(pixel.y-u_patch.y)/u_patch.z));filtered=blur;
if(u_filter.w>.5){vec3 a=straight(original),b=straight(blur),delta=a-b;float difference=max(max(abs(delta.r),abs(delta.g)),abs(delta.b));if(u_filter.z>.5){float l=dot(delta,vec3(.2126,.7152,.0722));delta=vec3(l);}filtered=vec4(clamp(a+(difference*255.>=u_filter.y?u_filter.x:0.)*delta,0.,1.)*original.a,original.a);}}gl_FragColor=mix(original,filtered,mask);}`
/** Reuses the stroke's original tile images. No second stroke snapshot,
 * GPU readback or whole-layer filter; only dirty bounds plus kernel reach. */
export class FilterBrushPass{
 private blur?:WebGLProgram
 private wideBlur?:WebGLProgram
 private composite?:WebGLProgram
 private source?:AccumulationBuffer
 private horizontal?:AccumulationBuffer
 private vertical?:AccumulationBuffer
 private readonly sampler:CanvasProjectionSampler
 private readonly gl:WebGLRenderingContext
 private geometry?:WebGLBuffer
 private readonly quad=()=>this.geometry!
 constructor(gl:WebGLRenderingContext){this.gl=gl;this.sampler=new CanvasProjectionSampler(gl,this.quad)}
 prepare():void{this.geometry??=createFullscreenQuad(this.gl);this.blur??=createProgram(this.gl,VERT,BLUR);this.composite??=createProgram(this.gl,VERT,COMPOSITE);this.sampler.prepare()}
 forget():void{this.geometry=undefined;this.blur=undefined;this.wideBlur=undefined;this.composite=undefined;this.source=undefined;this.horizontal=undefined;this.vertical=undefined;this.sampler.forget()}
 destroy():void{if(this.geometry)this.gl.deleteBuffer(this.geometry);if(this.blur)this.gl.deleteProgram(this.blur);if(this.wideBlur)this.gl.deleteProgram(this.wideBlur);if(this.composite)this.gl.deleteProgram(this.composite);this.source?.destroy();this.horizontal?.destroy();this.vertical?.destroy();this.sampler.destroy();this.forget()}
 private buffers(size:number):void{
  if(this.source?.width===size)return
  this.source?.destroy();this.horizontal?.destroy();this.vertical?.destroy()
  this.source=new AccumulationBuffer(this.gl,size,size);this.horizontal=new AccumulationBuffer(this.gl,size,size);this.vertical=new AccumulationBuffer(this.gl,size,size)
 }
 private draw(program:WebGLProgram,target:AccumulationBuffer,rect:WorldRect):void{
  const gl=this.gl;gl.useProgram(program);gl.uniform2f(gl.getUniformLocation(program,'u_resolution'),target.width,target.height);gl.uniform4f(gl.getUniformLocation(program,'u_rect'),rect.minX,rect.minY,rect.maxX-rect.minX,rect.maxY-rect.minY);gl.bindBuffer(gl.ARRAY_BUFFER,this.quad());const position=gl.getAttribLocation(program,'a_position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);try{gl.drawArrays(gl.TRIANGLES,0,6)}finally{gl.disableVertexAttribArray(position)}
 }
 paint(filter:BrushFilter,tile:PaintTarget,bounds:WorldRect,mask:AccumulationBuffer,scratch:BrushScratch,target:Pick<ILayerBuffer,'resolveForPaint'>&Partial<Pick<ILayerBuffer,'resolveVisible'>>):void{
  if((filter.kind==='gaussian'||filter.kind==='unsharp')&&(![filter.radiusX,filter.radiusY].every(r=>Number.isFinite(r)&&r>=0&&r<=(filter.kind==='gaussian'?100:99.99))||(filter.kind==='unsharp'&&(filter.radiusX>16||filter.radiusY>16)&&filter.radiusX!==filter.radiusY)))throw Error('Invalid ordinary Filter radius')
  if(filter.kind==='posterize'&&!isPosterizeBrushFilter(filter))throw Error('Invalid Posterize117 filter')
  if(filter.kind==='normalize'||filter.kind==='threshold'||filter.kind==='resetTransparent'||filter.kind==='maximize'||filter.kind==='minimize'||filter.kind==='colorBalance'||filter.kind==='hsvSaturation'||filter.kind==='noise'||(filter.kind==='softBlur'||filter.kind==='hardBlur'))throw Error('Filter requires native Filter192')
  if(filter.kind==='invert'||filter.kind==='desaturate'||filter.kind==='posterize'){
   this.prepare();const gl=this.gl,left=Math.max(0,Math.floor(bounds.minX-tile.originX)),top=Math.max(0,Math.floor(bounds.minY-tile.originY)),right=Math.min(tile.buffer.width,Math.ceil(bounds.maxX-tile.originX)),bottom=Math.min(tile.buffer.height,Math.ceil(bounds.maxY-tile.originY))
   if(right<=left||bottom<=top)return
   const original=scratch.getOrCreate(tile.buffer).original,program=this.composite!
   tile.buffer.beginReplaceDraw();try{
    gl.useProgram(program)
    // All active sampler uniforms bind valid owned textures; no target feedback.
    for(const[unit,texture,name]of[[0,original.texture,'u_original'],[1,mask.texture,'u_mask'],[2,original.texture,'u_filtered']]as const){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(gl.getUniformLocation(program,name),unit)}
    gl.uniform3f(gl.getUniformLocation(program,'u_patch'),0,0,1);gl.uniform4f(gl.getUniformLocation(program,'u_filter'),filter.kind==='posterize'?filter.steps:filter.kind==='desaturate'?filter.type:0,0,0,filter.kind==='posterize'?4:filter.kind==='desaturate'?3:2)
    this.draw(program,tile.buffer,{minX:left,minY:top,maxX:right,maxY:bottom})
   }finally{tile.buffer.endDraw()}
   return
  }
  if(filter.kind!=='gaussian'&&filter.kind!=='unsharp')throw Error('Filter requires native Filter192')
  this.prepare();const gl=this.gl,halo=Math.max(filterReach(filter.radiusX),filterReach(filter.radiusY)),left=Math.max(0,Math.floor(bounds.minX-tile.originX)),top=Math.max(0,Math.floor(bounds.minY-tile.originY)),right=Math.min(tile.buffer.width,Math.ceil(bounds.maxX-tile.originX)),bottom=Math.min(tile.buffer.height,Math.ceil(bounds.maxY-tile.originY))
  if(right<=left||bottom<=top)return
  const required=Math.max(right-left,bottom-top)+halo*2,size=2**Math.ceil(Math.log2(Math.max(8,required)))
  if(size>2048)throw Error('Filter brush patch exceeds bounded tile size')
  this.buffers(size)
  const source=this.source!,horizontal=this.horizontal!,vertical=this.vertical!,x=tile.originX+left-halo,y=tile.originY+top-halo,rect={minX:x,minY:y,maxX:x+size,maxY:y+size},original=scratch.getOrCreate(tile.buffer).original
  this.sampler.gather(source,rect,[{opacity:1,buffer:{resolveVisible:r=>(target.resolveVisible?.(r)??target.resolveForPaint(r)).map(t=>({...t,buffer:scratch.getOrCreate(t.buffer).original}))}}])
  for(const [input,output,axis,radius]of [[source,horizontal,0,filter.radiusX],[horizontal,vertical,1,filter.radiusY]]as const){
   const program=radius>19?(this.wideBlur??=createProgram(gl,VERT,WIDE_BLUR)):this.blur!
   const reachY=filterReach(filter.radiusY)
   const roi={minX:halo,maxX:halo+right-left,minY:halo-(axis===0?reachY:0),maxY:halo+bottom-top+(axis===0?reachY:0)}
   output.beginReplaceDraw()
   try{
    gl.useProgram(program);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,input.texture)
    gl.uniform1i(gl.getUniformLocation(program,'u_source'),0)
    gl.uniform2f(gl.getUniformLocation(program,'u_step'),axis===0?1/size:0,axis===1?1/size:0)
    if(radius>19){
     const sigma=.3*radius+.3
     gl.uniform2f(gl.getUniformLocation(program,'u_kernel'),filterReach(radius),Math.exp(-.5/(sigma*sigma)))
    }else gl.uniform1fv(gl.getUniformLocation(program,'u_weights[0]'),filterKernel(radius))
    this.draw(program,output,roi)
   }finally{output.endDraw()}
  }
  tile.buffer.beginReplaceDraw();try{
   const program=this.composite!;gl.useProgram(program)
   for(const [unit,texture,name]of [[0,original.texture,'u_original'],[1,mask.texture,'u_mask'],[2,vertical.texture,'u_filtered']]as const){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(gl.getUniformLocation(program,name),unit)}
   gl.uniform3f(gl.getUniformLocation(program,'u_patch'),x-tile.originX,y-tile.originY,size);gl.uniform4f(gl.getUniformLocation(program,'u_filter'),filter.amount,filter.threshold,filter.lightnessOnly?1:0,filter.kind==='unsharp'?1:0)
   this.draw(program,tile.buffer,{minX:left,minY:top,maxX:right,maxY:bottom})
  }finally{tile.buffer.endDraw()}
 }
}
