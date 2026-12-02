// Krita passes only the color channel flags to the overlay's composite op.
export const FAST_OVERLAY_GLSL = `
uniform vec4 u_fastOverlayColor;
uniform float u_fastOverlayOpacity;
uniform sampler2D u_fastOverlayModulo;
float overlayModulo(float dst,float src){
  vec2 index=floor(vec2(dst,src)*255.0+0.5);
  return texture2D(u_fastOverlayModulo,(index+0.5)/256.0).r;
}
vec4 fastOverlay(vec4 pixel,float mode){
  if(mode==117.0) return pixel;
  vec3 dst=pixel.a>0.0 ? roundLightenU8(pixel.rgb/pixel.a) : vec3(0.0);
  vec3 src=u_fastOverlayColor.rgb;
  float opacity=u_fastOverlayOpacity;
  float applied=floor(u_fastOverlayColor.a*opacity*255.0+0.5)/255.0;
  if(mode==119.0){
    if(applied==0.0) return pixel;
    float alpha=pixel.a+max(0.0,opacity-pixel.a)*u_fastOverlayColor.a;
    vec3 rgb=pixel.a==0.0 ? src : roundLightenU8(mix(dst,src,applied));
    return vec4(rgb*alpha,alpha);
  }
  if(pixel.a==0.0) return pixel;
  if(mode==-2.0){
    vec2 local=vec2(gl_FragCoord.x,u_sourceResolution.y-gl_FragCoord.y);
    float threshold=texture2D(u_nativeNoise,(local-u_noiseRect.xy)/u_noiseRect.zw).r;
    return applied>0.0 && threshold<=applied ? vec4(src*pixel.a,pixel.a) : pixel;
  }
  if(mode==116.0){
    if(pixel.a==1.0||applied==0.0) return pixel;
    float weight=1.0/(1.0+exp(-40.0*(pixel.a-applied)));
    float alpha=max(pixel.a,mix(applied,pixel.a,weight));
    float fake=floor(255.0*(alpha-pixel.a)/(1.0-pixel.a)+0.5)/255.0;
    alpha=floor(alpha*255.0+0.5)/255.0;
    vec3 rgb=roundLightenU8(mix(roundLightenU8(dst*pixel.a),src,fake)/alpha);
    return vec4(rgb*pixel.a,pixel.a);
  }
  if(mode==120.0) applied=floor(255.0*min(1.0,applied/pixel.a)+0.5)/255.0;
  if(mode==118.0){
    applied=u_fastOverlayColor.a>0.0 ? 1.0-pixel.a : 0.0;
    return vec4(roundLightenU8(mix(dst,src,applied))*pixel.a,pixel.a);
  }
  if(mode==126.0 || mode==115.0){
    if(u_fastOverlayColor.a==0.0) return pixel;
    float srcWeight=mode==126.0 ? u_fastOverlayColor.a*opacity : applied*(1.0-pixel.a);
    float dstWeight=mode==126.0 ? pixel.a*(1.0-opacity) : pixel.a;
    float total=srcWeight+dstWeight;
    return total>0.0 ? vec4(roundLightenU8((dst*dstWeight+src*srcWeight)/total)*pixel.a,pixel.a) : pixel;
  }
  if(applied==0.0) return pixel;
  if(mode==100.0) return vec4(roundLightenU8(dst+src*applied)*pixel.a,pixel.a);
  vec3 blended=dst;
  if(mode==92.0) blended=vec3(overlayModulo(dst.r,src.r),overlayModulo(dst.g,src.g),overlayModulo(dst.b,src.b));
  else if(mode>=121.0&&mode<=123.0){
    vec3 channel=mode==121.0 ? vec3(1.,0.,0.) : mode==122.0 ? vec3(0.,1.,0.) : vec3(0.,0.,1.);
    blended=mix(dst,src,channel);
  }else if(mode==124.0){
    if(src.b>0.0){
      vec3 t=2.0*src-vec3(1.0,1.0,0.0);
      vec3 u=(2.0*dst-1.0)*vec3(-1.0,-1.0,1.0);
      vec3 r=t*(dot(t,u)/t.z)-u;
      if(dot(r,r)>0.0) blended=normalize(r)*0.5+0.5;
    }
  }else if(mode==125.0) blended=clamp(src+dst-vec3(0.5,0.5,1.0),0.0,1.0);
  else if(mode==22.0) blended=hsy254SetLight(hsy254SetSat(src,hsy254Sat(dst)),hsy254Light(dst));
  else if(mode==23.0) blended=hsy254SetLight(hsy254SetSat(dst,hsy254Sat(src)),hsy254Light(dst));
  else if(mode==24.0) blended=hsy254SetLight(src,hsy254Light(dst));
  else if(mode==25.0) blended=hsy254SetLight(dst,hsy254Light(src));
  else if(mode==120.0) blended=src;
  else blended=brushBlend(dst,src,mode);
  return vec4(roundLightenU8(mix(dst,roundLightenU8(blended),applied))*pixel.a,pixel.a);
}
`
