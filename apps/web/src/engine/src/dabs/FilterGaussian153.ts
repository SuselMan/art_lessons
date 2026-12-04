import { FIXED_FILTER_KERNELS } from '@grafetto/shared'
import {PHONG_GLSL} from './kritaPhongFilter'
import type {EdgeFilter} from './kritaEdgeFilters'
import {isEdgeFilter,edgeHalfSize,EDGE_GLSL,SHARPEN_GLSL,HIGH_PASS_GLSL} from './kritaEdgeFilters'
import {isPaintedBlur,PAINTED_BLUR_GLSL,rasterPaintedBlur} from './kritaPaintedBlur'
import {smallTilesPixels} from './kritaSmallTiles'
import {embossSampleOrigin,isKritaSpatialFilter,filterKritaPatch} from './kritaSpatialFilter'
import { FILTER_COMPOSITE192_GLSL,bindFilterComposite192,filterSourceOver192 } from './filterComposite192'
import type{BrushDescriptor,PixelModuloMode}from'@grafetto/shared'
import{hasFilterUnsharp159Scope,hasFilterGaussian153Scope}from'../presets/stationary195Scopes'
import{usesNativeFilterMask}from'../presets/nativeBrushFeatures'
import type{PaintTarget}from'../buffers/ILayerBuffer'
import type{WorldRect}from'../buffers/tileMath'
import type{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import type{FilterSmudge147State,FilterSmudge147Request}from'./FilterSmudge147'
import{CanvasProjectionSampler}from'../raster/CanvasProjectionSampler'
import{createProgram,createFullscreenQuad}from'../raster/utils'
import{filterKernel}from'../presets/brushFilter'
import{FILTER_GAUSSIAN_BLUR_GLSL,NATIVE_BLUR,WIDE_BLUR}from'./filterGaussianKernel'
import{FilterUnsharp159Stage}from'./FilterUnsharp159Stage'
const VERT=`attribute vec2 a_position;uniform vec2 u_resolution;uniform vec4 u_rect;void main(){vec2 p=(u_rect.xy+(a_position*.5+.5)*u_rect.zw)/u_resolution*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}`
const OVER=`precision highp float;uniform sampler2D u_source;uniform sampler2D u_old;uniform vec2 u_resolution;uniform vec4 u_needed;uniform float u_sourceOver;void main(){vec2 uv=gl_FragCoord.xy/u_resolution,p=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);vec4 s=texture2D(u_source,uv),t=texture2D(u_old,uv);bool inside=p.x>=u_needed.x&&p.y>=u_needed.y&&p.x<u_needed.z&&p.y<u_needed.w;gl_FragColor=inside?s+t*(1.-s.a)*u_sourceOver:t;}`
// Krita's radius-10 circle mask with hFade=vFade=1 and antialiased edge.
const HARD_BLUR=`precision highp float;uniform sampler2D u_source;uniform vec2 u_resolution;void main(){vec2 uv=gl_FragCoord.xy/u_resolution;vec4 sum=vec4(0.);float total=0.;for(int y=-10;y<=10;y++){for(int x=-10;x<=10;x++){vec2 p=vec2(float(x),float(y));vec2 outer=p*2./21.,fade=(abs(p)+1.)*2./21.;float n=dot(outer,outer),nf=dot(fade,fade);float weight=0.;if(n<=1.)weight=nf<1.?255.:255.-floor(clamp(255.*n*(nf-1.)/max(nf-n,.000001),0.,255.));if(weight>0.){sum+=texture2D(u_source,uv+p/u_resolution)*weight;total+=weight;}}}gl_FragColor=sum/max(total,1.);}`
const COPY=`precision highp float;uniform sampler2D u_current;uniform sampler2D u_filtered;uniform sampler2D u_mask;uniform vec2 u_resolution;uniform vec2 u_stageResolution;uniform vec4 u_patch;uniform vec2 u_currentOrigin;${FILTER_COMPOSITE192_GLSL}
void main(){vec2 p=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);vec2 c=(p-u_currentOrigin)/u_stageResolution;vec2 f=(p-u_patch.xy)/u_patch.zw;vec4 d=texture2D(u_current,vec2(c.x,1.-c.y)),v=texture2D(u_filtered,vec2(f.x,1.-f.y));float m=texture2D(u_mask,gl_FragCoord.xy/u_resolution).a;gl_FragColor=filterSelection(d,v,clamp(m,0.,1.),p);}`
function intersection(a:WorldRect,b:WorldRect):WorldRect|undefined{const r={minX:Math.max(a.minX,b.minX),minY:Math.max(a.minY,b.minY),maxX:Math.min(a.maxX,b.maxX),maxY:Math.min(a.maxY,b.maxY)};return r.maxX>r.minX&&r.maxY>r.minY?r:undefined}
const extent=(tile:PaintTarget):WorldRect=>({minX:tile.originX,minY:tile.originY,maxX:tile.originX+tile.buffer.width,maxY:tile.originY+tile.buffer.height})
/** No owned pixel buffers: all four stages and persistent T are SAME147 leases. */
export class FilterGaussian153Pass{
 private unsharp?:FilterUnsharp159Stage
 private geometry?:WebGLBuffer
 private over?:WebGLProgram
 private blur?:WebGLProgram
 private wideBlur?:WebGLProgram
 private paintedBlur?:WebGLProgram
 private paintedKernel?:{texture:WebGLTexture;key:string;width:number;height:number}
 private edge?:WebGLProgram
 private phong?:WebGLProgram
 private sharpen?:WebGLProgram
 private highPass?:WebGLProgram
 private nativeBlur?:WebGLProgram
 private hardBlur?:WebGLProgram
 private copy?:WebGLProgram
 private readonly gl:WebGLRenderingContext
 private readonly sampler:CanvasProjectionSampler
 private readonly moduloTables?:ReadonlyMap<PixelModuloMode,WebGLTexture>
 constructor(gl:WebGLRenderingContext,moduloTables?:ReadonlyMap<PixelModuloMode,WebGLTexture>){this.gl=gl;this.moduloTables=moduloTables;this.sampler=new CanvasProjectionSampler(gl,()=>this.geometry!)}
 prepare():void{this.geometry??=createFullscreenQuad(this.gl);this.over??=createProgram(this.gl,VERT,OVER);this.blur??=createProgram(this.gl,VERT,FILTER_GAUSSIAN_BLUR_GLSL);this.copy??=createProgram(this.gl,VERT,COPY);this.sampler.prepare()}
 prepareWideBlur():void{this.wideBlur??=createProgram(this.gl,VERT,WIDE_BLUR)}
 prepareEdgeFilter(filter:EdgeFilter):void{
  if(filter.kind==='edgeDetection'||filter.kind==='heightToNormal')this.edge??=createProgram(this.gl,VERT,EDGE_GLSL)
  else if(filter.kind==='phongBumpmap')this.phong??=createProgram(this.gl,VERT,PHONG_GLSL)
  else if(filter.kind==='sharpen'||filter.kind==='fixedConvolution')this.sharpen??=createProgram(this.gl,VERT,SHARPEN_GLSL)
  else{
   this.highPass??=createProgram(this.gl,VERT,HIGH_PASS_GLSL)
   if(filter.blurAmount>19)this.prepareWideBlur()
  }
 }
 preparePaintedBlur():void{this.paintedBlur??=createProgram(this.gl,VERT,PAINTED_BLUR_GLSL)}
 prepareNativeBlur():void{this.nativeBlur??=createProgram(this.gl,VERT,NATIVE_BLUR)}
 prepareHardBlur():void{this.hardBlur??=createProgram(this.gl,VERT,HARD_BLUR)}
 assertUnsharp159Prepared():void{if(!this.unsharp?.prepared())throw Error('Unsharp159 program not prepared')}
 prepareUnsharp159():void{if(!this.geometry||!this.blur||!this.over||!this.copy)throw Error('Spatial programs must be prepared');(this.unsharp??=new FilterUnsharp159Stage(this.gl,(program,target,rect)=>this.draw(program,target,rect))).prepare()}
 forget():void{this.unsharp?.forget();this.geometry=undefined;this.over=undefined;this.blur=undefined;this.wideBlur=undefined;this.edge=undefined;this.phong=undefined;this.sharpen=undefined;this.highPass=undefined;this.hardBlur=undefined;this.nativeBlur=undefined;this.paintedBlur=undefined;this.paintedKernel=undefined;this.copy=undefined;this.sampler.forget()}
 destroy():void{this.unsharp?.destroy();for(const p of[this.over,this.blur,this.wideBlur,this.edge,this.phong,this.sharpen,this.highPass,this.hardBlur,this.nativeBlur,this.paintedBlur,this.copy])if(p)this.gl.deleteProgram(p);if(this.geometry)this.gl.deleteBuffer(this.geometry);if(this.paintedKernel)this.gl.deleteTexture(this.paintedKernel.texture);this.sampler.destroy();this.forget()}
 private draw(program:WebGLProgram,target:AccumulationBuffer,r:WorldRect):void{const g=this.gl;g.useProgram(program);g.uniform2f(g.getUniformLocation(program,'u_resolution'),target.width,target.height);g.uniform4f(g.getUniformLocation(program,'u_rect'),r.minX,r.minY,r.maxX-r.minX,r.maxY-r.minY);g.bindBuffer(g.ARRAY_BUFFER,this.geometry!);const a=g.getAttribLocation(program,'a_position');g.enableVertexAttribArray(a);g.vertexAttribPointer(a,2,g.FLOAT,false,0,0);try{g.drawArrays(g.TRIANGLES,0,6)}finally{g.disableVertexAttribArray(a)}}
 private bind(program:WebGLProgram,items:readonly(readonly[number,AccumulationBuffer,string])[]):void{for(const[unit,buffer,name]of items){this.gl.activeTexture(this.gl.TEXTURE0+unit);this.gl.bindTexture(this.gl.TEXTURE_2D,buffer.texture);this.gl.uniform1i(this.gl.getUniformLocation(program,name),unit)}}
 private store(source:AccumulationBuffer,origin:{x:number;y:number},tile:PaintTarget,r:WorldRect):void{const hit=intersection(extent(tile),r);if(!hit)return;source.copyRegionInto(tile.buffer,hit.minX-origin.x,source.height-(hit.maxY-origin.y),hit.minX-tile.originX,tile.buffer.height-(hit.maxY-tile.originY),hit.maxX-hit.minX,hit.maxY-hit.minY)}
 paint(brush:BrushDescriptor,state:FilterSmudge147State,request:FilterSmudge147Request,validated192=false,seeds?:readonly number[],painterOpacity=1,dissolveSeed?:number):void{
  const native192=validated192&&usesNativeFilterMask(brush),unsharp=native192?brush.filter?.kind==='unsharp':hasFilterUnsharp159Scope(brush);if(!((native192?isEdgeFilter(brush.filter)||isKritaSpatialFilter(brush.filter)||isPaintedBlur(brush.filter)||brush.filter?.kind==='gaussian'||brush.filter?.kind==='softBlur'||brush.filter?.kind==='hardBlur'||brush.filter?.kind==='nativeBlur':hasFilterGaussian153Scope(brush))||unsharp)||!request.spatial||request.stages.length!==4||!this.over||!this.blur||!this.copy||!this.geometry)throw Error('Gaussian153 plan/program missing')
  if(unsharp&&!this.unsharp?.prepared())throw Error('Unsharp159 program not prepared');const f=brush.filter!;if(!isEdgeFilter(f)&&!isKritaSpatialFilter(f)&&!isPaintedBlur(f)&&!('radiusX'in f))throw Error('Gaussian153 radii missing');request.assertCurrent()
  const plan=request.spatial,[filtered,old,u,horizontal]=request.stages.map(x=>x.buffer),g=this.gl,side=plan.side,origin={x:plan.needed.minX,y:plan.needed.minY},world={minX:origin.x,minY:origin.y,maxX:origin.x+side,maxY:origin.y+side},full={minX:0,minY:0,maxX:side,maxY:side},temporary=request.temporaryTiles()
  const privateTextures=new Set([...request.stages.map(x=>x.buffer.texture),...temporary.map(x=>x.buffer.texture)])
  for(const{tile,mask}of plan.destinations)if(privateTextures.has(tile.buffer.texture)||privateTextures.has(mask.texture)||tile.buffer.texture===mask.texture||mask.width!==tile.buffer.width||mask.height!==tile.buffer.height)throw Error('Gaussian153 sampled destination/mask alias')
  // Both S and ALL old T are gathered before ANY persistent write; physicaltile order cannot affect F.
  this.sampler.gather(filtered,world,[{opacity:1,buffer:{resolveVisible:r=>[...state.source.resolveForRead(r)]}}])
  this.sampler.gather(old,world,[{opacity:1,buffer:{resolveVisible:()=>temporary.map(t=>({...t,contentRect:extent(t)}))}}])
  u.beginReplaceDraw();try{g.useProgram(this.over);this.bind(this.over,[[0,filtered,'u_source'],[1,old,'u_old']]);g.uniform1f(g.getUniformLocation(this.over,'u_sourceOver'),filterSourceOver192(brush));g.uniform4f(g.getUniformLocation(this.over,'u_needed'),(plan.update??plan.needed).minX-origin.x,(plan.update??plan.needed).minY-origin.y,(plan.update??plan.needed).maxX-origin.x,(plan.update??plan.needed).maxY-origin.y);this.draw(this.over,u,full)}finally{u.endDraw()}
  // S stage is dead after OVER, so vertical output reuses it; no fifth plane/bank.
  const chunks=f.kind==='smallTiles'?state.smallTilesChunks.clone():undefined
  const dab={minX:plan.bounds.minX-origin.x,minY:plan.bounds.minY-origin.y,maxX:plan.bounds.maxX-origin.x,maxY:plan.bounds.maxY-origin.y}
  let repeats:WorldRect|undefined
  if(f.kind==='smallTiles' && chunks){
   const imageExtent=chunks.afterUpdate(plan.bounds,state.source.tiles,!!filterSourceOver192(brush))
   const patches=smallTilesPixels(plan.bounds,side,f.numberOfTiles,imageExtent,temporary,u.readPixels())
   filtered.writePixels(patches.dab)
   repeats=patches.repeats
   if(repeats.maxX && repeats.maxY) horizontal.writePixelsRegion(0,side-repeats.maxY,repeats.maxX,repeats.maxY,patches.repeated)
   chunks.afterFilter(plan.bounds,repeats,f.numberOfTiles)
  }else if(isKritaSpatialFilter(f) && f.kind!=='smallTiles'){
   let embossOld:Uint8Array|undefined
   if(f.kind==='variableEmboss'){
    const {x,y}=embossSampleOrigin(plan.bounds)
    this.sampler.gather(horizontal,{minX:x,minY:y,maxX:x+side,maxY:y+side},
     [{opacity:1,buffer:{resolveVisible:()=>temporary.map(t=>({...t,contentRect:extent(t)}))}}])
    embossOld=horizontal.readPixels()
   }
   const pixels=filterKritaPatch(f,u.readPixels(),plan,seeds,embossOld)
   filtered.writePixels(pixels)
  }else if(f.kind==='edgeDetection'||f.kind==='heightToNormal'||f.kind==='sharpen'||f.kind==='fixedConvolution'||f.kind==='phongBumpmap'){
   const program=f.kind==='sharpen'||f.kind==='fixedConvolution'?this.sharpen:f.kind==='phongBumpmap'?this.phong:this.edge
   if(!program)throw Error('Edge filter program not prepared')
   filtered.beginReplaceDraw()
   try{
    g.useProgram(program);this.bind(program,[[0,u,'u_source']])
    if(f.kind==='sharpen'||f.kind==='fixedConvolution'){
     g.uniform1i(g.getUniformLocation(program,'u_kernel'),f.kind==='sharpen'?0:FIXED_FILTER_KERNELS.indexOf(f.kernel)+1)
    }else if(f.kind==='edgeDetection'||f.kind==='heightToNormal'){
     const normal=f.kind==='heightToNormal'
     const halfX=edgeHalfSize(f.radiusX),halfY=edgeHalfSize(f.radiusY)
     g.uniform2i(g.getUniformLocation(program,'u_half'),normal?halfY:halfX,normal?halfX:halfY)
     g.uniform1i(g.getUniformLocation(program,'u_operator'),['sobel','prewitt','simple'].indexOf(f.operator))
     g.uniform1i(g.getUniformLocation(program,'u_output'),normal?6:['pythagorean','radian','xGrowth','xFall','yGrowth','yFall'].indexOf(f.output))
     g.uniform1i(g.getUniformLocation(program,'u_transparency'),Number(!normal&&f.transparency))
     if(normal){
      g.uniform1i(g.getUniformLocation(program,'u_heightChannel'),f.channel)
      g.uniform3i(g.getUniformLocation(program,'u_swizzle'),...f.swizzle)
     }
    }else if(f.kind==='phongBumpmap'){
     g.uniform1i(g.getUniformLocation(program,'u_channel'),f.channel??-1)
     g.uniform1i(g.getUniformLocation(program,'u_normalMap'),Number(f.normalMap))
     g.uniform1i(g.getUniformLocation(program,'u_lightCount'),f.lights.length)
     g.uniform4f(g.getUniformLocation(program,'u_material'),f.ambient,f.diffuse,f.specular,f.shininess)
     if(f.lights.length){
      const directions=f.lights.flatMap(({azimuth,inclination})=>{
       const a=(azimuth-90)*Math.PI/180, i=inclination*Math.PI/180
       return [Math.cos(a)*Math.cos(i),Math.sin(a)*Math.cos(i),Math.sin(i)]
      })
      g.uniform3fv(g.getUniformLocation(program,'u_directions[0]'),directions)
      g.uniform3fv(g.getUniformLocation(program,'u_colors[0]'),f.lights.flatMap(light=>light.color.map(value=>value/255)))
     }
    }
    this.draw(program,filtered,dab)
   }finally{filtered.endDraw()}
  }else if(isPaintedBlur(f)){
   const program=this.paintedBlur
   if(!program)throw Error('Painted Blur program not prepared')
   const key=JSON.stringify(f)
   const roi={minX:plan.bounds.minX-origin.x,minY:plan.bounds.minY-origin.y,maxX:plan.bounds.maxX-origin.x,maxY:plan.bounds.maxY-origin.y}
   filtered.beginReplaceDraw()
   try{
    g.useProgram(program);this.bind(program,[[0,u,'u_source']])
    g.activeTexture(g.TEXTURE1)
    if(this.paintedKernel?.key!==key){
     const {width,height,bytes}=rasterPaintedBlur(f)
     const texture=this.paintedKernel?.texture??g.createTexture()
     if(!texture)throw Error('Unable to allocate blur kernel')
     const alignment=g.getParameter(g.UNPACK_ALIGNMENT) as number
     try{
      g.bindTexture(g.TEXTURE_2D,texture)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE)
      g.pixelStorei(g.UNPACK_ALIGNMENT,1)
      g.texImage2D(g.TEXTURE_2D,0,g.LUMINANCE,width,height,0,g.LUMINANCE,g.UNSIGNED_BYTE,bytes)
      this.paintedKernel={texture,key,width,height}
     }catch(error){
      g.deleteTexture(texture);this.paintedKernel=undefined;throw error
     }finally{g.pixelStorei(g.UNPACK_ALIGNMENT,alignment)}
    }
    const kernel=this.paintedKernel
    if(!kernel)throw Error('Painted Blur kernel not prepared')
    g.bindTexture(g.TEXTURE_2D,kernel.texture)
    g.uniform1i(g.getUniformLocation(program,'u_kernel'),1)
    g.uniform2f(g.getUniformLocation(program,'u_kernelSize'),kernel.width,kernel.height)
    this.draw(program,filtered,roi)
   }finally{filtered.endDraw()}
  }else if(f.kind==='nativeBlur'){
   const program=this.nativeBlur
   if(!program)throw Error('Native Blur program not prepared')
   const angle=f.angle*Math.PI/180, x=2/(2*f.radiusX+1), y=2/(2*f.radiusY+1)
   const roi={minX:plan.bounds.minX-origin.x,minY:plan.bounds.minY-origin.y,maxX:plan.bounds.maxX-origin.x,maxY:plan.bounds.maxY-origin.y}
   filtered.beginReplaceDraw()
   try{
    g.useProgram(program);this.bind(program,[[0,u,'u_source']])
    g.uniform2f(g.getUniformLocation(program,'u_radius'),f.radiusX,f.radiusY)
    g.uniform2f(g.getUniformLocation(program,'u_rotation'),Math.cos(angle),Math.sin(angle))
    g.uniform2f(g.getUniformLocation(program,'u_outer'),x,y)
    g.uniform2f(g.getUniformLocation(program,'u_fade'),f.strength?100*x/f.strength:1,f.strength?100*y/f.strength:1)
    g.uniform1i(g.getUniformLocation(program,'u_rectangle'),f.shape==='rectangle'?1:0)
    this.draw(program,filtered,roi)
   }finally{filtered.endDraw()}
  }else if(f.kind==='hardBlur'){if(!this.hardBlur)throw Error('Hard Blur program not prepared');filtered.beginReplaceDraw();try{g.useProgram(this.hardBlur);this.bind(this.hardBlur,[[0,u,'u_source']]);this.draw(this.hardBlur,filtered,full)}finally{filtered.endDraw()}}
  else if('radiusX' in f || f.kind==='gaussianHighPass'){
   const radiusX=f.kind==='gaussianHighPass'?f.blurAmount:f.radiusX
   const radiusY=f.kind==='gaussianHighPass'?f.blurAmount:f.radiusY
   for(const[input,output,axis,radius]of[[u,horizontal,0,radiusX],[horizontal,filtered,1,radiusY]]as const){
    const wide=f.kind!=='softBlur'&&radius>19,program=wide?this.wideBlur:this.blur
    if(!program)throw Error('Gaussian blur program not prepared')
    const sigma=.3*radius+.3,stride=f.kind==='softBlur'?radius/(Math.sqrt(6)*5.1):1
    const pad=axis===0?3*Math.ceil(.3*radiusY+.3):0
    const roi=f.kind==='softBlur'?full:{minX:plan.bounds.minX-origin.x,minY:plan.bounds.minY-origin.y-pad,maxX:plan.bounds.maxX-origin.x,maxY:plan.bounds.maxY-origin.y+pad}
    output.beginReplaceDraw()
    try{
     g.useProgram(program);this.bind(program,[[0,input,'u_source']])
     g.uniform2f(g.getUniformLocation(program,'u_step'),axis===0?stride/side:0,axis===1?stride/side:0)
     if(wide)g.uniform2f(g.getUniformLocation(program,'u_kernel'),3*Math.ceil(sigma),Math.exp(-.5/(sigma*sigma)))
     else g.uniform1fv(g.getUniformLocation(program,'u_weights[0]'),filterKernel(f.kind==='softBlur'?16:radius,true))
     this.draw(program,output,roi)
    }finally{output.endDraw()}
   }
  }
  const result=unsharp||f.kind==='gaussianHighPass'?horizontal:filtered
  if(f.kind==='gaussianHighPass'){
   const program=this.highPass
   if(!program)throw Error('Gaussian High Pass program not prepared')
   result.beginReplaceDraw()
   try{
    g.useProgram(program);this.bind(program,[[0,u,'u_source'],[1,filtered,'u_blurred']]);this.draw(program,result,dab)
   }finally{result.endDraw()}
  }
  if(unsharp&&f.kind==='unsharp')this.unsharp!.paint(u,filtered,result,{minX:plan.bounds.minX-origin.x,minY:plan.bounds.minY-origin.y,maxX:plan.bounds.maxX-origin.x,maxY:plan.bounds.maxY-origin.y},f)
  request.assertCurrent()
  // Publish the native temporary device: U over neededRect, then F(U) over dabRect only.
  for(const tile of temporary)this.store(u,origin,tile,plan.update??plan.needed)
  for(const tile of temporary)this.store(result,origin,tile,plan.bounds)
  if(repeats && chunks){
   for(const tile of temporary)this.store(horizontal,{x:0,y:0},tile,repeats)
   state.smallTilesChunks=chunks
  }
  for(const{tile,mask}of plan.destinations){const r=intersection(extent(tile),plan.bounds);if(!r)continue;const left=r.minX-tile.originX,top=r.minY-tile.originY,w=r.maxX-r.minX,h=r.maxY-r.minY
   tile.buffer.copyRegionInto(old,left,tile.buffer.height-(top+h),0,old.height-h,w,h)
   tile.buffer.beginReplaceDraw();try{g.useProgram(this.copy);this.bind(this.copy,[[0,old,'u_current'],[1,result,'u_filtered'],[2,mask,'u_mask']]);bindFilterComposite192(g,this.copy,brush,this.moduloTables,painterOpacity,dissolveSeed===undefined?undefined:{seed:dissolveSeed,originX:tile.originX,originY:tile.originY});g.uniform2f(g.getUniformLocation(this.copy,'u_stageResolution'),side,side);g.uniform2f(g.getUniformLocation(this.copy,'u_currentOrigin'),left,top);g.uniform4f(g.getUniformLocation(this.copy,'u_patch'),origin.x-tile.originX,origin.y-tile.originY,side,side);this.draw(this.copy,tile.buffer,{minX:left,minY:top,maxX:left+w,maxY:top+h})}finally{tile.buffer.endDraw()}
  }
 }
}
