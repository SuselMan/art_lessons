/** The one-byte bank carries inverse brightness. Alpha is 255 inside the
 * source and zero in its one-texel workaround border. Reconstruct both before
 * the residual transform, then quantize straight gray and alpha separately. */
export function integerImageSamplingGLSL(channel: 'r'|'a', watercolor = false): string {
return `
uniform float u_tipImageEnabled;
uniform float u_dualImageEnabled;
uniform vec4 u_tipImageUVShift;
uniform vec4 u_dualImageUVShift;
uniform vec4 u_tipImageDomain;
uniform vec4 u_dualImageDomain;
// High word of the unsigned 16x16 product, exact in highp binary32.
vec2 imageHighProduct(vec2 value,float weight){
 vec2 hi=floor(value/256.0),lo=value-256.0*hi;
 float wh=floor(weight/256.0),wl=weight-256.0*wh;
 return hi*wh+floor((hi*wl+lo*wh+floor(lo*wl/256.0))/256.0);
}
vec2 imageLerp(vec2 a,vec2 b,float w){
 if(w==0.0)return a;
 return imageHighProduct(a,65536.0-w)+imageHighProduct(b,w);
}
vec2 imageGrayAlpha(sampler2D image,vec2 p,vec2 size){
 if(any(lessThan(p,vec2(1.0)))||any(greaterThanEqual(p,size-1.0)))return vec2(0.0);
 float coverage=floor(texture2D(image,(p+0.5)/size).${channel}*255.0+0.5);
 return vec2((255.0-coverage)*257.0,65535.0);
}
vec4 integerImageSample(sampler2D image,vec2 uv,float enabled,vec4 domain,vec4 shift) {
 if(enabled<0.5)return texture2D(image,uv+shift.xy);
 if(gl_FragCoord.x<domain.x || gl_FragCoord.y<domain.y || gl_FragCoord.x>=domain.z || gl_FragCoord.y>=domain.w)return vec4(0.0);
 if(shift.z==0.0)return texture2D(image,uv+shift.xy);
${watercolor ? ` // Mode 2 selects explicit bilinear interpolation for watercolor.
 // Fixed-function filtering rounds differently on mobile and desktop GPUs.
 if(enabled>1.5) {
   vec2 size=shift.zw, xy=(uv+shift.xy)*size-0.5;
   vec2 origin=floor(xy)+0.5, t=fract(xy);
   vec4 a=texture2D(image,origin/size), b=texture2D(image,(origin+vec2(1,0))/size);
   vec4 c=texture2D(image,(origin+vec2(0,1))/size), d=texture2D(image,(origin+vec2(1,1))/size);
   a=floor(a*255.0+0.5); b=floor(b*255.0+0.5);
   c=floor(c*255.0+0.5); d=floor(d*255.0+0.5);
   return mix(mix(a,b,t.x),mix(c,d,t.x),t.y)/255.0;
 }
` : ''} vec2 p=(uv+shift.xy)*shift.zw-0.5,base=floor(p);
 vec2 w=floor(fract(p)*65536.0);
 vec2 l=imageLerp(imageGrayAlpha(image,base,shift.zw),imageGrayAlpha(image,base+vec2(0,1),shift.zw),w.y);
 vec2 r=imageLerp(imageGrayAlpha(image,base+vec2(1,0),shift.zw),imageGrayAlpha(image,base+vec2(1,1),shift.zw),w.y);
 vec2 pair=imageLerp(l,r,w.x);
 float alpha=floor((pair.y+128.0-floor((pair.y+128.0)/256.0))/256.0);
 float gray=pair.y>0.0?floor(clamp(pair.x*255.0/pair.y,0.0,255.0)+0.5):0.0;
 float product=(255.0-gray)*alpha+128.0;
 float mask=floor((product+floor(product/256.0))/256.0)/255.0;
 return ${channel === 'r' ? 'vec4(vec3(mask),1.0)' : 'vec4(0.0,0.0,0.0,mask)'};
}
`
}
