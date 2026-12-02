import {HATCHING_BACKGROUND_GLSL} from './hatchingBackground'
/** Opt-in variant; historical shader strings and absent descriptors are intact. */
export function hatchingStampFragment(source:string):string{
 const marker='  void main() {',amount='    float amount = shape * v_opacity;'
 if(source.split(marker).length!==2||source.split(amount).length!==2)throw Error('Hatching shader template mismatch')
 return source.replace(marker,`uniform vec4 u_hatch0;uniform vec4 u_hatch1;uniform vec4 u_hatch2;uniform vec2 u_hatchStyle;uniform vec4 u_hatchBackground;uniform vec4 u_hatchBackgroundRect;uniform float u_hatchBackgroundClipped;uniform float u_hatchFixedMaskPass;
 ${HATCHING_BACKGROUND_GLSL}
 uniform vec4 u_hatchDabRect;
 uniform float u_hatchInteger;
 uniform float u_hatchClipMask;

 vec2 hatchClipAxis(float coordinate,float direction,float extent){
  if(abs(direction)<1e-7){
   if(coordinate<0.0||coordinate>extent)return vec2(1.0,-1.0);
   return vec2(-1e10,1e10);
  }
  vec2 limits=vec2(-coordinate,extent-coordinate)/direction;
  return vec2(min(limits.x,limits.y),max(limits.x,limits.y));
 }

 float hatchRoundedSegment(vec2 a,vec2 b,vec2 pixel){
  vec2 delta=b-a;
  float width=u_hatchStyle.x;
  if(u_hatchStyle.y<.5){
   float lengthSquared=dot(delta,delta);
   if(lengthSquared==0.0)return 0.0;
   float t=clamp(dot(pixel-a,delta)/lengthSquared,0.0,1.0);
   return step(length(pixel-a-t*delta),width*.5);
  }
  // KisPainter's thick line walks along the major axis and extends the
  // integer width along the minor axis. Even widths extend one pixel less
  // on the negative side.
  if(abs(delta.x)<=abs(delta.y)){a=a.yx;b=b.yx;pixel=pixel.yx;}
  if(a.x>b.x){vec2 tmp=a;a=b;b=tmp;}
  if(pixel.x<a.x||pixel.x>b.x)return 0.0;
  float major=b.x-a.x;
  float minor=a.y+(b.y-a.y)*((pixel.x-a.x)/max(1.0,major));
  float high=floor(width*.5);
  float lower=minor+high+1.0-width,upper=minor+high;
  if(pixel.x==a.x||pixel.x==b.x){
   if(pixel.y>=lower&&pixel.y<=upper)return 1.0;
   if(a.y!=b.y&&major>0.0&&
      (pixel.x==a.x&&pixel.y==lower-1.0||pixel.x==b.x&&pixel.y==upper+1.0))return .25;
   return 0.0;
  }
  if(width==1.0)return max(0.0,1.0-abs(pixel.y-minor));
  if(pixel.y>floor(lower)&&pixel.y<=floor(upper))return 1.0;
  if(pixel.y==floor(lower))return 1.0-fract(lower);
  if(pixel.y==floor(upper)+1.0)return fract(upper);
  return 0.0;
 }

 float hatchLine(vec4 plane,vec2 p){
  if(plane.w<=0.0)return 0.0;
  float distanceToLine=mod(dot(plane.xy,p)+plane.z+plane.w*.5,plane.w)-plane.w*.5;
  float radius=u_hatchStyle.x*.5;
  if(u_hatchInteger<.5){
   float d=abs(distanceToLine);
   return u_hatchStyle.y>.5?clamp(.5+radius-d,0.0,1.0):step(d,radius);
  }
  vec2 origin=u_hatchDabRect.xy;
  vec2 extent=u_hatchDabRect.zw;
  vec2 pixel=floor(p-origin);
  if(any(lessThan(pixel,vec2(0.0)))||any(greaterThanEqual(pixel,extent)))return 0.0;
  // Account for endpoint displacement after rounding, plus the outer
  // antialias pixel of the major-axis rasterizer.
  const float diagonal=1.414214;
  float reach=u_hatchStyle.y>.5 ? (radius+1.0)*diagonal+1.0 : radius+1.0;
  float span=ceil(reach/plane.w+.5);
  // Very dense patterns have opaque interiors even after rounding.
  if(span>16.0 && abs(distanceToLine)<=radius-.75)return 1.0;
  float center=mod(dot(plane.xy,pixel+origin)+plane.z+plane.w*.5,plane.w)-plane.w*.5;
  vec2 along=vec2(plane.y,-plane.x);
  float remaining=1.0;
  float limit=min(16.0,span);
  for(int i=0;i<=32;++i){
   if(float(i)>2.0*limit)break;
   float offset=center-(float(i)-limit)*plane.w;
   if(abs(offset)>reach)continue;
   vec2 point=pixel-plane.xy*offset;
   vec2 cx=hatchClipAxis(point.x,along.x,extent.x);
   vec2 cy=hatchClipAxis(point.y,along.y,extent.y);
   float enter=max(cx.x,cy.x),exit=min(cx.y,cy.y);
   if(enter>=exit)continue;
   vec2 a=floor(point+enter*along+.5);
   vec2 b=floor(point+exit*along+.5);
   remaining*=1.0-hatchRoundedSegment(a,b,pixel);
   if(remaining<=0.0)break;
  }
  return 1.0-remaining;
 }
 ${marker}`).replace(amount,`vec2 hp=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);
 if(u_hatchClipMask>.5){
  vec2 local=hp-u_hatchDabRect.xy;
  if(any(lessThan(local,vec2(0.0)))||any(greaterThanEqual(local,u_hatchDabRect.zw)))discard;
 }
 if(u_hatchFixedMaskPass>.5){gl_FragColor=vec4(clamp(shape,0.0,1.0));return;}
 float hatch=hatchingLineUnion(hatchLine(u_hatch0,hp),hatchLine(u_hatch1,hp),hatchLine(u_hatch2,hp));
 if(u_hatchBackground.a>=0.0){
  float inside=step(u_hatchBackgroundRect.x,hp.x)*step(u_hatchBackgroundRect.y,hp.y)*(1.0-step(u_hatchBackgroundRect.z,hp.x))*(1.0-step(u_hatchBackgroundRect.w,hp.y));
  vec4 background=u_hatchBackground;background.a*=mix(1.0,inside,u_hatchBackgroundClipped);
  vec4 request=hatchingBackgroundRequest(vec4(pigment,1.0),background,hatch,1.0,1.0);
  pigment=request.a>0.0?request.rgb/request.a:vec3(0.0);
  shape*=request.a;
 }else shape*=hatch;
 ${amount}`)
}
