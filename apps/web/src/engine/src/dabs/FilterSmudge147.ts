import {createModuloTexture} from '../raster/kritaModulo'
import {FAST_OVERLAY_GLSL} from './kritaFastColorOverlay'
import {createBrushBlendGLSL} from '../raster/brushBehaviorShaders'
import {renderKSeExpr} from '../presets/kseexprKernel'
import {halftoneMultigrid} from './kritaHalftoneMultigrid'
import {isEdgeFilter} from './kritaEdgeFilters'
import {KRITA_COLOR_TRANSFORM_GLSL} from './kritaColorTransform'
import {isPaintedBlur} from './kritaPaintedBlur'
import {SmallTilesChunks} from './kritaSmallTiles'
import {isKritaSpatialFilter} from './kritaSpatialFilter'
import {coordinateGenerators, dissolveRectangle, noiseRectangle} from './kritaFilterNoise'
import{usesNativeFilterMask}from'../presets/nativeBrushFeatures'
import{hasFilterGaussian153Scope,hasFilterSmudge147Scope,hasFilterUnsharp159Scope}from'../presets/stationary195Scopes'
import { FILTER_COMPOSITE192_GLSL,bindFilterComposite192,filterSourceOver192 } from './filterComposite192'
import{FilterGaussian153Pass}from'./FilterGaussian153'

