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
 for(int i=1;i<=229;i+=2){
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

// KisConvolutionKernel::fromMaskGenerator samples the scalar mask at rotated
// integer offsets and normalizes its inverted byte values.
export const NATIVE_BLUR = `precision highp float;
uniform sampler2D u_source;
uniform vec2 u_resolution, u_radius, u_rotation, u_outer, u_fade;
uniform bool u_rectangle;

float maskValue(vec2 position) {
  vec2 outer = position * u_outer;
  vec2 fade = (position + 1.) * u_fade;
  if (u_rectangle) {
    if (max(outer.x, outer.y) > 1.) return 1.;
    vec2 value = outer * (fade - 1.) / (fade - outer);
    float result = fade.x > 1. ? value.x : 0.;
    return value.x < value.y && fade.y > 1. ? value.y : result;
  }
  float n = dot(outer, outer);
  if (n > 1.) return 1.;
  float nf = dot(fade, fade);
  return nf < 1. ? 0. : n * (nf - 1.) / (nf - n);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  vec4 sum = vec4(0.);
  float total = 0.;
  for (int j = 0; j <= 200; j++) {
    if (float(j) > 2. * u_radius.y) break;
    float y = float(j) - u_radius.y;
    for (int i = 0; i <= 200; i++) {
      if (float(i) > 2. * u_radius.x) break;
      float x = float(i) - u_radius.x;
      vec2 p = abs(vec2(u_rotation.x*x - u_rotation.y*y, u_rotation.y*x + u_rotation.x*y));
      float weight = 255. - floor(255. * clamp(maskValue(p), 0., 1.));
      if (weight > 0.) {
        sum += weight * texture2D(u_source, uv + vec2(x, -y)/u_resolution);
        total += weight;
      }
    }
  }
  gl_FragColor = sum / max(total, 1.);
}`
