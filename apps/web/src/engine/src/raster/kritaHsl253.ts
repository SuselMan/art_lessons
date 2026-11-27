/** Pinned Krita HSL channel operations for the bounded Pixel253 profile.
 * The surrounding compositor must still provide source-over alpha and U8/ICC
 * policy. See KoCompositeOpFunctions.h and KoColorSpaceMaths.h HSLType.
 */
export const KRITA_HSL253_GLSL = `
float hsl253Light(vec3 c){return (max(c.r,max(c.g,c.b))+min(c.r,min(c.g,c.b)))*0.5;}
float hsl253Sat(vec3 c){float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));float div=1.0-abs(2.0*hsl253Light(c)-1.0);return div>1.1920928955078125e-7?(hi-lo)/div:0.0;}
vec3 hsl253Tone(vec3 c){
 float light=hsl253Light(c),lo=min(c.r,min(c.g,c.b)),hi=max(c.r,max(c.g,c.b));
 if(lo<0.0){
  float stretch=light-lo;
  if(light<=0.00001||stretch<1.1920928955078125e-7)c=vec3(0.0);
  else c=vec3(light)+(c-vec3(light))*light/stretch;
 }
 if(hi>1.0){
  float stretch=hi-light;
  if(light>1.0||stretch<1.1920928955078125e-7)c=vec3(1.0);
  else c=vec3(light)+(c-vec3(light))*(1.0-light)/stretch;
 }
 return c;
}
vec3 hsl253SetLight(vec3 c,float light){return hsl253Tone(c+vec3(light-hsl253Light(c)));}
vec3 hsl253SetSat(vec3 c,float sat){float lo=min(c.r,min(c.g,c.b)),hi=max(c.r,max(c.g,c.b)),diff=hi-lo;return diff>1.1920928955078125e-7?(c-vec3(lo))*sat/diff:vec3(0.0);}
vec3 hsl253Blend(vec3 dst,vec3 src,float mode){
 float light=hsl253Light(dst),ds=hsl253Sat(dst),ss=hsl253Sat(src);
 if(mode<0.5)return hsl253SetLight(src,light);
 if(mode<1.5)return hsl253SetLight(hsl253SetSat(src,ds),light);
 if(mode<2.5)return hsl253SetLight(hsl253SetSat(dst,ss),light);
 if(mode<3.5)return hsl253SetLight(hsl253SetSat(dst,mix(ds,1.0,ss)),light);
 if(mode<4.5)return hsl253SetLight(hsl253SetSat(dst,ds*ss),light);
 if(mode<5.5)return hsl253SetLight(dst,hsl253Light(src));
 if(mode<6.5)return hsl253Tone(dst+vec3(hsl253Light(src)));
 return hsl253Tone(dst+vec3(hsl253Light(src)-1.0));
}
`
