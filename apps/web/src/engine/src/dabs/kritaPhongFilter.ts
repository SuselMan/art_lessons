export const PHONG_GLSL = `precision highp float;
uniform sampler2D u_source;
uniform vec2 u_resolution;
uniform int u_channel, u_lightCount;
uniform bool u_normalMap;
uniform vec4 u_material;
uniform vec3 u_directions[4],u_colors[4];
vec4 unpack(vec4 color){
  return vec4(color.a>0.?clamp(color.rgb/color.a,0.,1.):vec3(0.),color.a);
}
float height(vec2 uv){
  vec4 color=unpack(texture2D(u_source,uv));
  float value=u_channel==0?color.r:(u_channel==1?color.g:(u_channel==2?color.b:color.a));
  return floor(value*255.+.5);
}
vec3 encodeSRGB(vec3 linearRGB){
  vec3 low=12.92*linearRGB, high=1.055*pow(linearRGB,vec3(1./2.4))-.055;
  return vec3(linearRGB.r<=.0031308?low.r:high.r,linearRGB.g<=.0031308?low.g:high.g,linearRGB.b<=.0031308?low.b:high.b);
}
float signedPower(float value,float exponent){
  if(exponent==0.)return 1.;
  float magnitude=min(pow(abs(value),exponent),1.e30);
  return value<0.&&mod(exponent,2.)==1.?-magnitude:magnitude;
}
void main(){
  vec2 uv=gl_FragCoord.xy/u_resolution;
  vec4 original=texture2D(u_source,uv);
  if(u_channel<0){gl_FragColor=original;return;}
  if(u_lightCount==0){gl_FragColor=vec4(1.);return;}

  vec3 normal;
  if(u_normalMap){
    normal=(2.*unpack(original).rgb-1.)*vec3(1.,-1.,1.);
  }else{
    vec2 dx=vec2(1./u_resolution.x,0.), dy=vec2(0.,1./u_resolution.y);
    normal=normalize(vec3(height(uv-dx)-height(uv+dx),height(uv+dy)-height(uv-dy),8.));
  }
  vec3 lit=vec3(0.);
  for(int i=0;i<4;i++){
    if(i>=u_lightCount)break;
    vec3 direction=u_directions[i], color=u_colors[i];
    float slope=dot(normal,direction);
    lit+=color*u_material.x+clamp(color*(u_material.y*slope),0.,1.);
    if(u_material.z!=0.){
      float reflected=2.*signedPower(slope,u_material.w)*normal.z-direction.z;
      lit+=clamp(color*(u_material.z*reflected),0.,1.);
    }
  }
  // Krita writes a linear sRGB RGBA16 bump map before color conversion.
  vec3 rgb16=floor(clamp(lit,0.,1.)*65535.)/65535.;
  gl_FragColor=vec4(encodeSRGB(rgb16),1.);
}`
