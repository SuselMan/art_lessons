/** Provisional pinned Krita HSV channel operations; not connected to rendering.
 * The surrounding compositor must still provide source-over alpha and U8/ICC
 * policy. See KoCompositeOpFunctions.h and KoColorSpaceMaths.h HSVType.
 */
export const KRITA_HSV251_GLSL = `
float hsv251Light(vec3 c){return max(c.r,max(c.g,c.b));}
float hsv251Sat(vec3 c){float hi=hsv251Light(c),lo=min(c.r,min(c.g,c.b));return hi>1.1920928955078125e-7?(hi-lo)/hi:0.0;}
vec3 hsv251Tone(vec3 c){
 float light=hsv251Light(c),lo=min(c.r,min(c.g,c.b));
 if(lo<0.0){
  float stretch=light-lo;
  if(light<=1.1920928955078125e-7||stretch<1.1920928955078125e-7)c=vec3(0.0);
  else c=vec3(light)+(c-vec3(light))*light/stretch;
 }
 if(light>1.0)c=min(c,vec3(1.0));
 return c;
}
vec3 hsv251SetLight(vec3 c,float light){return hsv251Tone(c+vec3(light-hsv251Light(c)));}
vec3 hsv251SetSat(vec3 c,float sat){float lo=min(c.r,min(c.g,c.b)),hi=hsv251Light(c),diff=hi-lo;return diff>1.1920928955078125e-7?(c-vec3(lo))*sat/diff:vec3(0.0);}
vec3 hsv251Blend(vec3 dst,vec3 src,float mode){
 float light=hsv251Light(dst),ds=hsv251Sat(dst),ss=hsv251Sat(src);
 if(mode<0.5)return hsv251SetLight(src,light);
 if(mode<1.5)return hsv251SetLight(hsv251SetSat(src,ds),light);
 if(mode<2.5)return hsv251SetLight(hsv251SetSat(dst,ss),light);
 if(mode<3.5)return hsv251SetLight(hsv251SetSat(dst,mix(ds,1.0,ss)),light);
 if(mode<4.5)return hsv251SetLight(hsv251SetSat(dst,ds*ss),light);
 if(mode<5.5)return hsv251SetLight(dst,hsv251Light(src));
 if(mode<6.5)return hsv251Tone(dst+vec3(hsv251Light(src)));
 return hsv251Tone(dst+vec3(hsv251Light(src)-1.0));
}
`
