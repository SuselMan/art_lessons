export const FILTER_GAUSSIAN_BLUR_GLSL=`precision highp float;uniform sampler2D u_source;uniform vec2 u_resolution;uniform vec2 u_step;uniform float u_weights[37];void main(){vec2 uv=gl_FragCoord.xy/u_resolution;vec4 v=vec4(0.);for(int i=0;i<37;i++)if(u_weights[i]>0.)v+=texture2D(u_source,uv+float(i-18)*u_step)*u_weights[i];gl_FragColor=v;}`

// Two adjacent coefficients share one linear texture sample on either side.
export const WIDE_BLUR=`precision highp float;
uniform sampler2D u_source;
uniform vec2 u_resolution,u_step,u_kernel;
void main(){
 vec2 uv=gl_FragCoord.xy/u_resolution;
 vec4 color=texture2D(u_source,uv);
 float total=1.,weight=1.,ratio=u_kernel.y;
 float ratioStep=ratio*ratio;
 for(int i=1;i<=93;i+=2){
  float x=float(i);
  if(x>u_kernel.x)break;
  float a=weight*ratio;
  ratio*=ratioStep;
  weight=a*ratio;
  ratio*=ratioStep;
  float b=x+1.<=u_kernel.x?weight:0.;
  float pair=a+b;
  vec2 offset=(x+b/pair)*u_step;
  color+=pair*(texture2D(u_source,uv+offset)+texture2D(u_source,uv-offset));
  total+=2.*pair;
 }
 gl_FragColor=color/total;
}`
