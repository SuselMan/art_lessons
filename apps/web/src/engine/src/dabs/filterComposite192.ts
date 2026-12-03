import { isFilterComposite192, isPixelModuloMode, rgbBlendCode, type BrushDescriptor, type PixelModuloMode } from '@grafetto/shared'
import { usesNativeFilterMask } from '../presets/nativeBrushFeatures'
import { createBrushBlendGLSL, DISSOLVE_BYTE_GLSL, MODULO_BLEND_GLSL } from '../raster/brushBehaviorShaders'
/** Values belong to validated descriptor192; old fixed-selection COPY is -1. */
export function filterComposite192Code(brush:BrushDescriptor):number {
 const filter=brush.filter
 if(!usesNativeFilterMask(brush)||!filter||!('composite'in filter))return -1
 if(filter.composite==='copy')return -1
 if(filter.composite==='erase')return -2
 if(filter.composite==='dissolve')return -3
 if(!isFilterComposite192(filter.composite))throw Error('Invalid Filter192 destination composite')
 return rgbBlendCode(filter.composite)
}
export function bindFilterComposite192(
 gl:WebGLRenderingContext, program:WebGLProgram, brush:BrushDescriptor,
 moduloTables?:ReadonlyMap<PixelModuloMode,WebGLTexture>, painterOpacity=1,
 dissolve?:{seed:number;originX:number;originY:number},
):void {
 const code=filterComposite192Code(brush)
 gl.uniform1f(gl.getUniformLocation(program,'u_filterComposite'),code)
 if(code===119||code===120)gl.uniform1f(gl.getUniformLocation(program,'u_filterPainterOpacity'),painterOpacity)
 if(code===-3){
   if(!dissolve)throw Error('Missing captured Filter Dissolve seed')
   gl.uniform1f(gl.getUniformLocation(program,'u_filterDissolveSeed'),dissolve.seed%4093)
   gl.uniform2f(gl.getUniformLocation(program,'u_filterDissolveOrigin'),dissolve.originX%4093,dissolve.originY%4093)
 }
 const filter=brush.filter
 if(code!==92||!filter||!('composite' in filter)||!isPixelModuloMode(filter.composite))return
 const texture=moduloTables?.get(filter.composite)
 if(!texture)throw Error('Filter modulo table is not prepared')
 gl.activeTexture(gl.TEXTURE3)
 gl.bindTexture(gl.TEXTURE_2D,texture)
 gl.uniform1i(gl.getUniformLocation(program,'u_moduloTable'),3)
}
export function filterSourceOver192(brush:BrushDescriptor):number {
 return usesNativeFilterMask(brush)&&brush.filter&&'smudgeMode'in brush.filter&&!brush.filter.smudgeMode?0:1
}
export const FILTER_COMPOSITE192_GLSL=`uniform float u_filterComposite;
uniform float u_filterPainterOpacity;
uniform float u_filterDissolveSeed;
uniform vec2 u_filterDissolveOrigin;
${DISSOLVE_BYTE_GLSL}
${createBrushBlendGLSL()}
${MODULO_BLEND_GLSL}
vec4 filterSelection(vec4 current,vec4 filtered,float mask,vec2 pixel){
 if(u_filterComposite< -2.5){
   float threshold=floor(filtered.a*mask*255.+.5);
   float value=dissolveByte(u_filterDissolveOrigin+pixel,u_filterDissolveSeed);
   return threshold>0.&&value<=threshold?vec4(filtered.rgb/filtered.a,1.):current;
 }
 if(u_filterComposite< -1.5)return current*(1.-filtered.a*mask);
 if(u_filterComposite< -.5)return mix(current,filtered,mask);
 float alpha=filtered.a*mask;vec3 pigment=filtered.a>0.?filtered.rgb/filtered.a:vec3(0.);
 vec3 base=current.a>0.?current.rgb/current.a:vec3(0.);
 // Fixed selection applies Destination In and Atop to the full dab rectangle.
 float applied=floor(alpha*255.+.5)/255.;
 if(u_filterComposite==117.){
   float outAlpha=floor(current.a*applied*255.+.5)/255.;
   return vec4(base*outAlpha,outAlpha);
 }
 if(u_filterComposite==118.)return vec4(roundLightenU8(mix(pigment,base,current.a))*applied,applied);
 // FilterOp keeps the host opacity constant and leaves flow at one.
 if(u_filterComposite==119.||u_filterComposite==120.){
   if(applied==0.)return current;
   float ceiling=floor(u_filterPainterOpacity*255.+.5)/255.;
   float outAlpha=current.a+applied*max(0.,1.-current.a/max(ceiling,1./255.));
   outAlpha=floor(outAlpha*255.+.5)/255.;
   float weight=u_filterComposite==120.&&current.a>0.?min(1.,applied/current.a):applied;
   vec3 color=current.a==0.?pigment:roundLightenU8(mix(base,pigment,weight));
   return vec4(color*outAlpha,outAlpha);
 }
 if(u_filterComposite==115.){
   float visible=applied*(1.-current.a);
   return current+vec4(pigment*visible,visible);
 }
 if(u_filterComposite==116.){
   if(applied==0.||current.a>=1.)return current;
   float weight=1./(1.+exp(-40.*(current.a-applied)));
   float outAlpha=max(current.a,mix(applied,current.a,weight));
   float amount=floor((outAlpha-current.a)/(1.-current.a)*255.+.5)/255.;
   outAlpha=floor(outAlpha*255.+.5)/255.;
   vec3 color=current.a==0.?pigment:roundLightenU8(mix(current.rgb,pigment,amount)/max(outAlpha,1./255.));
   return vec4(color*outAlpha,outAlpha);
 }
 if(u_filterComposite>=121.&&u_filterComposite<=123.){
   vec3 channel=u_filterComposite==121.?vec3(1.,0.,0.):u_filterComposite==122.?vec3(0.,1.,0.):vec3(0.,0.,1.);
   return vec4(mix(current.rgb,roundLightenU8(mix(base,pigment,applied))*current.a,channel),current.a);
 }
 // Luminosity/Shine (SAI) applies source coverage to straight RGB before union alpha.
 if(u_filterComposite==100.){
   float outAlpha=applied+current.a*(1.-applied);
   return vec4(roundLightenU8(base+pigment*applied)*outAlpha,outAlpha);
 }
 vec3 blended=u_filterComposite==92.?moduloBlend(base,pigment):brushBlend(base,pigment,u_filterComposite);
 vec3 source=mix(pigment,blended,current.a);
 return vec4(source*alpha+current.rgb*(1.-alpha),alpha+current.a*(1.-alpha));
}`
