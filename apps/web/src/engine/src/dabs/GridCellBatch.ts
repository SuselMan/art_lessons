import type{BrushGrid}from'@grafetto/shared'
import type{GridCell}from'../presets/brushGrid'
import type{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import{createProgram}from'../raster/utils'
const VERT=`attribute vec2 a_position;attribute vec4 a_local;attribute vec3 a_sample;attribute vec3 a_hsv;uniform vec2 u_resolution;varying vec4 v_local;varying vec3 v_sample;varying vec3 v_hsv;void main(){v_hsv=a_hsv;v_local=a_local;v_sample=a_sample;vec2 p=a_position/u_resolution*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}`
const FRAG=`precision highp float;varying vec4 v_local;varying vec3 v_sample;varying vec3 v_hsv;uniform sampler2D u_source;uniform vec4 u_color;uniform vec4 u_style;uniform vec4 u_background;uniform vec2 u_mix;
// Grid selects type 1 in Krita's hsv_adjustment with compatibility enabled.
vec3 adjustGridColor(vec3 color, vec3 adjustment) {
  float high = max(color.r, max(color.g, color.b));
  float low = min(color.r, min(color.g, color.b));
  float chroma = high - low;
  float lightness = (high + low) * .5;
  float adjustedLightness = mix(lightness, step(0., adjustment.z), abs(adjustment.z));
  if (chroma <= 0.) return vec3(adjustedLightness);
  float hue = high == color.r ? (color.g - color.b) / chroma :
              high == color.g ? (color.b - color.r) / chroma + 2. :
                                (color.r - color.g) / chroma + 4.;
  hue = mod(hue + adjustment.x * 3., 6.);
  float saturation = chroma / (1. - abs(2. * lightness - 1.));
  float c = (1. - abs(2. * adjustedLightness - 1.)) * saturation * (1. + adjustment.y);
  float x = c * (1. - abs(mod(hue, 2.) - 1.));
  vec3 rgb = hue < 1. ? vec3(c,x,0.) : hue < 2. ? vec3(x,c,0.) :
             hue < 3. ? vec3(0.,c,x) : hue < 4. ? vec3(0.,x,c) :
             hue < 5. ? vec3(x,0.,c) : vec3(c,0.,x);
  return clamp(rgb + adjustedLightness - .5 * c, 0., 1.);
}
void main(){vec2 p=v_local.xy,h=max(v_local.zw,vec2(.0001));float a=1.;
if(u_style.x<.5)a=clamp(.5+(1.-length(p/h))*min(h.x,h.y),0.,1.);
else if(u_style.x<1.5)a=step(abs(p.x),h.x)*step(abs(p.y),h.y);
else{vec2 start=vec2(h.x,-h.y),delta=vec2(-2.*h.x,2.*h.y);float t=clamp(dot(p-start,delta)/max(dot(delta,delta),.0001),0.,1.),radius=u_style.x>3.5?(1.+9.*t)*.5:.5;float d=length(p-start-t*delta);a=u_style.x<2.5?step(d,radius):clamp(.5+radius-d,0.,1.);}
if(a<=0.)discard;vec4 color=u_style.y>.5?texture2D(u_source,v_sample.xy):u_color;if(u_mix.x>=0.){float wa=floor(u_mix.x*255.),wb=floor((1.-u_mix.x)*255.);vec4 straight=vec4(color.rgb/max(color.a,.00392157),color.a);float sum=straight.a*wa+u_background.a*wb;color=sum>0.?vec4((straight.rgb*straight.a*wa+u_background.rgb*u_background.a*wb)/sum,floor(sum+.5)/255.):vec4(0.);color.rgb=floor(color.rgb*255.+.5)/255.;color.rgb*=color.a;}
if(any(notEqual(v_hsv,vec3(0.)))){vec3 adjusted=adjustGridColor(color.rgb/max(color.a,.00392157),v_hsv);color.rgb=floor(adjusted*255.+.5)/255.*color.a;}if(u_style.w>.5)color=vec4(color.rgb/max(color.a,.00392157),1.);gl_FragColor=color*(a*v_sample.z*u_style.z);}`
const CORNERS=[[-1,-1],[1,-1],[-1,1],[-1,1],[1,-1],[1,1]]as const
/** Bounded ordered cell batch; source is gathered once before any write. */
export class GridCellBatch{
 private program?:WebGLProgram
 private transferProgram?:WebGLProgram
 private buffer?:WebGLBuffer
 private data=new Float32Array(1024*6*12)
 private readonly gl:WebGLRenderingContext
 constructor(gl:WebGLRenderingContext){this.gl=gl}
 reset():void{this.program=undefined;this.transferProgram=undefined;this.buffer=undefined}
 destroy():void{if(this.transferProgram)this.gl.deleteProgram(this.transferProgram);if(this.program)this.gl.deleteProgram(this.program);if(this.buffer)this.gl.deleteBuffer(this.buffer);this.reset()}
 assertPrepared():void{if(!this.program||!this.buffer)throw Error('Grid cells were not prepared')}
 prepare():void{this.program??=createProgram(this.gl,VERT,FRAG);this.buffer??=this.gl.createBuffer()!}
 paint(cells:readonly GridCell[],target:AccumulationBuffer,originX:number,originY:number,source:AccumulationBuffer,rect:{minX:number;minY:number},span:number,color:readonly number[],shape:number,sample:boolean,randomOpacity:boolean,opacity:number,background:readonly number[]=[0,0,0,0],mixPressure=-1,replace=false,prepared=false):void{
  if(prepared)this.assertPrepared();else this.prepare();const gl=this.gl,p=this.program!;target.beginDraw();if(replace)gl.disable(gl.BLEND);gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer!);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,source.texture);gl.uniform1i(gl.getUniformLocation(p,'u_source'),0);gl.uniform2f(gl.getUniformLocation(p,'u_resolution'),target.width,target.height);gl.uniform4f(gl.getUniformLocation(p,'u_color'),color[0]*(color[3]??1),color[1]*(color[3]??1),color[2]*(color[3]??1),color[3]??1);gl.uniform4f(gl.getUniformLocation(p,'u_style'),shape,sample?1:0,opacity,randomOpacity?1:0);gl.uniform4f(gl.getUniformLocation(p,'u_background'),background[0],background[1],background[2],background[3]);gl.uniform2f(gl.getUniformLocation(p,'u_mix'),mixPressure,0)
  const attributes=[['a_position',2,0],['a_local',4,2],['a_sample',3,6],['a_hsv',3,9]]as const,locations=attributes.map(([name,size,offset])=>{const loc=gl.getAttribLocation(p,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,48,offset*4);return loc});let vertices=0
  const flush=()=>{if(vertices){gl.bufferData(gl.ARRAY_BUFFER,this.data.subarray(0,vertices*12),gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLES,0,vertices);vertices=0}}
  try{for(const cell of cells){// Krita passes the normalized tile's top-left, width and height to
    // KisPaintDevice::fill as four independent integer arguments.
    const rectFill = shape === 1
    const rx = (rectFill ? Math.trunc(cell.width) : cell.width) / 2
    const ry = (rectFill ? Math.trunc(cell.height) : cell.height) / 2
    const x = (rectFill ? Math.trunc(cell.x - cell.width / 2) + rx : cell.x) - originX
    const y = (rectFill ? Math.trunc(cell.y - cell.height / 2) + ry : cell.y) - originY
    const pad=shape>3?6:shape>1?1:0;if(rx<.001||ry<.001||x+rx+pad<0||y+ry+pad<0||x-rx-pad>target.width||y-ry-pad>target.height)continue;if(vertices===1024*6)flush();for(const[a,b]of CORNERS){const at=vertices++*12,d=this.data;d[at]=x+a*(rx+pad);d[at+1]=y+b*(ry+pad);d[at+2]=a*(rx+pad);d[at+3]=b*(ry+pad);d[at+4]=rx;d[at+5]=ry;d[at+6]=(Math.floor(cell.sampleX)+.5-rect.minX)/span;d[at+7]=1-(Math.floor(cell.sampleY)+.5-rect.minY)/span;d[at+8]=cell.alpha;d[at+9]=cell.hsv?.[0]??0;d[at+10]=cell.hsv?.[1]??0;d[at+11]=cell.hsv?.[2]??0}}flush()}finally{for(const loc of locations)gl.disableVertexAttribArray(loc);target.endDraw()}
 }
 /** Fill the native dab surface before transferring it with painter opacity. */
 paintRequest(cells:readonly GridCell[],target:AccumulationBuffer,originX:number,originY:number,source:AccumulationBuffer,rect:{minX:number;minY:number},span:number,color:readonly number[],grid:BrushGrid,pressure:number,background?:readonly number[],backgroundRect?:{minX:number;minY:number;maxX:number;maxY:number}):void{
  if(source.texture===target.texture)throw Error('Grid request source aliases target')
  this.assertPrepared()
  if(backgroundRect){
    const {minX,minY,maxX,maxY}=backgroundRect
    const fill={x:(minX+maxX)/2,y:(minY+maxY)/2,width:maxX-minX,height:maxY-minY,sampleX:0,sampleY:0,alpha:1}
    this.paint([fill],target,originX,originY,source,rect,span,background!,1,false,false,1,undefined,-1,true,true)
  }
  this.paint(cells,target,originX,originY,source,rect,span,color,grid.shape,grid.sampleInput,grid.randomOpacity,1,background,grid.mixBackground?Math.max(0,Math.min(1,pressure)):-1,grid.shape===1,true)
 }
 /** A request is composited once, after background and all ordered cells.
  * Target-sized scratch has the same top-down origin; no readback or feedback. */
 transfer(source:AccumulationBuffer,target:AccumulationBuffer,opacity:number,erase=false):void{
  const gl=this.gl
  this.transferProgram??=createProgram(gl,`attribute vec2 a_position;varying vec2 v_uv;void main(){v_uv=a_position*.5+.5;gl_Position=vec4(a_position,0.,1.);}`,`precision highp float;varying vec2 v_uv;uniform sampler2D u_source;uniform float u_opacity;void main(){gl_FragColor=texture2D(u_source,v_uv)*u_opacity;}`)
  this.prepare();const p=this.transferProgram;
  if(erase)target.beginErase();else target.beginDraw()
  let loc=-1
  try{gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer!);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STREAM_DRAW);loc=gl.getAttribLocation(p,'a_position');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,source.texture);gl.uniform1i(gl.getUniformLocation(p,'u_source'),0);gl.uniform1f(gl.getUniformLocation(p,'u_opacity'),opacity);gl.drawArrays(gl.TRIANGLES,0,6)}finally{if(loc>=0)gl.disableVertexAttribArray(loc);target.endDraw()}
 }

}
