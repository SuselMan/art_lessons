/** Provisional pinned Krita HSI channel operations; not connected to rendering.
 * The surrounding compositor must still provide source-over alpha and U8/ICC
 * policy. See KoCompositeOpFunctions.h and KoColorSpaceMaths.h HSIType.
 */
export const KRITA_HSI252_GLSL = `
float hsi252Light(vec3 c){return (c.r+c.g+c.b)*0.3333333333333333;}
float hsi252Sat(vec3 c){float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));return hi-lo>1.1920928955078125e-7?1.0-lo/hsi252Light(c):0.0;}
vec3 hsi252Tone(vec3 c){
 float light=hsi252Light(c),lo=min(c.r,min(c.g,c.b)),hi=max(c.r,max(c.g,c.b));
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
vec3 hsi252SetLight(vec3 c,float light){return hsi252Tone(c+vec3(light-hsi252Light(c)));}
vec3 hsi252SetSat(vec3 c,float sat){float lo=min(c.r,min(c.g,c.b)),hi=max(c.r,max(c.g,c.b)),diff=hi-lo;return diff>1.1920928955078125e-7?(c-vec3(lo))*sat/diff:vec3(0.0);}
vec3 hsi252Blend(vec3 dst,vec3 src,float mode){
 float light=hsi252Light(dst),ds=hsi252Sat(dst),ss=hsi252Sat(src);
 if(mode<0.5)return hsi252SetLight(src,light);
 if(mode<1.5)return hsi252SetLight(hsi252SetSat(src,ds),light);
 if(mode<2.5)return hsi252SetLight(hsi252SetSat(dst,ss),light);
 if(mode<3.5)return hsi252SetLight(hsi252SetSat(dst,mix(ds,1.0,ss)),light);
 if(mode<4.5)return hsi252SetLight(hsi252SetSat(dst,ds*ss),light);
 if(mode<5.5)return hsi252SetLight(dst,hsi252Light(src));
 if(mode<6.5)return hsi252Tone(dst+vec3(hsi252Light(src)));
 return hsi252Tone(dst+vec3(hsi252Light(src)-1.0));
}
`
