import type {BrushFilter} from '@grafetto/shared'
import type {WorldRect} from '../buffers/tileMath'

export type EdgeFilter = Extract<BrushFilter, {kind: 'sharpen' | 'fixedConvolution' | 'edgeDetection' | 'gaussianHighPass' | 'heightToNormal' | 'phongBumpmap'}>
export function isEdgeFilter(filter: BrushFilter | undefined): filter is EdgeFilter {
  return filter?.kind === 'sharpen' || filter?.kind === 'fixedConvolution' || filter?.kind === 'edgeDetection' || filter?.kind === 'gaussianHighPass' || filter?.kind === 'heightToNormal' || filter?.kind === 'phongBumpmap'
}

export const edgeHalfSize = (radius: number) => Math.max(1, Math.ceil(.3 * radius + .3))
export function planEdgeFilter(filter: EdgeFilter, bounds: WorldRect) {
  const dab = {minX: Math.floor(bounds.minX), minY: Math.floor(bounds.minY), maxX: Math.ceil(bounds.maxX), maxY: Math.ceil(bounds.maxY)}
  const expand = (x: number, y: number) => ({minX: dab.minX - x, minY: dab.minY - y, maxX: dab.maxX + x, maxY: dab.maxY + y})
  let x = 3, y = 3, reach = 1
  if (filter.kind === 'edgeDetection' || filter.kind === 'heightToNormal') {
    const halfX = edgeHalfSize(filter.radiusX), halfY = edgeHalfSize(filter.radiusY)
    x = filter.defaultHaloX ? 10 : 2 * halfX
    y = filter.defaultHaloY ? 10 : 2 * halfY
    reach = Math.max(halfX, halfY)
  } else if (filter.kind === 'gaussianHighPass') {
    reach = 3 * edgeHalfSize(filter.blurAmount)
    x = y = filter.defaultHalo ? 10 : 2 * reach
  } else if (filter.kind === 'phongBumpmap') {
    x = y = 1
  }
  const update = expand(x, y)
  const needed = expand(Math.max(x, reach), Math.max(y, reach))
  const side = Math.max(needed.maxX - needed.minX, needed.maxY - needed.minY)
  if (side < 1 || !Number.isSafeInteger(side) || !Object.values(needed).every(Number.isSafeInteger)) throw Error('Invalid edge filter geometry')
  return {bounds: dab, needed, update, side}
}

export const SHARPEN_GLSL = `precision highp float;
uniform sampler2D u_source;
uniform vec2 u_resolution;
uniform int u_kernel;
vec3 straightRgb(vec4 pixel){return pixel.a>0.?pixel.rgb/pixel.a:vec3(0.);}
void main(){
  vec2 uv=gl_FragCoord.xy/u_resolution, dx=vec2(1./u_resolution.x,0.), dy=vec2(0.,1./u_resolution.y);
  vec4 c=texture2D(u_source,uv), l=texture2D(u_source,uv-dx), r=texture2D(u_source,uv+dx);
  vec4 t=texture2D(u_source,uv+dy), b=texture2D(u_source,uv-dy);
  vec4 sum;
  if(u_kernel==0){
    sum=(11.*c-2.*(l+r+t+b))/3.;
  }else{
    vec4 tl=texture2D(u_source,uv-dx+dy), tr=texture2D(u_source,uv+dx+dy);
    vec4 bl=texture2D(u_source,uv-dx-dy), br=texture2D(u_source,uv+dx-dy);
    if(u_kernel==1){
      sum=9.*c-l-r-t-b-tl-tr-bl-br;
    }else{
      vec3 center=straightRgb(c);
      vec3 horizontal=straightRgb(l)+straightRgb(r), vertical=straightRgb(t)+straightRgb(b);
      vec3 diagonal=straightRgb(tl)+straightRgb(tr)+straightRgb(bl)+straightRgb(br);
      vec3 emboss;
      if(u_kernel==2)emboss=4.*center-diagonal;
      else if(u_kernel==3)emboss=8.*center-horizontal-vertical-diagonal;
      else if(u_kernel==4)emboss=4.*center-horizontal-vertical;
      else if(u_kernel==5)emboss=2.*center-vertical;
      else emboss=2.*center-horizontal;
      sum=vec4(clamp(emboss+0.5,0.,1.)*c.a,c.a);
    }
  }
  float alpha=clamp(sum.a,0.,1.);
  gl_FragColor=vec4(clamp(sum.rgb,0.,alpha),alpha);
}`