const spatialFilter=(brush:BrushDescriptor|undefined,validated192=false):boolean=>validated192&&brush&&usesNativeFilterMask(brush)?isEdgeFilter(brush.filter)||isKritaSpatialFilter(brush.filter)||isPaintedBlur(brush.filter)||brush.filter?.kind==='gaussian'||brush.filter?.kind==='unsharp'||(brush.filter?.kind==='softBlur'||brush.filter?.kind==='hardBlur'||brush.filter?.kind==='nativeBlur'):hasFilterGaussian153Scope(brush)||hasFilterUnsharp159Scope(brush)
const unsharpFilter=(brush:BrushDescriptor|undefined,validated192=false):boolean=>validated192&&brush&&usesNativeFilterMask(brush)?brush.filter?.kind==='unsharp':hasFilterUnsharp159Scope(brush)
import{isPixelModuloMode,rgbBlendCode,type PixelModuloMode,type BrushDescriptor,type BrushFilter}from'@grafetto/shared'
import type{PaintTarget}from'../buffers/ILayerBuffer'
import type{WorldRect}from'../buffers/tileMath'
import type{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import{CanvasProjectionSampler}from'../raster/CanvasProjectionSampler'
import{createProgram,createFullscreenQuad}from'../raster/utils'
import{CanonicalBeginSource,type CanonicalSourceLease,type CanonicalSourceClaim}from'./CanonicalBeginSource'
import type{CanonicalBeginNotReady}from'./CanonicalBeginRuntime'
import{FILTER_POINTWISE_GLSL}from'./filterPointwise'
const key=(t:PaintTarget)=>JSON.stringify([t.originX,t.originY,t.buffer.width,t.buffer.height])
const VERT=`attribute vec2 a_position;uniform vec2 u_resolution;uniform vec4 u_rect;void main(){vec2 p=(u_rect.xy+(a_position*.5+.5)*u_rect.zw)/u_resolution*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}`
const HALFTONE_GLSL=`
struct HalftoneChannel {
 vec4 options;
 vec2 solid;
 vec4 matrix;
 vec2 translation;
 vec4 screen;
 float screenInvert;
 vec4 screenColors;
 vec3 patternRect;
 vec2 patternDenominator;
 vec4 templateForward;
 vec4 templateCellsOrigin;
};
uniform HalftoneChannel u_halftone[3];
uniform float u_halftoneMode;
uniform vec4 u_halftoneForeground;
uniform vec4 u_halftoneBackground;
uniform vec2 u_halftoneOrigin;
uniform vec2 u_halftoneAtlasSize;

float quantizeByte(float x){return floor(clamp(x,0.,1.)*255.+.5);}
vec4 coloredMask(vec4 fg,vec4 bg,float mask){
 float coverage=fg.a*mask;
 return vec4(fg.rgb*coverage+bg.rgb*bg.a*(1.-coverage),coverage+bg.a*(1.-coverage));
}
float triangleSpot(float v){return 1.-2.*abs(v-floor(v+.5));}
float sineSpot(float v){float wave=cos(3.14159265359*v);return wave*wave;}
float circularSegment(float radius){
 if(radius<=.5)return 0.;
 return radius*radius*acos(.5/radius)-.5*sqrt(radius*radius-.25);
}
float ellipseSineCoverage(float v){
 vec4 polynomial;
 if(v<=.3)polynomial=vec4(.0008,.6649,.1825,.8795);
 else if(v<=.4)polynomial=vec4(-1.0937,10.6756,-30.3781,32.0507);
 else if(v<=.5)polynomial=vec4(-3.0553,19.8992,-39.4726,27.8089);
 else if(v<=.6)polynomial=vec4(-5.2839,30.6244,-55.6810,35.1490);
 else if(v<=.7)polynomial=vec4(-7.9322,35.6452,-50.1381,24.3210);
 else polynomial=vec4(-.6402,3.3748,-2.4792,.7457);
 return dot(polynomial,vec4(1.,v,v*v,v*v*v));
}
float screentoneSpot(vec2 p,float shape,bool wave,bool equalize){
 float x=triangleSpot(p.x);
 float y=triangleSpot(p.y);
 if(shape>=5.){
  float offset=0.;
  if(shape==6.)offset=sineSpot(p.x);
  else if(shape==7.)offset=x;
  else if(shape==8.){
   float phase=fract(p.x);
   offset=.5*min(phase/.9,(1.-phase)/.1);
  }else if(shape==9.)offset=x*x;
  return wave&&!equalize?sineSpot(p.y+offset):triangleSpot(p.y+offset);
 }
 if(shape==2.){
  float v=(x+y)*.5;
  if(!equalize)return v;
  return v<=.5?2.*v*v:1.-2.*(1.-v)*(1.-v);
 }
 if(shape==3.){
  float v=max(x,y);
  return equalize?v*v:v;
 }
 if(shape==1.){
  return wave?.4*sineSpot(p.x)+.6*sineSpot(p.y):length(vec2(.4*x,.6*y));
 }
 if(shape==4.){
  if(wave){
   float v=.4*sineSpot(p.x)+.6*sineSpot(p.y);
   return equalize?ellipseSineCoverage(v):v;
  }
  float radius=length(vec2(x,1.25*y))*.5;
  if(!equalize)return radius*1.25;
  float minor=.8*radius;
  return 3.14159265359*radius*minor-1.6*circularSegment(radius)-2.5*circularSegment(minor);
 }
 if(wave){
  float v=(sineSpot(p.x)+sineSpot(p.y))*.5;
  if(!equalize)return v;
  return v<=.5?sqrt(.5)-sqrt((.5469-v)/1.0938):1.-sqrt(.5)+sqrt((v-.4531)/1.0938);
 }
 float radius=length(vec2(x,y))*.5;
 return equalize?3.14159265359*radius*radius-4.*circularSegment(radius):radius*sqrt(2.);
}
float screentoneValue(float v,vec4 settings){
 v=floor(v*10000.+.5)/10000.;
 float contrast=settings.w*2.-1.;
 float brightness=settings.z;
 if(contrast==1.)return brightness==0.?0.:step(1.-brightness,v);
 float slope=contrast>0.?1./(1.-contrast):1.+contrast;
 float intercept=-contrast*.5*(contrast>0.?slope:1.);
 return clamp(slope*v+intercept+(1.-intercept)*(brightness*2.-1.),0.,1.);
}
vec2 halftonePatternTexel(vec2 point,vec3 rect){
 vec2 texel=mod(point,rect.xy)+vec2(.5,rect.z+.5);
 vec2 grayAlpha=texture2D(u_nativeNoise,texel/u_halftoneAtlasSize).rg;
 return vec2(grayAlpha.x*grayAlpha.y,grayAlpha.y);
}
vec2 halftonePattern(vec2 point,vec3 rect){
 vec2 grid=floor(point);
 vec2 blend=fract(point);
 vec4 weights=floor(255.*vec4((1.-blend.x)*(1.-blend.y),blend.x*(1.-blend.y),
  (1.-blend.x)*blend.y,blend.x*blend.y)+.5);
 vec2 grayAlpha=(halftonePatternTexel(grid,rect)*weights.x
  +halftonePatternTexel(grid+vec2(1.,0.),rect)*weights.y
  +halftonePatternTexel(grid+vec2(0.,1.),rect)*weights.z
  +halftonePatternTexel(grid+vec2(1.),rect)*weights.w)/dot(weights,vec4(1.));
 return vec2(grayAlpha.y>0.?grayAlpha.x/grayAlpha.y:0.,grayAlpha.y);
}
float templateRank(vec2 point,vec3 rect){
 vec2 texel=mod(point,rect.xy)+vec2(.5,rect.z+.5);
 return dot(texture2D(u_nativeNoise,texel/u_halftoneAtlasSize).rg,vec2(256.,1.))/257.;
}
float screentoneTemplate(vec2 point,HalftoneChannel channel){
 vec2 cell=mod(point,channel.templateCellsOrigin.xy);
 vec2 p=vec2(dot(channel.templateForward.xy,cell),dot(channel.templateForward.zw,cell))+channel.templateCellsOrigin.zw;
 vec2 grid=floor(p);
 if(channel.options.x==5.)return templateRank(floor(p+.5),channel.patternRect);
 vec2 f=fract(p);
 float top=mix(templateRank(grid,channel.patternRect),templateRank(grid+vec2(1.,0.),channel.patternRect),f.x);
 float bottom=mix(templateRank(grid+vec2(0.,1.),channel.patternRect),templateRank(grid+vec2(1.),channel.patternRect),f.x);
 return mix(top,bottom,f.y);
}
vec2 gradientSample(float offset,vec3 rect){
 vec3 color=texture2D(u_nativeNoise,vec2(offset+.5,rect.z+.5)/u_halftoneAtlasSize).rgb;
 return vec2(dot(color.rg,vec2(256.,1.))/257.*color.b,color.b);
}
vec2 gradientRamp(float t,HalftoneChannel channel){
 float offset=clamp(channel.screen.y==0.?t:1.-t,0.,1.)*255.;
 return mix(gradientSample(floor(offset),channel.patternRect),
  gradientSample(min(255.,ceil(offset)),channel.patternRect),fract(offset));
}
vec2 halftoneGradient(vec2 world,HalftoneChannel channel){
 vec2 point=world-channel.matrix.xy;
 vec2 direction=channel.matrix.zw-channel.matrix.xy;
 float radius=max(length(direction),.000001);
 vec2 axis=direction/radius;
 float shape=channel.options.y;
 float along=dot(point,axis)/radius;
 float radial=length(point)/radius;
 float angle=0.;
 if(dot(point,point)>0.&&dot(direction,direction)>0.){
  angle=fract((atan(point.y,point.x)-atan(direction.y,direction.x))/6.28318530718);
 }
 float t=along;
 if(shape==1.) t=abs(along);
 if(shape==2.) t=radial;
 if(shape==3.) t=max(abs(along),abs(dot(point,vec2(-axis.y,axis.x)))/radius);
 if(shape==4.) t=angle;
 if(shape==5.) t=1.-abs(2.*angle-1.);
 if(shape==6.) t=radial+angle;
 if(shape==7.) t=radial+1.-angle;
 if(shape==8.){
  vec2 size=channel.translation;
  vec2 p=world/size;
  t=1.-2.*clamp(min(min(p.x,p.y),min(1.-p.x,1.-p.y)),0.,.5);
 }
 float repeat=channel.screen.x;
 if(repeat==1.) t=t<=0.?1.-fract(-t):fract(t);
 if(repeat==2.){
  float offset=abs(t);
  if(shape==6.||shape==7.){
   float fraction=fract(offset);
   t=2.*(mod(floor(2.*offset),2.)==0.?fraction:1.-fraction);
  }else t=1.-abs(mod(offset,2.)-1.);
 }
 vec2 sampleColor=gradientRamp(t,channel);
 if(repeat==1.&&channel.screen.z>0.){
  float width=min(.5,channel.screen.z/radius);
  float distanceToSeam=min(t,1.-t);
  if(distanceToSeam<width){
   sampleColor=mix(.5*(gradientRamp(0.,channel)+gradientRamp(1.,channel)),
     sampleColor,distanceToSeam/width);
  }
 }
 if((shape==4.||shape==6.||shape==7.)&&channel.screen.z>0.){
  float width=min(.5,channel.screen.z/(6.28318530718*max(length(point),radius/32.)));
  float distanceToSeam=min(angle,1.-angle);
  if(distanceToSeam<width){
   float opposite=shape==4.?1.-t:clamp(t+(angle<.5?1.:-1.)*(shape==7.?-1.:1.),0.,1.);
   sampleColor=mix(gradientRamp(opposite,channel),sampleColor,.5+.5*distanceToSeam/width);
  }
 }
 float gray=sampleColor.y>0.?sampleColor.x/sampleColor.y:0.;
 if(channel.screen.w!=0.){
  vec2 parity=mod(world,2.);
  float threshold=(2.*parity.x+3.*parity.y-4.*parity.x*parity.y+.5)/4.;
  gray=floor(gray*255.+threshold)/255.;
 }
 return vec2(gray,sampleColor.y);
}
// OpenSimplex v1.1 constants and gradients from Kurt Spencer and Stephen
// M. Cameron's public-domain implementation bundled by Krita.
float simplexPermutation(float index,vec3 rect){
 vec2 texel=vec2(mod(index,256.)+.5,rect.z+.5)/u_halftoneAtlasSize;
 return floor(texture2D(u_nativeNoise,texel).r*255.+.5);
}
float simplex4(vec4 point,vec3 rect){
 const float stretch=-.138196601125011;
 const float squish=.309016994374947;
 vec4 stretched=point+dot(point,vec4(stretch));
 vec4 base=floor(stretched+.5);
 vec4 delta=point-base-dot(base,vec4(squish));
 float result=0.;
 // Each stretched coordinate of a contributing vertex is less than
 // 1.3 units from the sample (the kernel's unskewed radius is sqrt(2)).
 // Its lattice coordinate is therefore within one of the rounded base.
 for(int x=-1;x<=1;x++){
  for(int y=-1;y<=1;y++){
   for(int z=-1;z<=1;z++){
    for(int w=-1;w<=1;w++){
     vec4 offset=vec4(float(x),float(y),float(z),float(w));
     vec4 difference=delta-offset-dot(offset,vec4(squish));
     float attenuation=2.-dot(difference,difference);
     if(attenuation>0.){
      vec4 lattice=base+offset;
      float hash=simplexPermutation(lattice.x,rect);
      hash=simplexPermutation(hash+lattice.y,rect);
      hash=simplexPermutation(hash+lattice.z,rect);
      hash=simplexPermutation(hash+lattice.w,rect);
      float code=floor(hash/4.);
      float axis=mod(code,4.);
      vec4 signs=1.-2.*mod(floor(code/vec4(4.,8.,16.,32.)),2.);
      vec4 gradient=signs*(1.+2.*(1.-step(.5,abs(vec4(0.,1.,2.,3.)-axis))));
      float weight=attenuation*attenuation;
      result+=weight*weight*dot(gradient,difference);
     }
    }
   }
  }
 }
 return result/30.;
}
float halftoneSimplex(vec2 world,HalftoneChannel channel){
 vec2 position=world/channel.translation;
 vec2 frequency=channel.matrix.xy;
 vec4 point=vec4(position*frequency,position*frequency);
 if(channel.matrix.z!=0.){
  vec2 phase=6.28318530718*position;
  point=.25*vec4(frequency.x,frequency.x,frequency.y,frequency.y)
   *(1.+vec4(cos(phase.x),sin(phase.x),cos(phase.y),sin(phase.y)));
 }
 return .5+.5*simplex4(point,channel.patternRect);
}
vec2 halftoneRasterSample(vec2 world,HalftoneChannel channel){
 vec2 position=(world-channel.matrix.xy)/channel.translation;
 if(any(lessThan(position,vec2(0.)))||any(greaterThanEqual(position,vec2(1.))))return vec2(0.);
 vec2 texel=floor(position*channel.patternRect.xy)+vec2(.5,channel.patternRect.z+.5);
 return texture2D(u_nativeNoise,texel/u_halftoneAtlasSize).rg;
}
float halftoneValue(float value,HalftoneChannel channel,bool complement){
 if(channel.options.x==0.)return value;
 vec2 generated=channel.solid;
 vec2 local=vec2(gl_FragCoord.x,u_sourceResolution.y-gl_FragCoord.y);
 vec2 world=floor(local)+u_halftoneOrigin;
 if(channel.options.x==3.){
  float w=1.+dot(channel.patternDenominator,world);
  if(w!=0.){
   vec2 point=vec2(dot(channel.matrix.xy,world),dot(channel.matrix.zw,world))/w+channel.translation;
   generated=halftonePattern(point,channel.patternRect);
  }else generated=vec2(0.);
 }
 if(channel.options.x==6.) generated=halftoneGradient(world,channel);
 if(channel.options.x==7.) generated=vec2(halftoneSimplex(world,channel),1.);
 if(channel.options.x==8.||channel.options.x==9.) generated=halftoneRasterSample(world,channel);
 if(channel.options.x==2.||channel.options.x==4.||channel.options.x==5.){
  world+=channel.translation;
  vec2 point=vec2(dot(channel.matrix.xy,world),dot(channel.matrix.zw,world));
  float spot=channel.options.x>=4.?screentoneTemplate(point,channel):
   screentoneSpot(point,channel.options.y,channel.screen.x!=0.,channel.screen.y!=0.);
  float coverage=quantizeByte(screentoneValue(spot,channel.screen))/255.;
  if(channel.screenInvert==0.)coverage=1.-coverage;
  float fg=channel.screenColors.y*coverage;
  float bg=channel.screenColors.w*(1.-fg);
  float opacity=fg+bg;
  generated=vec2(opacity>0.?(channel.screenColors.x*fg+channel.screenColors.z*bg)/opacity:0.,opacity);
 }
 float dst=quantizeByte(value);
 bool invert=channel.options.w!=0.;
 if(complement&&!invert)dst=255.-dst;
 float hardness=channel.options.z;
 float noise=quantizeByte(2.-abs(4.*dst/255.-2.)+.99*hardness);
 float delta=(quantizeByte(generated.x)-128.)*noise*quantizeByte(generated.y)/65025.;
 float combined=clamp(dst+sign(delta)*floor(abs(delta)),0.,255.);
 float result=hardness==1.?step(128.,combined):quantizeByte((combined/255.-hardness*.5)/(1.-hardness))/255.;
 return invert?result:1.-result;
}
vec4 halftone(vec4 pixel){
 vec3 rgb=pixel.a>0.?clamp(pixel.rgb/pixel.a,0.,1.):vec3(0.);
 if(u_halftoneMode==2.){
  rgb=vec3(halftoneValue(rgb.r,u_halftone[0],true),halftoneValue(rgb.g,u_halftone[1],true),
   halftoneValue(rgb.b,u_halftone[2],true));
  return vec4(rgb*pixel.a,pixel.a);
 }
 if(u_halftone[0].options.x==0.)return pixel;
 if(u_halftoneMode==1.){
  float alpha=halftoneValue(pixel.a,u_halftone[0],true);
  return vec4(rgb*alpha,alpha);
 }
 float coverage=halftoneValue(dot(rgb,vec3(.30,.59,.11)),u_halftone[0],false);
 return coloredMask(u_halftoneForeground,u_halftoneBackground,coverage)*pixel.a;
}
`
function halftoneGray([r,g,b]:readonly number[]):number{
 const linear=(byte:number)=>{const channel=byte/255;return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4}
 const gray=.2126*linear(r)+.7152*linear(g)+.0722*linear(b)
 return gray<=.0031308?12.92*gray:1.055*gray**(1/2.4)-.055
}
const nextFragment=(overlay=false)=>`precision highp float;uniform sampler2D u_source;uniform sampler2D u_previous;uniform vec2 u_sourceResolution;uniform vec2 u_previousResolution;uniform vec4 u_filter;uniform float u_sourceOver;uniform sampler2D u_nativeNoise;uniform vec4 u_noiseRect;uniform sampler2D u_gradientThreshold;uniform vec4 u_gradientRect;uniform float u_gradientSpread;uniform vec4 u_palettize;uniform float u_paletteAlphaIndex;uniform vec4 u_paletteOrdered;${FILTER_POINTWISE_GLSL}
${KRITA_COLOR_TRANSFORM_GLSL}
${overlay ? createBrushBlendGLSL() + FAST_OVERLAY_GLSL : ''}
${HALFTONE_GLSL}
vec3 paletteSearchColor(vec3 rgb){
 return u_palettize.y==0.?rgb:(alphaFilterLab(rgb)+vec3(0.,128.,128.))/vec3(100.,255.,255.);
}
vec4 palettize(vec4 pixel){
 if(u_palettize.x==0.)return pixel;
 vec4 bytes=vec4(0.);
 if(u_paletteOrdered.z!=0.||u_paletteOrdered.w!=0.){
  vec2 local=vec2(gl_FragCoord.x,u_sourceResolution.y-gl_FragCoord.y);
  bytes=texture2D(u_gradientThreshold,(local-u_gradientRect.xy)/u_gradientRect.zw);
 }
 float threshold=.5+(dot(bytes.rg,vec2(256.,1.))/257.-.5)*u_paletteOrdered.z;
 vec3 rgb=pixel.a>0.?clamp(pixel.rgb/pixel.a,0.,1.):vec3(0.);
 vec3 search=clamp(paletteSearchColor(rgb)+vec3((threshold-.5)*u_paletteOrdered.y),0.,1.);
 float bestDistance=1e10;
 float secondDistance=1e10;
 float bestColumn=.5/256.;
 float secondColumn=bestColumn;
 for(int i=0;i<256;i++){
  if(float(i)>=u_palettize.x)break;
  float column=(float(i)+.5)/256.;
  vec3 swatch=texture2D(u_nativeNoise,vec2(column,.25)).rgb;
  vec3 diff=paletteSearchColor(swatch)-search;
  float distance2=dot(diff,diff);
  if(distance2<bestDistance){
   secondDistance=bestDistance;
   secondColumn=bestColumn;
   bestDistance=distance2;
   bestColumn=column;
  }else if(distance2<secondDistance){
   secondDistance=distance2;
   secondColumn=column;
  }
 }
 if(u_paletteOrdered.x==1.&&u_palettize.x>1.){
  bool swap=bestColumn>secondColumn;
  float total=sqrt(bestDistance)+sqrt(secondDistance);
  float firstRatio=total>0.?sqrt(swap?secondDistance:bestDistance)/total:0.;
  if(swap!=(firstRatio>threshold))bestColumn=secondColumn;
 }
 vec3 selected=texture2D(u_nativeNoise,vec2(bestColumn,.25)).rgb;
 float alpha=pixel.a;
 if(u_palettize.z==0.)alpha=step(u_palettize.w,alpha);
 else if(u_palettize.z==1.){
  vec2 indexBytes=texture2D(u_nativeNoise,vec2(bestColumn,.75)).rg;
  float index=dot(floor(indexBytes*255.+.5),vec2(256.,1.));
  alpha=index==u_paletteAlphaIndex?0.:1.;
 }else if(u_palettize.z==3.){
  float alphaThreshold=.5+(dot(bytes.ba,vec2(256.,1.))/257.-.5)*u_paletteOrdered.w;
  alpha=step(alphaThreshold,alpha);
 }
 return vec4(selected*alpha,alpha);
}
void main(){vec2 pixel=vec2(gl_FragCoord.x,u_sourceResolution.y-gl_FragCoord.y);vec4 source=texture2D(u_source,gl_FragCoord.xy/u_sourceResolution);vec4 previous=texture2D(u_previous,vec2(pixel.x/u_previousResolution.x,1.-pixel.y/u_previousResolution.y));if(u_filter.w==13.){vec4 noise=texture2D(u_nativeNoise,(pixel-u_noiseRect.xy)/u_noiseRect.zw);gl_FragColor=mix(source+previous*(1.-source.a)*u_sourceOver,vec4(noise.rgb,1.),noise.a*u_noiseSettings.y);}else if(u_filter.w==8.||u_filter.w==9.)gl_FragColor=filterChannelExtrema(source,previous,u_sourceOver,u_filter.w);else {
 vec4 pixel=source+previous*(1.-source.a)*u_sourceOver;
 if(u_filter.w==20.||u_filter.w==21.){
  vec3 rgb=pixel.a>0.?clamp(pixel.rgb/pixel.a,0.,1.):vec3(0.);
  float intensity=dot(rgb,vec3(.30,.59,.11));
  float column=(intensity*255.+.5)/256.;
  vec4 mapped;
  if(u_filter.w==21.){
   vec2 local=vec2(gl_FragCoord.x,u_sourceResolution.y-gl_FragCoord.y);
   vec2 fractionBytes=texture2D(u_nativeNoise,vec2(column,5./6.)).rg;
   vec2 thresholdBytes=texture2D(u_gradientThreshold,(local-u_gradientRect.xy)/u_gradientRect.zw).rg;
   float fraction=dot(fractionBytes,vec2(256.,1.))/257.;
   float threshold=.5-u_gradientSpread*.5+dot(thresholdBytes,vec2(256.,1.))*u_gradientSpread/257.;
   mapped=texture2D(u_nativeNoise,vec2(column,fraction<threshold?1./6.:.5));
  }else mapped=texture2D(u_nativeNoise,vec2(column,.5));
  float alpha=min(pixel.a,mapped.a);
  gl_FragColor=vec4(mapped.rgb*alpha,alpha);
 }else if(u_filter.w==22.)gl_FragColor=palettize(pixel);
 else if(u_filter.w==23.)gl_FragColor=halftone(pixel);
 ${overlay ? 'else if(u_filter.w==24.)gl_FragColor=fastOverlay(pixel,u_filter.y);' : ''}
 else gl_FragColor=u_filter.w>=15.?kritaColorTransform(pixel,u_filter.w,u_filter.x):filterPointwise(pixel,u_filter);
}}`
type GradientMapDither=NonNullable<Extract<BrushFilter,{kind:'gradientMap'}>['dither']>
function writeThresholdPixels(result:Uint8Array,dither:GradientMapDither,x:number,y:number,width:number,height:number,channel:number) {
 const sample='seed' in dither
  ? coordinateGenerators([dither.seed],x,y,width,height)[0]
  : (column:number,row:number) => {
     const px=((x+column)%dither.width+dither.width)%dither.width
     const py=((y+row)%dither.height+dither.height)%dither.height
     return dither.values[py*dither.width+px]/510
    }
 for(let row=0;row<height;row++)for(let column=0;column<width;column++){
  const threshold=Math.round(sample(column,row)*65535)
  const offset=(row*width+column)*4+channel
  result[offset]=threshold>>8
  result[offset+1]=threshold&255
 }
}
const COPY=`precision highp float;uniform sampler2D u_current;uniform sampler2D u_next;uniform sampler2D u_mask;uniform vec2 u_resolution;uniform vec2 u_patchResolution;uniform float u_opacity;${FILTER_COMPOSITE192_GLSL}
void main(){vec2 pixel=gl_FragCoord.xy;vec2 local=vec2(pixel.x,u_resolution.y-pixel.y);vec2 patch=vec2(local.x/u_patchResolution.x,1.-local.y/u_patchResolution.y);vec4 current=texture2D(u_current,patch),next=texture2D(u_next,patch);float mask=texture2D(u_mask,pixel/u_resolution).a;gl_FragColor=filterSelection(current,next,clamp(mask*u_opacity,0.,1.),local);}`
export{CanonicalBeginBlocked as FilterSmudge147Blocked}from'./CanonicalBeginRuntime'
export interface FilterGaussian153Plan{readonly bounds:WorldRect;readonly needed:WorldRect;readonly update?:WorldRect;readonly sheet?:{width:number;height:number}|null;readonly side:number;readonly cpuPlanes?:2|3|4;readonly destinations:Array<{tile:PaintTarget;mask:AccumulationBuffer}>}
interface StoredTemporary{tile:PaintTarget;lease:CanonicalSourceLease}
export interface FilterSmudge147Request{readonly working:CanonicalSourceLease;readonly next:CanonicalSourceLease;readonly stages:readonly CanonicalSourceLease[];readonly spatial?:FilterGaussian153Plan;temporaryTiles():readonly PaintTarget[];temporary(tile:PaintTarget):AccumulationBuffer;assertCurrent():void;release():void}
/** Mutable T belongs only to this gesture scratch. Never retain/share it on a clone.
 * Restoring from a checkpoint must replay this capability from full BEGIN. */
export class FilterSmudge147State{
 smallTilesChunks=new SmallTilesChunks()
 acceptedRequests=0
 private live=true
 private readonly temporary=new Map<string,StoredTemporary>()
 private readonly claims:(()=>void)[]=[]
 readonly source:CanonicalBeginSource
 private readonly acquire:(w:number,h:number)=>CanonicalSourceLease
 private readonly claim:CanonicalSourceClaim
 constructor(source:CanonicalBeginSource,acquire:(w:number,h:number)=>CanonicalSourceLease,claim:CanonicalSourceClaim){this.source=source;this.acquire=acquire;this.claim=claim}
 prepareRequest(tiles:readonly PaintTarget[],spatial?:FilterGaussian153Plan):{kind:'ready';request:FilterSmudge147Request}|CanonicalBeginNotReady{
  this.assertCurrent();const distinct=new Map<string,PaintTarget>();let maxW=0,maxH=0,bytes=0
  for(const tile of tiles){const{width,height}=tile.buffer;if(![width,height].every(n=>Number.isSafeInteger(n)&&n>0)||![tile.originX,tile.originY].every(Number.isFinite))throw Error('Invalid Filter147 tile');const k=key(tile);if(distinct.has(k))throw Error('Duplicate Filter147 tile');distinct.set(k,tile);maxW=Math.max(maxW,width);maxH=Math.max(maxH,height);if(!this.temporary.has(k))bytes+=width*height*4}
  if(!tiles.length)throw Error('Filter147 empty request has no resources')
  // Existing projection sampler has one square world/pixel extent.
  maxW=maxH=spatial?.side??Math.max(maxW,maxH)
  if(spatial&&(!Number.isSafeInteger(maxW)||maxW<1))throw Error('Invalid Gaussian153 patch')
  const transientBytes=(spatial?4+(spatial.cpuPlanes??0):2)*maxW*maxH*4;if(!Number.isSafeInteger(bytes+transientBytes))throw Error('Filter147 byte overflow')
  const persistent=bytes?this.claim(bytes):()=>{};if(typeof persistent!=='function')return persistent
  let transientClaim:ReturnType<CanonicalSourceClaim>
  try{transientClaim=this.claim(transientBytes)}catch(error){try{persistent()}catch{/* Preserve the resource admission failure. */}throw error}
  if(typeof transientClaim!=='function'){persistent();return transientClaim}
  const fresh:StoredTemporary[]=[],transient:CanonicalSourceLease[]=[];let published=false,failed=false
  try{
   for(const[k,tile]of distinct){if(this.temporary.has(k))continue;const lease=this.acquire(tile.buffer.width,tile.buffer.height);fresh.push({tile,lease});lease.assertCurrent();if(lease.buffer===tile.buffer||lease.buffer.texture===tile.buffer.texture||lease.buffer.width!==tile.buffer.width||lease.buffer.height!==tile.buffer.height)throw Error('Filter147 temporary aliases destination');lease.buffer.clear()}
   for(let n=0;n<(spatial?4:2);n++){const lease=this.acquire(maxW,maxH);transient.push(lease);lease.assertCurrent();if(lease.buffer.width!==maxW||lease.buffer.height!==maxH)throw Error('Filter147 staging dimensions mismatch')}
   const all=[...this.temporary.values()].map(x=>x.lease).concat(fresh.map(x=>x.lease),transient);if(new Set(all.map(x=>x.buffer.texture)).size!==all.length)throw Error('Filter147 staging aliases')
   this.assertCurrent();for(const entry of fresh)this.temporary.set(key(entry.tile),entry)
   if(bytes)this.claims.push(persistent);published=true;let released=false
   const request:FilterSmudge147Request={working:transient[0],next:transient[1],stages:transient,spatial,temporaryTiles:()=>[...this.temporary.values()].map(entry=>({...entry.tile,buffer:entry.lease.buffer})),temporary:tile=>{const entry=this.temporary.get(key(tile));if(!entry)throw Error('Unplanned Filter147 tile');entry.lease.assertCurrent();return entry.lease.buffer},assertCurrent:()=>{if(released)throw Error('Filter147 request released');this.assertCurrent();for(const lease of transient)lease.assertCurrent()},release:()=>{if(released)return;released=true;let error:unknown,failed=false;for(const release of[...transient.map(lease=>()=>lease.release()),transientClaim])try{release()}catch(e){if(!failed){failed=true;error=e}}if(failed)throw error}}
   return{kind:'ready',request}
  }catch(error){failed=true;throw error}finally{if(!published){let first:unknown,cleanupFailed=false;for(const lease of[...fresh.map(x=>x.lease),...transient])try{lease.release()}catch(e){if(!cleanupFailed){cleanupFailed=true;first=e}}for(const release of[persistent,transientClaim])try{release()}catch(e){if(!cleanupFailed){cleanupFailed=true;first=e}}if(!failed&&cleanupFailed)throw first}}
 }
 assertCurrent():void{if(!this.live)throw Error('Filter147 gesture retired');this.source.assertCurrent();for(const entry of this.temporary.values())entry.lease.assertCurrent()}
 release():void{if(!this.live)return;this.live=false;let failed=false,primary:unknown;const attempt=(f:()=>void)=>{try{f()}catch(e){if(!failed){failed=true;primary=e}}};for(const entry of this.temporary.values())attempt(()=>entry.lease.release());this.temporary.clear();for(const release of this.claims)attempt(release);this.claims.length=0;attempt(()=>this.source.release());if(failed)throw primary}
}
/** One pointwise request; S immutable, T unmasked persistent, D current.
 * Geometry/recovery/mask acceptance belongs to the existing BBP owner. */
export class FilterSmudge147Pass{
 private gaussian?:FilterGaussian153Pass
 private readonly moduloTables=new Map<PixelModuloMode,WebGLTexture>()
 private filterLookup?:WebGLTexture
 private gradientThreshold?:WebGLTexture
 private next?:WebGLProgram;private overlayNext?:WebGLProgram;private copy?:WebGLProgram;private geometry?:WebGLBuffer
 private readonly sampler:CanvasProjectionSampler
 private readonly gl:WebGLRenderingContext
 constructor(gl:WebGLRenderingContext){this.gl=gl;this.sampler=new CanvasProjectionSampler(gl,()=>this.geometry!)}
 prepare(brush?:BrushDescriptor,validated192=false):void{this.geometry??=createFullscreenQuad(this.gl);this.next??=createProgram(this.gl,VERT,nextFragment());if(brush?.filter?.kind==='fastColorOverlay')this.prepareOverlay(brush.filter.blend);if(brush&&usesNativeFilterMask(brush)&&brush.filter&&'composite' in brush.filter)this.prepareModulo(brush.filter.composite);this.copy??=createProgram(this.gl,VERT,COPY);this.sampler.prepare();(this.gaussian??=new FilterGaussian153Pass(this.gl,this.moduloTables)).prepare();if((brush?.filter?.kind==='gaussian'||brush?.filter?.kind==='unsharp')&&Math.max(brush.filter.radiusX,brush.filter.radiusY)>19)this.gaussian!.prepareWideBlur();if(isEdgeFilter(brush?.filter))this.gaussian!.prepareEdgeFilter(brush.filter);if(isPaintedBlur(brush?.filter))this.gaussian!.preparePaintedBlur();if(brush?.filter?.kind==='nativeBlur')this.gaussian!.prepareNativeBlur();if(brush?.filter?.kind==='hardBlur')this.gaussian!.prepareHardBlur();if(unsharpFilter(brush,validated192))this.gaussian!.prepareUnsharp159()}
 private prepareOverlay(blend: string): void {
  this.overlayNext ??= createProgram(this.gl,VERT,nextFragment(true))
  this.prepareModulo(blend)
 }
 private prepareModulo(blend: string): void {
  if (isPixelModuloMode(blend) && !this.moduloTables.has(blend)) {
   this.moduloTables.set(blend,createModuloTexture(this.gl,blend))
  }
 }
 assertPrepared(brush?:BrushDescriptor,validated192=false):void{if(!this.geometry||!this.next||!this.copy||brush?.filter?.kind==='fastColorOverlay'&&!this.overlayNext)throw Error('Filter147 programs are not prepared');if(unsharpFilter(brush,validated192)){if(!this.gaussian)throw Error('Spatial programs missing');this.gaussian.assertUnsharp159Prepared()}}
 forget():void{this.moduloTables.clear();this.filterLookup=undefined;this.gradientThreshold=undefined;this.geometry=undefined;this.next=undefined;this.overlayNext=undefined;this.copy=undefined;this.sampler.forget();this.gaussian?.forget()}
 destroy():void{for(const texture of this.moduloTables.values())this.gl.deleteTexture(texture);if(this.gradientThreshold)this.gl.deleteTexture(this.gradientThreshold);if(this.filterLookup)this.gl.deleteTexture(this.filterLookup);if(this.geometry)this.gl.deleteBuffer(this.geometry);if(this.next)this.gl.deleteProgram(this.next);if(this.overlayNext)this.gl.deleteProgram(this.overlayNext);if(this.copy)this.gl.deleteProgram(this.copy);this.sampler.destroy();this.gaussian?.destroy();this.forget()}
 private draw(program:WebGLProgram,target:AccumulationBuffer,rect:WorldRect):void{const gl=this.gl;gl.useProgram(program);gl.uniform2f(gl.getUniformLocation(program,'u_resolution'),target.width,target.height);gl.uniform4f(gl.getUniformLocation(program,'u_rect'),rect.minX,rect.minY,rect.maxX-rect.minX,rect.maxY-rect.minY);gl.bindBuffer(gl.ARRAY_BUFFER,this.geometry!);const at=gl.getAttribLocation(program,'a_position');gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0);try{gl.drawArrays(gl.TRIANGLES,0,6)}finally{gl.disableVertexAttribArray(at)}}
 paint(brush:BrushDescriptor,state:FilterSmudge147State,request:FilterSmudge147Request,tile:PaintTarget,bounds:WorldRect,mask:AccumulationBuffer,opacity:number,validated192=false,noiseSeeds?:readonly number[],painterOpacity=1,dissolveSeed?:number):void{
  if(!(validated192&&usesNativeFilterMask(brush))&&!hasFilterSmudge147Scope(brush))throw Error('Invalid Filter147 scope');this.assertPrepared(brush,validated192);request.assertCurrent();if(!Number.isFinite(opacity)||opacity<0||opacity>1)throw Error('Invalid Filter147 opacity')
  if(spatialFilter(brush,validated192)){if(!request.spatial)throw Error('Gaussian153 request plan missing');request.spatial.destinations.push({tile,mask});return}
  const filter=brush.filter as Exclude<BrushFilter,{version:1}>,gl=this.gl,working=request.working.buffer,next=request.next.buffer,previous=request.temporary(tile)
  if(new Set([working.texture,next.texture,previous.texture,tile.buffer.texture,mask.texture]).size!==5)throw Error('Filter147 sampled target alias')
  const left=Math.max(0,Math.floor(bounds.minX-tile.originX)),top=Math.max(0,Math.floor(bounds.minY-tile.originY)),right=Math.min(tile.buffer.width,Math.ceil(bounds.maxX-tile.originX)),bottom=Math.min(tile.buffer.height,Math.ceil(bounds.maxY-tile.originY));if(right<=left||bottom<=top)return
  const world={minX:tile.originX,minY:tile.originY,maxX:tile.originX+working.width,maxY:tile.originY+working.height}
  this.sampler.gather(working,world,[{opacity:1,buffer:{resolveVisible:r=>[...state.source.resolveForRead(r)]}}])
  const pointProgram=(filter.kind==='fastColorOverlay'?this.overlayNext:this.next)!
  next.beginReplaceDraw();try{gl.useProgram(pointProgram);for(const[unit,texture,name]of[[0,working.texture,'u_source'],[1,previous.texture,'u_previous']]as const){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(gl.getUniformLocation(pointProgram,name),unit)}gl.uniform1f(gl.getUniformLocation(pointProgram,'u_sourceOver'),filterSourceOver192(brush));gl.uniform2f(gl.getUniformLocation(pointProgram,'u_sourceResolution'),working.width,working.height);gl.uniform2f(gl.getUniformLocation(pointProgram,'u_previousResolution'),previous.width,previous.height);gl.uniform1i(gl.getUniformLocation(pointProgram,'u_nativeNoise'),0);gl.uniform1i(gl.getUniformLocation(pointProgram,'u_gradientThreshold'),0);
  const dissolve=filter.kind==='fastColorOverlay'&&filter.blend==='dissolve'
  if(dissolve||filter.kind==='noise'&&filter.version===280){
    if(!noiseSeeds)throw Error('Missing Noise request seeds')
    const w=right-left,h=bottom-top
    const x=tile.originX+left,y=tile.originY+top
    const pixels=dissolve ? dissolveRectangle(noiseSeeds,x,y,w,h)
      : filter.kind==='noise' ? noiseRectangle(noiseSeeds,filter.level,filter.grayscale,x,y,w,h) : null
    if(!pixels)throw Error('Missing random Filter configuration')
    this.filterLookup??=gl.createTexture()??undefined
    if(!this.filterLookup)throw Error('Noise texture allocation failed')
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.filterLookup)
    for(const pname of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,pname,gl.NEAREST)
    for(const pname of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,pname,gl.CLAMP_TO_EDGE)
    const alignment=gl.getParameter(gl.UNPACK_ALIGNMENT) as number,flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0)
    try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels)}
    finally{gl.pixelStorei(gl.UNPACK_ALIGNMENT,alignment);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,Number(flip))}
    gl.uniform1i(gl.getUniformLocation(pointProgram,'u_nativeNoise'),2);gl.uniform4f(gl.getUniformLocation(pointProgram,'u_noiseRect'),left,top,w,h)
  }
  if(filter.kind==='noise'){
   if(filter.version!==280)gl.uniform4f(gl.getUniformLocation(pointProgram,'u_noiseSeeds'),...filter.seeds.map(v=>v%4093) as [number,number,number,number])
   gl.uniform4f(gl.getUniformLocation(pointProgram,'u_noiseSettings'),filter.level/100,Math.floor(255*filter.opacity/100)/255,filter.grayscale?1:0,0)
   gl.uniform2f(gl.getUniformLocation(pointProgram,'u_noiseWorldOrigin'),tile.originX,tile.originY)
   gl.uniform2f(gl.getUniformLocation(pointProgram,'u_noiseResolution'),working.width,working.height)
  }
  if(filter.kind==='colorBalance'){
   gl.uniform3f(gl.getUniformLocation(pointProgram,'u_balanceShadows'),...filter.shadows)
   gl.uniform3f(gl.getUniformLocation(pointProgram,'u_balanceMidtones'),...filter.midtones)
   gl.uniform3f(gl.getUniformLocation(pointProgram,'u_balanceHighlights'),...filter.highlights)
  }
  if (filter.kind === 'ascCDL') {
   const {slope,offset,power}=filter
   gl.uniform3f(gl.getUniformLocation(pointProgram,'u_colorSlope'),slope[0]/255,slope[1]/255,slope[2]/255)
   gl.uniform3f(gl.getUniformLocation(pointProgram,'u_colorOffset'),offset[0]/255,offset[1]/255,offset[2]/255)
   gl.uniform3f(gl.getUniformLocation(pointProgram,'u_colorPower'),power[0]/255,power[1]/255,power[2]/255)
  } else if (filter.kind === 'colorToAlpha') {
   const [r,g,b]=filter.target
   gl.uniform3f(gl.getUniformLocation(pointProgram,'u_alphaTarget'),r/255,g/255,b/255)
   gl.uniform1f(gl.getUniformLocation(pointProgram,'u_alphaTargetVisible'),filter.targetVisible?1:0)
  }
  if(filter.kind==='hsvAdjustment'){
   gl.uniform3f(gl.getUniformLocation(pointProgram,'u_hsvAdjust'),filter.hue,filter.saturation/100,filter.value/100)
   gl.uniform3f(gl.getUniformLocation(pointProgram,'u_hsvMode'),filter.model,filter.colorize?1:0,filter.legacy?1:0)
  }
  if(filter.kind==='halftone'){
   const uniform=(name:string)=>gl.getUniformLocation(pointProgram,name)
   const color=(name:string,[r,g,b,a]:readonly number[])=>gl.uniform4f(uniform(name),r/255,g/255,b/255,a/255)
   color('u_halftoneForeground',filter.foreground)
   color('u_halftoneBackground',filter.background)
   gl.uniform1f(uniform('u_halftoneMode'),filter.channels?2:Number(filter.alpha))
   gl.uniform2f(uniform('u_halftoneOrigin'),tile.originX,tile.originY)
   const channels=filter.channels??[filter]
   const generatorWidth=Math.ceil(bounds.maxX)-Math.floor(bounds.minX)
   const generatorHeight=Math.ceil(bounds.maxY)-Math.floor(bounds.minY)
   const multigrids=channels.map(channel=>channel.multigrid
    ?halftoneMultigrid(channel.multigrid,generatorWidth,generatorHeight,halftoneGray):undefined)
   const regionX=tile.originX+left,regionY=tile.originY+top,regionWidth=right-left,regionHeight=bottom-top
   const expressions=channels.map(channel=>channel.seexpr
    ?renderKSeExpr(channel.seexpr,regionX,regionY,regionWidth,regionHeight,tile.buffer.width,tile.buffer.height):undefined)
   const sources=channels.map((channel,index)=>expressions[index]??multigrids[index]??channel.pattern??channel.screen?.template??
    (channel.gradient?{width:256,height:1,values:channel.gradient.rgba}:
     channel.simplex?{width:256,height:1,values:channel.simplex.permutation}:undefined))
   const atlasWidth=Math.max(...sources.map(source=>source?.width??0))
   const atlasHeight=sources.reduce((height,source)=>height+(source?.height??0),0)
   const atlas=atlasHeight?new Uint8Array(atlasWidth*atlasHeight*4):undefined
   let row=0
   channels.forEach((channel,index)=>{
    const field=(name:string)=>uniform(`u_halftone[${index}].${name}`)
    const {pattern,screen,gradient,simplex}=channel
    const multigrid=multigrids[index],expression=expressions[index]
    const template=screen?.template
    const generator=template?(template.aligned?5:4):pattern?3:screen?2:gradient?6:simplex?7:multigrid?8:expression?9:1
    gl.uniform4f(field('options'),channel.enabled?generator:0,screen?.shape??gradient?.shape??0,channel.hardness,Number(channel.invert))
    gl.uniform2f(field('solid'),halftoneGray(channel.solid),channel.seexpr===undefined?channel.solid[3]/255:0)
    if(screen){
     const [a,b,c,d,x,y]=screen.matrix
     gl.uniform4f(field('matrix'),a,b,c,d)
     gl.uniform2f(field('translation'),x,y)
     gl.uniform4f(field('screen'),screen.interpolation,Number(screen.equalize),screen.brightness,screen.contrast)
     gl.uniform1f(field('screenInvert'),Number(screen.invert))
     gl.uniform4f(field('screenColors'),halftoneGray(screen.foreground),screen.foreground[3]/255,
      halftoneGray(screen.background),screen.background[3]/255)
    }
    if(pattern&&atlas){
     const [a,b,c,d,x,y]=pattern.matrix
     gl.uniform4f(field('matrix'),a,b,c,d)
     gl.uniform2f(field('translation'),x,y)
     const [wx,wy]=pattern.denominator??[0,0]
     gl.uniform2f(field('patternDenominator'),wx,wy)
    }
    if(gradient){
     // The physical tile dimensions are shared by all tiles in a layer. On
     // infinite canvases they provide a stable extent for Krita percent units.
     const {width,height}=tile.buffer
     const units=[1,width/100,height/100,Math.max(width,height)/100,Math.min(width,height)/100]
     const pixels=([value,unit]:readonly number[])=>value*units[unit]
     const [x,y]=gradient.start.map(pixels)
     let endX:number,endY:number
     if(gradient.polar){
      const distance=pixels(gradient.end[0])
      const angle=gradient.end[1][0]
      endX=x+distance*Math.cos(angle)
      endY=y-distance*Math.sin(angle)
     }else{
      endX=pixels(gradient.end[0])+(gradient.relative[0]?x:0)
      endY=pixels(gradient.end[1])+(gradient.relative[1]?y:0)
     }
     gl.uniform4f(field('matrix'),x,y,endX,endY)
     gl.uniform2f(field('translation'),width,height)
     gl.uniform4f(field('screen'),gradient.repeat,Number(gradient.reverse),gradient.antialias,Number(gradient.dither))
    }
    if(simplex){
     gl.uniform4f(field('matrix'),simplex.frequency*simplex.ratioX,simplex.frequency*simplex.ratioY,Number(simplex.looping),0)
     gl.uniform2f(field('translation'),tile.buffer.width,tile.buffer.height)
    }
    if(multigrid){
     // Krita Multigrid ignores the requested top-left.
     gl.uniform4f(field('matrix'),0,0,0,0)
     gl.uniform2f(field('translation'),generatorWidth,generatorHeight)
    }
    if(expression){
     gl.uniform4f(field('matrix'),regionX,regionY,0,0)
     gl.uniform2f(field('translation'),regionWidth,regionHeight)
    }
    if(template){
     gl.uniform4f(field('templateForward'),...template.forward)
     gl.uniform4f(field('templateCellsOrigin'),...template.cells,...template.origin)
    }
    const source=sources[index]
    if(source&&atlas){
     gl.uniform3f(field('patternRect'),source.width,source.height,row)
     for(let y=0;y<source.height;y++){
      for(let x=0;x<source.width;x++){
       const pixel=y*source.width+x
       const target=4*((row+y)*atlasWidth+x)
       if(pattern){
        atlas[target]=pattern.values[pixel*2]
        atlas[target+1]=pattern.values[pixel*2+1]
       }else if(gradient){
        const offset=pixel*4
        const gray=Math.round(halftoneGray(gradient.rgba.slice(offset,offset+3))*65535)
        atlas[target]=gray>>>8
        atlas[target+1]=gray&255
        atlas[target+2]=gradient.rgba[offset+3]
       }else if(simplex){
        atlas[target]=simplex.permutation[pixel]
       }else if(expression){
        atlas[target]=expression.values[pixel]
        atlas[target+1]=255
       }else if(multigrid){
        atlas[target]=multigrid.pixels[pixel*4]
        atlas[target+1]=multigrid.pixels[pixel*4+3]
       }else if(template){
        const rank=template.values[pixel]
        atlas[target]=rank>>>8
        atlas[target+1]=rank&255
       }
      }
     }
     row+=source.height
    }
   })
   if(atlas){
    this.filterLookup??=gl.createTexture()??undefined
    if(!this.filterLookup)throw Error('Halftone pattern texture allocation failed')
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.filterLookup)
    for(const pname of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,pname,gl.NEAREST)
    for(const pname of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,pname,gl.CLAMP_TO_EDGE)
    const alignment=gl.getParameter(gl.UNPACK_ALIGNMENT) as number,flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0)
    try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,atlasWidth,atlasHeight,0,gl.RGBA,gl.UNSIGNED_BYTE,atlas)}
    finally{gl.pixelStorei(gl.UNPACK_ALIGNMENT,alignment);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,Number(flip))}
    gl.uniform1i(uniform('u_nativeNoise'),2)
    gl.uniform2f(uniform('u_halftoneAtlasSize'),atlasWidth,atlasHeight)
   }
  }
  const colorDither=filter.kind==='gradientMap'?filter.dither:filter.kind==='palettize'?filter.ordered?.color:undefined
  const alphaDither=filter.kind==='palettize'?filter.ordered?.alpha:undefined
  if(colorDither||alphaDither){
   this.gradientThreshold ??= gl.createTexture() ?? undefined
   if(!this.gradientThreshold)throw Error('Filter threshold texture allocation failed')
   gl.activeTexture(gl.TEXTURE3)
   gl.bindTexture(gl.TEXTURE_2D,this.gradientThreshold)
   for(const setting of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,setting,gl.NEAREST)
   for(const setting of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,setting,gl.CLAMP_TO_EDGE)
   const width=right-left,height=bottom-top
   const x=tile.originX+left,y=tile.originY+top
   const pixels=new Uint8Array(width*height*4)
   if(colorDither)writeThresholdPixels(pixels,colorDither,x,y,width,height,0)
   if(alphaDither)writeThresholdPixels(pixels,alphaDither,x,y,width,height,2)
   const flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0)
   try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels)}
   finally{gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,Number(flip))}
   gl.uniform1i(gl.getUniformLocation(pointProgram,'u_gradientThreshold'),3)
   gl.uniform4f(gl.getUniformLocation(pointProgram,'u_gradientRect'),left,top,width,height)
   gl.uniform1f(gl.getUniformLocation(pointProgram,'u_gradientSpread'),colorDither?.spread??0)
  }
  if (filter.kind === 'palettize') {
   const bytes=new Uint8Array(256*2*4)
   filter.colors.forEach(([r,g,b,index],i)=>{
    bytes.set([r,g,b,255],i*4)
    bytes.set([index>>8,index&255,0,255],(256+i)*4)
   })
   this.filterLookup ??= gl.createTexture() ?? undefined
   if (!this.filterLookup) throw Error('Palettize texture allocation failed')
   gl.activeTexture(gl.TEXTURE2)
   gl.bindTexture(gl.TEXTURE_2D,this.filterLookup)
   for (const setting of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,setting,gl.NEAREST)
   for (const setting of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,setting,gl.CLAMP_TO_EDGE)
   const flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0)
   try { gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,2,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes) }
   finally { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,Number(flip)) }
   gl.uniform1i(gl.getUniformLocation(pointProgram,'u_nativeNoise'),2)
   gl.uniform4f(gl.getUniformLocation(pointProgram,'u_palettize'),filter.colors.length,Number(filter.lab),filter.alphaMode,filter.alphaClip)
   gl.uniform1f(gl.getUniformLocation(pointProgram,'u_paletteAlphaIndex'),filter.alphaIndex)
   const ordered=filter.ordered
   gl.uniform4f(gl.getUniformLocation(pointProgram,'u_paletteOrdered'),ordered?.mode??0,
    ordered?.mode===0?ordered.scale:0,colorDither?.spread??0,alphaDither?.spread??0)
  }
  if (filter.kind === 'gradientMap') {
   this.filterLookup ??= gl.createTexture() ?? undefined
   if (!this.filterLookup) throw Error('Gradient Map texture allocation failed')
   gl.activeTexture(gl.TEXTURE2)
   gl.bindTexture(gl.TEXTURE_2D,this.filterLookup)
   for (const setting of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,setting,filter.nearest ? gl.NEAREST : gl.LINEAR)
   for (const setting of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,setting,gl.CLAMP_TO_EDGE)
   const dither=filter.dither
   const flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0)
   try {
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,dither?3:1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(filter.rgba))
   } finally { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,Number(flip)) }
   gl.uniform1i(gl.getUniformLocation(pointProgram,'u_nativeNoise'),2)
  }
  if (filter.kind === 'channelCurves') {
   const bytes = new Uint8Array(256 * 8 * 4)
   filter.rows.forEach((row,channel) => row?.forEach((value,index) => {
    const offset = (channel * 256 + index) * 4
    bytes[offset] = value >> 8
    bytes[offset + 1] = value & 255
    bytes[offset + 2] = filter.drivers[channel]
    bytes[offset + 3] = 255
   }))
   this.filterLookup ??= gl.createTexture() ?? undefined
   if (!this.filterLookup) throw Error('Channel curves texture allocation failed')
   gl.activeTexture(gl.TEXTURE2)
   gl.bindTexture(gl.TEXTURE_2D,this.filterLookup)
   for (const setting of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,setting,gl.NEAREST)
   for (const setting of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,setting,gl.CLAMP_TO_EDGE)
   const flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0)
   try { gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,8,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes) }
   finally { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,Number(flip)) }
   gl.uniform1i(gl.getUniformLocation(pointProgram,'u_nativeNoise'),2)
  }
  if (filter.kind === 'levels') {
   const points = filter.curves.flatMap(([black,white,,outputBlack,outputWhite]) => [black,white,outputBlack,outputWhite])
   const gamma = filter.curves.map(curve => curve[2])
   gl.uniform4fv(gl.getUniformLocation(pointProgram,'u_levelsPoints[0]'),points)
   gl.uniform4fv(gl.getUniformLocation(pointProgram,'u_levelsGamma[0]'),gamma)
  }
  if (filter.kind === 'dodgeBurn') {
   gl.uniform3f(gl.getUniformLocation(pointProgram,'u_dodgeBurn'),filter.exposure,filter.tone,filter.burn?1:0)
  }
  if(filter.kind==='fastColorOverlay'){
   const [r,g,b,a]=filter.color
   gl.uniform4f(gl.getUniformLocation(pointProgram,'u_fastOverlayColor'),r/255,g/255,b/255,a/255)
   gl.uniform1f(gl.getUniformLocation(pointProgram,'u_fastOverlayOpacity'),Math.round(filter.opacity*255/100)/255)
   if (isPixelModuloMode(filter.blend)) {
    const table=this.moduloTables.get(filter.blend)
    if (!table) throw Error('Fast Color Overlay modulo table is not prepared')
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D,table)
    gl.uniform1i(gl.getUniformLocation(pointProgram,'u_fastOverlayModulo'),2)
   }
  }
  gl.uniform4f(gl.getUniformLocation(pointProgram,'u_filter'),(filter.kind==='threshold'||filter.kind==='colorToAlpha')?filter.threshold:filter.kind==='channelCurves'?(filter.relative?1:0):filter.kind==='posterize'?filter.steps:filter.kind==='desaturate'?filter.type:filter.kind==='hsvSaturation'?filter.amount:filter.kind==='colorBalance'&&filter.preserveLuminosity?1:0,filter.kind==='fastColorOverlay'?(dissolve?-2:rgbBlendCode(filter.blend)):0,0,filter.kind==='fastColorOverlay'?24:filter.kind==='halftone'?23:filter.kind==='palettize'?22:filter.kind==='gradientMap'?(filter.dither?21:20):filter.kind==='channelCurves'?19:filter.kind==='levels'?18:filter.kind==='dodgeBurn'?17:filter.kind==='ascCDL'?15:filter.kind==='colorToAlpha'?16:filter.kind==='hsvAdjustment'?14:filter.kind==='normalize'?12:filter.kind==='threshold'?11:filter.kind==='resetTransparent'?10:filter.kind==='maximize'?8:filter.kind==='minimize'?9:filter.kind==='noise'?(filter.version===280?13:7):filter.kind==='hsvSaturation'?6:filter.kind==='colorBalance'?5:filter.kind==='posterize'?4:filter.kind==='desaturate'?3:2);this.draw(pointProgram,next,{minX:left,minY:top,maxX:right,maxY:bottom})}finally{next.endDraw()}
  request.assertCurrent();tile.buffer.copyRegionInto(working,0,0,0,working.height-tile.buffer.height,tile.buffer.width,tile.buffer.height)
  next.copyRegionInto(previous,left,next.height-bottom,left,previous.height-bottom,right-left,bottom-top)
  tile.buffer.beginReplaceDraw();try{gl.useProgram(this.copy!);for(const[unit,texture,name]of[[0,working.texture,'u_current'],[1,next.texture,'u_next'],[2,mask.texture,'u_mask']]as const){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(gl.getUniformLocation(this.copy!,name),unit)}gl.uniform2f(gl.getUniformLocation(this.copy!,'u_patchResolution'),working.width,working.height);bindFilterComposite192(gl,this.copy!,brush,this.moduloTables,painterOpacity,dissolveSeed===undefined?undefined:{seed:dissolveSeed,originX:tile.originX,originY:tile.originY});gl.uniform1f(gl.getUniformLocation(this.copy!,'u_opacity'),opacity);this.draw(this.copy!,tile.buffer,{minX:left,minY:top,maxX:right,maxY:bottom})}finally{tile.buffer.endDraw()}
 }
 finishSpatial(brush:BrushDescriptor,state:FilterSmudge147State,request:FilterSmudge147Request,validated192=false,seeds?:readonly number[],painterOpacity=1,dissolveSeed?:number):void{if(spatialFilter(brush,validated192)){if(!this.gaussian)throw Error('Gaussian153 programs not prepared');this.gaussian.paint(brush,state,request,validated192,seeds,painterOpacity,dissolveSeed)}}

}
