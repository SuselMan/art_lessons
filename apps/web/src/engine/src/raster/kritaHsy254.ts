/** Pinned Krita HSY channel operations for the bounded Pixel254 profile.
 * The surrounding compositor must still provide source-over alpha and U8/ICC
 * policy. See KoCompositeOpFunctions.h and KoColorSpaceMaths.h HSYType.
 */
export const KRITA_HSY254_GLSL = `
float hsy254Light(vec3 c){return dot(c,vec3(0.299,0.587,0.114));}
float hsy254Sat(vec3 c){return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));}
vec3 hsy254Tone(vec3 c){
 float light=hsy254Light(c),lo=min(c.r,min(c.g,c.b)),hi=max(c.r,max(c.g,c.b));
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
vec3 hsy254SetLight(vec3 c,float light){return hsy254Tone(c+vec3(light-hsy254Light(c)));}
vec3 hsy254SetSat(vec3 c,float sat){float lo=min(c.r,min(c.g,c.b)),hi=max(c.r,max(c.g,c.b)),diff=hi-lo;return diff>1.1920928955078125e-7?(c-vec3(lo))*sat/diff:vec3(0.0);}
vec3 hsy254Blend(vec3 dst,vec3 src,float mode){
 float light=hsy254Light(dst),ds=hsy254Sat(dst),ss=hsy254Sat(src);
 if(mode<0.5)return vec3(light)+src*(1.0-light);
 if(mode<1.5)return hsy254SetLight(dst,hsy254Light(src));
 if(mode<2.5)return hsy254SetLight(hsy254SetSat(dst,mix(ds,1.0,ss)),light);
 if(mode<3.5)return hsy254SetLight(hsy254SetSat(dst,ds*ss),light);
 if(mode<4.5)return hsy254Tone(dst+vec3(hsy254Light(src)));
 return hsy254Tone(dst+vec3(hsy254Light(src)-1.0));
}
`