export const EDGE_GLSL = `precision highp float;
uniform sampler2D u_source;
uniform vec2 u_resolution;
uniform ivec2 u_half;
uniform int u_operator, u_output;
uniform bool u_transparency;
uniform int u_heightChannel;
uniform ivec3 u_swizzle;
float coefficient(float d,float crossAxis){
  if(d==0.)return 0.;
  if(u_operator==2)return crossAxis==0.?1./d:0.;
  if(u_operator==1)return d;
  return d/(d*d+crossAxis*crossAxis);
}
vec4 unpackEdge(vec4 sum,float offset){
  float alpha=clamp(sum.a+offset,0.,1.);
  vec3 color=alpha>0.?sum.rgb/alpha+offset:vec3(0.);
  return floor(vec4(clamp(color,0.,1.),alpha)*255.+.5)/255.;
}
float height(vec4 color) {
  // Native indexes normalized RGBA8 convolution in BGRA storage order.
  if(u_heightChannel==0)return color.b;
  if(u_heightChannel==1)return color.g;
  if(u_heightChannel==2)return color.r;
  return color.a;
}
bool flipped(int swizzle){return swizzle==1||swizzle==2||swizzle==5;}
bool keepsAxis(int axis){return u_swizzle.x/2==axis||u_swizzle.y/2==axis||u_swizzle.z/2==axis;}
float angle(float x,float y){return abs(x)+abs(y)>0.?atan(x,y):0.;}
void main(){
  vec2 uv=gl_FragCoord.xy/u_resolution;
  bool useX=u_output<4||u_output==6, useY=u_output<2||u_output>=4;
  int halfX=useX?u_half.x:0, halfY=useY?u_half.y:0;
  int halfSize=halfX>halfY?halfX:halfY;
  vec4 xSum=vec4(0.), ySum=vec4(0.);
  for(int j=0;j<=62;j++){
    int y=j-halfSize;
    if(y>halfSize)break;
    for(int i=0;i<=62;i++){
      int x=i-halfSize;
      if(x>halfSize)break;
      vec4 sampleColor=texture2D(u_source,uv+vec2(float(x),-float(y))/u_resolution);
      // Eigen rows in Krita's "horizontal" matrix run along document Y.
      if(useX&&abs(float(x))<=float(u_half.x)&&abs(float(y))<=float(u_half.x))xSum+=sampleColor*coefficient(float(y),float(x));
      if(useY&&abs(float(x))<=float(u_half.y)&&abs(float(y))<=float(u_half.y))ySum+=sampleColor*coefficient(float(x),float(y));
    }
  }
  if(u_output==6){
    // Native uses reversed kernels for unflipped X/Y. For duplicate swizzles
    // it writes the selected axis again and leaves unselected channels white.
    float nx=height(unpackEdge(ySum*(flipped(u_swizzle.x)?1.:-1.),.5));
    float ny=height(unpackEdge(xSum*(flipped(u_swizzle.y)?1.:-1.),.5));
    vec3 n=normalize(vec3(2.*nx-1.,2.*ny-1.,flipped(u_swizzle.z)?-1.:1.))*.5+.5;
    gl_FragColor=vec4(keepsAxis(0)?n.x:1.,keepsAxis(1)?n.y:1.,keepsAxis(2)?n.z:1.,1.);
    return;
  }
  vec3 effect;
  if(u_output<2){
    vec3 x=unpackEdge(xSum,.5).rgb-.5, y=unpackEdge(ySum,.5).rgb-.5;
    effect=u_output==0?2.*sqrt(x*x+y*y):vec3(angle(x.r,y.r),angle(x.g,y.g),angle(x.b,y.b));
  }else{
    vec4 sum=useX?xSum:ySum;
    effect=unpackEdge(u_output==3||u_output==5?-sum:sum,u_transparency?0.:.5).rgb;
  }
  vec4 original=texture2D(u_source,uv);
  float alpha=clamp(dot(effect,vec3(1./3.)),0.,original.a);
  gl_FragColor=u_transparency?vec4(original.a>0.?original.rgb*(alpha/original.a):vec3(0.),alpha):vec4(clamp(effect,0.,1.),1.);
}`

export const HIGH_PASS_GLSL = `precision highp float;
uniform sampler2D u_source,u_blurred;
uniform vec2 u_resolution;
void main(){
  vec2 uv=gl_FragCoord.xy/u_resolution;
  vec4 dest=texture2D(u_source,uv), src=texture2D(u_blurred,uv);
  vec3 d=dest.a>0.?dest.rgb/dest.a:vec3(0.);
  vec3 s=src.a>0.?src.rgb/src.a:vec3(0.);
  vec3 grain=clamp(d-s+127./255.,0.,1.);
  gl_FragColor=vec4(dest.rgb*(1.-src.a)+src.rgb*(1.-dest.a)+grain*src.a*dest.a,src.a+dest.a*(1.-src.a));
}`
