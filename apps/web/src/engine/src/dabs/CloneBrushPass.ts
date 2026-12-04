import{cloneSourceRound152}from'./cloneHealing152Request'
import type{CanonicalBeginCapability}from'./CanonicalBeginRuntime'
import {CanonicalBeginSource,type CanonicalBeginLayeredView,type CanonicalSourceLease,type CanonicalSourceClaim}from'./CanonicalBeginSource'
import type{CanonicalBeginBinding}from'./CanonicalBeginRuntime'
import type{BrushSourceContext,Dab}from'@grafetto/shared'
import{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import type{ILayerBuffer,PaintTarget}from'../buffers/ILayerBuffer'
import type{WorldRect}from'../buffers/tileMath'
import type{BrushScratch}from'./BrushPainter'
import{CanvasProjectionSampler}from'../raster/CanvasProjectionSampler'
import{createProgram,createFullscreenQuad}from'../raster/utils'
const VERT=`attribute vec2 a_position;uniform vec2 u_resolution;uniform vec4 u_rect;void main(){vec2 p=(u_rect.xy+(a_position*.5+.5)*u_rect.zw)/u_resolution*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}`
const FRAG=`precision highp float;uniform sampler2D u_source;uniform sampler2D u_mask;uniform vec2 u_resolution;uniform vec3 u_patch;uniform float u_opacity;void main(){vec2 local=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);vec2 uv=(local-u_patch.xy)/u_patch.z;vec4 src=texture2D(u_source,vec2(uv.x,1.-uv.y));gl_FragColor=src*texture2D(u_mask,gl_FragCoord.xy/u_resolution).a*u_opacity;}`
const COPY_FRAG = `precision highp float;
uniform sampler2D u_source;
uniform sampler2D u_mask;
uniform sampler2D u_previous;
uniform vec2 u_resolution;
uniform vec4 u_patch;
void main(){
 vec2 uv=gl_FragCoord.xy/u_resolution;
 vec2 local=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);
 vec2 sourceUv=(local-u_patch.xy)/u_patch.zw;
 vec4 source=texture2D(u_source,vec2(sourceUv.x,1.-sourceUv.y));
 gl_FragColor=mix(texture2D(u_previous,uv),source,texture2D(u_mask,uv).a);
}`
const PRESENT_FRAG = `precision highp float;
uniform sampler2D u_original;
uniform sampler2D u_temporary;
uniform vec2 u_resolution;
uniform float u_opacity;
uniform bool u_erase;
void main(){
 vec2 uv=gl_FragCoord.xy/u_resolution;
 vec4 stroke=texture2D(u_temporary,uv)*u_opacity;
 gl_FragColor=(u_erase?vec4(0.):stroke)+texture2D(u_original,uv)*(1.-stroke.a);
}`

/** Samples a bounded pre-stroke patch and composites it into the Clone stroke. */
export class CloneBrushPass{
 private program?:WebGLProgram
 private copyProgram?:WebGLProgram
 private presentProgram?:WebGLProgram
 private prepared=false
 private geometry?:WebGLBuffer
 private patch?:AccumulationBuffer
 private readonly sampler:CanvasProjectionSampler
 private readonly gl:WebGLRenderingContext
 constructor(gl:WebGLRenderingContext){this.gl=gl;this.sampler=new CanvasProjectionSampler(gl,()=>this.quad())}
 private quad():WebGLBuffer{return this.geometry??=createFullscreenQuad(this.gl)}
 prepare():void{this.program??=createProgram(this.gl,VERT,FRAG);this.copyProgram??=createProgram(this.gl,VERT,COPY_FRAG);this.presentProgram??=createProgram(this.gl,VERT,PRESENT_FRAG);this.sampler.prepare();this.quad();this.prepared=true}
 assertPrepared():void{if(!this.prepared||!this.program||!this.geometry)throw Error('Merged Clone149 program is not prepared')}
 captureMergedSource(target:ILayerBuffer,binding:CanonicalBeginBinding,view:CanonicalBeginLayeredView,acquire:(w:number,h:number)=>CanonicalSourceLease,claim:CanonicalSourceClaim,onReleased?:()=>void,capability:CanonicalBeginCapability='cloneProjection149'){
  this.assertPrepared()
  return CanonicalBeginSource.captureMerged(target,binding,view,acquire,claim,onReleased,capability,this.sampler)
 }
 forget():void{this.prepared=false;this.program=undefined;this.copyProgram=undefined;this.presentProgram=undefined;this.geometry=undefined;this.patch=undefined;this.sampler.forget()}
 destroy():void{for(const program of [this.program,this.copyProgram,this.presentProgram])if(program)this.gl.deleteProgram(program);if(this.geometry)this.gl.deleteBuffer(this.geometry);this.patch?.destroy();this.sampler.destroy();this.forget()}
 paint(tile:PaintTarget,bounds:WorldRect,mask:AccumulationBuffer,scratch:BrushScratch,target:Pick<ILayerBuffer,'resolveForPaint'>&Partial<Pick<ILayerBuffer,'resolveVisible'>>,source:NonNullable<BrushSourceContext['clone']>,dab:Dab,aligned:boolean,opacity:number,projection?:CanonicalBeginSource,roundSource=false,nativeOffset?:{x:number;y:number},indirect?:{temporary:AccumulationBuffer;previous:AccumulationBuffer;original:AccumulationBuffer;erase?:boolean;present?:false|((bounds:WorldRect)=>void)}):void{
  if(projection){projection.assertCurrent();this.assertPrepared()}else this.prepare();const gl=this.gl,left=Math.max(0,Math.floor(bounds.minX-tile.originX)),top=Math.max(0,Math.floor(bounds.minY-tile.originY)),right=Math.min(tile.buffer.width,Math.ceil(bounds.maxX-tile.originX)),bottom=Math.min(tile.buffer.height,Math.ceil(bounds.maxY-tile.originY))
  if(right<=left||bottom<=top)return
  const size=2**Math.ceil(Math.log2(Math.max(8,right-left,bottom-top)))
  if(size>2048)throw Error('Clone patch exceeds bounded tile size')
  if(this.patch?.width!==size){this.patch?.destroy();this.patch=new AccumulationBuffer(gl,size,size)}
  const dx=nativeOffset?.x??(aligned?source.offsetX:source.x-dab.x),dy=nativeOffset?.y??(aligned?source.offsetY:source.y-dab.y),x=tile.originX+left+dx,y=tile.originY+top+dy
  const sourceX=roundSource?cloneSourceRound152(x):x,sourceY=roundSource?cloneSourceRound152(y):y
  this.sampler.gather(this.patch,{minX:sourceX,minY:sourceY,maxX:sourceX+size,maxY:sourceY+size},[{opacity:1,buffer:{resolveVisible:r=>{projection?.assertCurrent();return projection?[...projection.resolveForRead(r)]:(target.resolveVisible?.(r)??target.resolveForPaint(r)).map(t=>({...t,buffer:scratch.getOrCreate(t.buffer).original}))}}}])
  projection?.assertCurrent()
  if(indirect){
   this.paintPreparedCopy(tile,bounds,mask,this.patch,{x:left,y:top},indirect,opacity,indirect.erase)
   return
  }
  const program=this.program!
  tile.buffer.beginDraw()
  try{
   gl.useProgram(program)
   gl.uniform1f(gl.getUniformLocation(program,'u_opacity'),opacity)
   gl.uniform3f(gl.getUniformLocation(program,'u_patch'),left,top,size)
   this.draw(program,tile.buffer,left,top,right-left,bottom-top,[['u_source',this.patch.texture],['u_mask',mask.texture]])
  }finally{tile.buffer.endDraw()}
 }
 /** Accumulates masked COPY in the temporary stroke, then composites the stroke against the original. */
 paintPreparedCopy(tile:PaintTarget,bounds:WorldRect,mask:AccumulationBuffer,patch:AccumulationBuffer,patchOffset:{x:number;y:number},state:{temporary:AccumulationBuffer;previous:AccumulationBuffer;original:AccumulationBuffer;present?:false|((bounds:WorldRect)=>void)},opacity:number,erase=false):void{
  this.assertPrepared()
  const {buffer,originX,originY}=tile,{temporary,previous,original}=state,gl=this.gl
  const left=Math.max(0,Math.floor(bounds.minX-originX)),top=Math.max(0,Math.floor(bounds.minY-originY))
  const right=Math.min(buffer.width,Math.ceil(bounds.maxX-originX)),bottom=Math.min(buffer.height,Math.ceil(bounds.maxY-originY))
  if(right<=left||bottom<=top)return
  const width=right-left,height=bottom-top,glY=buffer.height-bottom
  temporary.copyRegionInto(previous,left,glY,left,glY,width,height)
  const copy=this.copyProgram!
  temporary.beginReplaceDraw()
  try{
   gl.useProgram(copy)
   gl.uniform4f(gl.getUniformLocation(copy,'u_patch'),patchOffset.x,patchOffset.y,patch.width,patch.height)
   this.draw(copy,temporary,left,top,width,height,[['u_source',patch.texture],['u_mask',mask.texture],['u_previous',previous.texture]])
  }finally{temporary.endDraw()}
  if(state.present){
   state.present({minX:originX+left,minY:originY+top,maxX:originX+right,maxY:originY+bottom})
   return
  }
  if(state.present===false)return
  const present=this.presentProgram!
  buffer.beginReplaceDraw()
  try{
   gl.useProgram(present)
   gl.uniform1f(gl.getUniformLocation(present,'u_opacity'),opacity)
   gl.uniform1i(gl.getUniformLocation(present,'u_erase'),erase?1:0)
   this.draw(present,buffer,left,top,width,height,[['u_original',original.texture],['u_temporary',temporary.texture]])
  }finally{buffer.endDraw()}
 }
 private draw(program:WebGLProgram,destination:AccumulationBuffer,left:number,top:number,width:number,height:number,textures:Array<[string,WebGLTexture]>):void{
  const gl=this.gl
  textures.forEach(([name,texture],unit)=>{
   gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(gl.getUniformLocation(program,name),unit)
  })
  gl.uniform2f(gl.getUniformLocation(program,'u_resolution'),destination.width,destination.height)
  gl.uniform4f(gl.getUniformLocation(program,'u_rect'),left,top,width,height)
  gl.bindBuffer(gl.ARRAY_BUFFER,this.quad())
  const position=gl.getAttribLocation(program,'a_position')
  gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0)
  try{gl.drawArrays(gl.TRIANGLES,0,6)}finally{gl.disableVertexAttribArray(position)}
 }
}
