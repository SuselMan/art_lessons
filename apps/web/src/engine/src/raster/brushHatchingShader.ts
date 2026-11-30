import {HATCHING_BACKGROUND_GLSL} from './hatchingBackground'
/** Opt-in variant; historical shader strings and absent descriptors are intact. */
export function hatchingStampFragment(source:string):string{
 const marker='  void main() {',amount='    float amount = shape * v_opacity;'
 if(source.split(marker).length!==2||source.split(amount).length!==2)throw Error('Hatching shader template mismatch')
 return source.replace(marker,`uniform vec4 u_hatch0;uniform vec4 u_hatch1;uniform vec4 u_hatch2;uniform vec2 u_hatchStyle;uniform vec4 u_hatchBackground;uniform vec4 u_hatchBackgroundRect;uniform float u_hatchBackgroundClipped;
 ${HATCHING_BACKGROUND_GLSL}
 float hatchLine(vec4 plane,vec2 p){if(plane.w<=0.)return 0.;float d=abs(mod(dot(plane.xy,p)+plane.z+plane.w*.5,plane.w)-plane.w*.5);return u_hatchStyle.y>.5?clamp(.5+u_hatchStyle.x*.5-d,0.,1.):step(d,u_hatchStyle.x*.5);}
 ${marker}`).replace(amount,`vec2 hp=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);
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
