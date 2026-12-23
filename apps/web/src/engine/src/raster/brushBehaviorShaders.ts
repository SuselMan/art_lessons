import {KRITA_HSY254_GLSL} from './kritaHsy254'
import {KRITA_HSL253_GLSL} from './kritaHsl253'
import {KRITA_HSI252_GLSL} from './kritaHsi252'
import {KRITA_HSV251_GLSL} from './kritaHsv251'
import {KRITA_HARD_MIX_GLSL} from './kritaHardMix'
import {PIXEL_FILTERED_GRADIENT_GLSL} from '../presets/pixelFilteredGradient'
import {GIH_FRAME_SAMPLING_GLSL} from './gihFrameGeometry'
import {PIXEL_ORIGINAL_RGBA_GLSL} from '../presets/pixelOriginalRgba'
import {BRUSH_AUTO_RECTANGLE_GLSL} from './autoRectangle'
import {BRUSH_AUTO_MASK_NOISE_GLSL} from './autoMaskNoise'
import {TEXTURE_ALPHA_EXTENDED_GLSL} from './textureAlphaModes'
import {BRUSH_AUTO_SPIKES_GLSL} from './autoSpikes'
import {BRUSH_RADIAL_SOFTNESS_GLSL} from './radialSoftness'
import { BRUSH_RADIAL_CURVE_GLSL } from './radialCurve'
import { integerImageSamplingGLSL } from './integerImageSampling'
import { BRUSH_PROCEDURAL_GLSL } from './brushProcedural'
import { BRUSH_GAUSSIAN_GLSL } from './gaussianTip'
import { BRUSH_TIP_PACKING_GLSL } from '../presets/brushMaterialPacking'
import { BRUSH_ALPHA_THRESHOLD_GLSL } from '../presets/brushAlphaThreshold'
/** Shared separable blend equations; used by grain, dual tips and final paint. */
export const BRUSH_BLEND_GLSL = `
vec3 brushLinear(vec3 c) { return mix(c/12.92,pow(max((c+0.055)/1.055,vec3(0.0)),vec3(2.4)),step(vec3(0.04045),c)); }
vec3 brushEncoded(vec3 c) { c=max(c,vec3(0.0));return mix(c*12.92,1.055*pow(c,vec3(1.0/2.4))-0.055,step(vec3(0.0031308),c)); }
float brushKritaHsyLight(vec3 v) { return dot(v,vec3(0.299,0.587,0.114)); }
float brushLum(vec3 v) { return dot(v,vec3(0.3,0.59,0.11)); }
float brushSat(vec3 v) { return max(v.r,max(v.g,v.b))-min(v.r,min(v.g,v.b)); }
vec3 brushSetLum(vec3 v, float lum) {
 v+=lum-brushLum(v);
 float l=brushLum(v), mn=min(v.r,min(v.g,v.b)), mx=max(v.r,max(v.g,v.b));
 if(mn<0.0) v=vec3(l)+(v-vec3(l))*l/max(l-mn,0.00001);
 if(mx>1.0) v=vec3(l)+(v-vec3(l))*(1.0-l)/max(mx-l,0.00001);
 return clamp(v,0.0,1.0);
}
vec3 brushSetSat(vec3 v,float sat) {
 float mn=min(v.r,min(v.g,v.b)), mx=max(v.r,max(v.g,v.b));
 return (v-vec3(mn))*sat/max(mx-mn,0.00001);
}
float brushSoft(float b,float s) {
 float d=b<=0.25 ? ((16.0*b-12.0)*b+4.0)*b : sqrt(b);
 return s<=0.5 ? b-(1.0-2.0*s)*b*(1.0-b) : b+(2.0*s-1.0)*(d-b);
}


// Krita checks a black destination first, including the 0/0 case.
float brushDivide(float dst, float src) {
 if (dst <= 0.0) return 0.0;
 if (src <= dst) return 1.0;
 return dst / src;
}
vec3 brushBlend(vec3 b, vec3 s, float mode) {
  if (mode < 0.5) return s;
  if (mode < 1.5) return b*s;
  if (mode < 2.5) return b+s-b*s;
  if (mode < 3.5) return mix(2.0*b*s,1.0-2.0*(1.0-b)*(1.0-s),step(vec3(0.5),b));
  if (mode < 4.5) return min(b,s);
  if (mode < 5.5) return max(b,s);
  if (mode < 6.5) return 1.0-min(vec3(1.0),(1.0-b)/max(s,vec3(0.00392157)));
  if (mode < 7.5) return max(vec3(0.0),b+s-1.0);
  if (mode < 8.5) return min(vec3(1.0),b/max(1.0-s,vec3(0.00392157)));
  if (mode < 9.5) return min(vec3(1.0),b+s);
  if (mode < 10.5) return max(vec3(0.0),b-s);
  if (mode < 11.5) return abs(b-s);
  if (mode < 12.5) return b+s-2.0*b*s;
  if (mode < 13.5) return vec3(brushSoft(b.r,s.r),brushSoft(b.g,s.g),brushSoft(b.b,s.b));
  if (mode < 14.5) return mix(2.0*b*s,1.0-2.0*(1.0-b)*(1.0-s),step(vec3(0.5),s));
  if (mode < 15.5) return vec3(brushDivide(b.r,s.r),brushDivide(b.g,s.g),brushDivide(b.b,s.b));
  if (mode < 16.5) return clamp(b+2.0*s-1.0,0.0,1.0);
  vec3 vivid=mix(1.0-min(vec3(1.0),(1.0-b)/max(2.0*s,vec3(0.00392157))),min(vec3(1.0),b/max(2.0*(1.0-s),vec3(0.00392157))),step(vec3(0.5),s));
  if (mode < 17.5) return vivid;
  if (mode < 18.5) return mix(min(b,2.0*s),max(b,2.0*s-1.0),step(vec3(0.5),s));
  if (mode < 19.5) return step(vec3(0.5),vivid);
  if (mode < 20.5) return brushKritaHsyLight(s)<brushKritaHsyLight(b)?s:b;
  if (mode < 21.5) return brushKritaHsyLight(s)>brushKritaHsyLight(b)?s:b;
  if (mode < 22.5) return brushSetLum(brushSetSat(s,brushSat(b)),brushLum(b));
  if (mode < 23.5) return brushSetLum(brushSetSat(b,brushSat(s)),brushLum(b));
  if (mode < 24.5) return brushSetLum(s,brushLum(b));
  return brushSetLum(b,brushLum(s));
}
`
/** Straight encoded-RGB lightness adjustment after premultiplied tip filtering. */
export const BRUSH_LIGHTNESS_GLSL = `
vec3 brushMaterialColor(vec3 rgb,float gray,float strength) {
 float lightness=(max(rgb.r,max(rgb.g,rgb.b))+min(rgb.r,min(rgb.g,rgb.b)))*0.5;
 float x=(gray-0.5)*strength+0.5, b=4.0*lightness-1.0;
 float target=clamp((1.0-b)*x*x+b*x,0.0,1.0);
 vec3 shifted=rgb+vec3(target-lightness);
 float low=min(shifted.r,min(shifted.g,shifted.b));
 if(low<0.0) shifted=vec3(target)+(shifted-vec3(target))*target/max(target-low,0.0000001);
 float high=max(shifted.r,max(shifted.g,shifted.b));
 if(high>1.0) shifted=vec3(target)+(shifted-vec3(target))*(1.0-target)/max(high-target,0.0000001);
 return clamp(shifted,0.0,1.0);
}
`
/** Bounded shape-only diffusion shared by stamp and carried-pigment transfer.
 * The geometry includes a 15% pad at full bleed; no canvas colour is sampled. */
export const BRUSH_EDGE_BLEED_GLSL = `
uniform vec4 u_tipBounds;
float brushEdgeSample(sampler2D tip,vec2 p,float kind,float hardness,vec2 flip,float alphaChannel,float aa) {
  if(max(abs(p.x),abs(p.y))>=1.0) return 0.0;
  if(kind<0.5) {
    float dist=length(p);
    if(dist>=1.0) return 0.0;
    float stamp=1.0-smoothstep(min(hardness,1.0-aa),1.0,dist);
    float wet=(1.0-smoothstep(hardness*0.85,1.0,dist))*(1.0-exp(-8.0*(1.0-dist)));
    return mix(stamp,wet,alphaChannel);
  }
  vec4 sampleValue=texture2D(tip,u_tipBounds.xy+(p*flip*0.5+0.5)*u_tipBounds.zw);
  return mix(sampleValue.r,sampleValue.a,alphaChannel);
}
float brushEdgeBleed(sampler2D tip,vec2 uv,float kind,float hardness,vec2 flip,float alphaChannel,float bleed,float aa) {
  vec2 p=uv*(1.0+bleed*0.15);
  float r=bleed*0.12, d=r*0.70710678;
  float center=brushEdgeSample(tip,p,kind,hardness,flip,alphaChannel,aa);
  // Uniform fast path: an inactive edge filter needs one mask lookup, not nine.
  if(bleed<=0.0) return center;
  float axial=brushEdgeSample(tip,p+vec2(r,0.0),kind,hardness,flip,alphaChannel,aa)+brushEdgeSample(tip,p-vec2(r,0.0),kind,hardness,flip,alphaChannel,aa)+brushEdgeSample(tip,p+vec2(0.0,r),kind,hardness,flip,alphaChannel,aa)+brushEdgeSample(tip,p-vec2(0.0,r),kind,hardness,flip,alphaChannel,aa);
  float diag=brushEdgeSample(tip,p+vec2(d,d),kind,hardness,flip,alphaChannel,aa)+brushEdgeSample(tip,p-vec2(d,d),kind,hardness,flip,alphaChannel,aa)+brushEdgeSample(tip,p+vec2(d,-d),kind,hardness,flip,alphaChannel,aa)+brushEdgeSample(tip,p+vec2(-d,d),kind,hardness,flip,alphaChannel,aa);
  return mix(center,center*0.5+axial/12.0+diag/24.0,bleed);
}
`

/** Explicit mask application. Old descriptors keep their original grain path. */
export const BRUSH_TEXTURE_APPLICATION_GLSL = `
float brushTextureAlpha(float a,float t,float strength,vec4 application) {
 float s=clamp(strength,0.0,1.0);
 if(application.x<1.5) return application.y>0.5 ? a*(1.0-s+s*t) : a*t*s;
 return application.y>0.5 ? max(0.0,a-t*s) : max(0.0,a-t-(1.0-s));
}
float brushTextureGrid(sampler2D tex,vec2 local,vec4 application,vec4 mapping,float alphaChannel) {
 vec2 grid=application.zw;
 vec2 period=vec2(mapping.x,mapping.x*grid.y/grid.x);
 vec2 cell=floor(fract((local+mapping.zw)/period)*grid);
 vec4 value=texture2D(tex,(cell+0.5)/mapping.y);
 return mix(value.r,value.a,alphaChannel);
}
`

/** Inject the sampler only into the existing stamp program. The wet program
 * keeps the original helper byte-for-byte to avoid driver precision changes.
 * Geometry and kernel formulas have one template above.
 */
function packedEdgeSampler(template: string): string {
  return `\n${BRUSH_TIP_PACKING_GLSL}` + template.replace(
    'texture2D(tip,u_tipBounds.xy+(p*flip*0.5+0.5)*u_tipBounds.zw)',
    'brushTipSample(tip,u_tipBounds.xy+(p*flip*0.5+0.5)*u_tipBounds.zw,u_tipPacking)',
  )
}
const BRUSH_PACKED_EDGE_BLEED_GLSL = packedEdgeSampler(BRUSH_EDGE_BLEED_GLSL)

export const TANGENT_WASH_GLSL = `
vec4 tangentWash(vec4 previous, vec3 pigment, float M, float O, float F, float averageOpacity, bool hard) {
  float dst=previous.a;
  float multiplier=hard ? F : 1.0;
  float opacity=O*multiplier;
  float average=averageOpacity*multiplier;
  float sourceMask=floor(M*255.0+0.5)/255.0;
  float source=sourceMask*opacity;
  float full=dst;
  if (average>opacity && average>dst)
    full=mix(source,average,dst/average);
  else if (opacity>=average && opacity>dst)
    full=mix(dst,opacity,sourceMask);
  float zero=hard ? source+dst-source*dst : dst;
  float alpha=mix(zero,full,F);
  vec3 dabColor=floor(clamp(pigment,0.0,1.0)*255.0+0.5)/255.0;
  vec3 color=dst>0.0 ? mix(previous.rgb,dabColor,source) : dabColor;
  // The intermediate RGBA8 surface rounds each straight channel per dab.
  return vec4(color,alpha);
}
`

export const BRUSH_STAMP_FRAG = `
  precision highp float;

  uniform sampler2D u_paperHeightMap;
  uniform sampler2D u_tip;
  uniform vec2 u_paperScale;
  uniform vec2 u_paperOrigin;
  uniform vec2 u_paperTexSize;
  // 0 = legacy round ramp, 1 = bitmap, 2 = opt-in analytic Gaussian.
  uniform float u_tipKind;
  uniform vec2 u_tipProfile;
  uniform vec4 u_gaussianGeometry;
  uniform vec2 u_dabCenter;
  uniform vec2 u_dualProfile;
  uniform float u_angle;
  uniform float u_aspectRatio;
  uniform float u_hardness;
  // Antialiasing floor for the round ramp, canvas px.
  uniform float u_aaPx;
  uniform vec3 u_alphaThreshold;
  uniform vec3 u_dualAlphaThreshold;
  // This stamp's opacity ceiling (digitalBrushCeiling), 1 with the switch off.
  uniform float u_ceiling;
  uniform float u_uniformCeiling;
  uniform float u_washMode;
  uniform float u_washFlow;
  uniform float u_washAverage;
  // How strongly the paper's tooth breaks this brush's contact (0..1), and the
  // pressure pushing it into the tooth.
  uniform float u_paper;
  uniform float u_paperPressure;
  // The brush's own canvas-anchored texture (tipMasks.ts, BrushTextureId):
  // how strongly it breaks the mark, the world size of one tile, and this
  // tile's world origin already reduced modulo that size on the CPU — so the
  // numbers stay small enough for a mediump fallback not to shift the grain.
  uniform vec4 u_textureApplication; uniform vec4 u_textureMapping;
  uniform vec4 u_dualTextureApplication; uniform vec4 u_dualTextureMapping;
  uniform sampler2D u_texture;
  uniform float u_texStrength;
  uniform float u_texPeriod;
  uniform vec2 u_texOrigin;
  uniform vec2 u_resolution;

  varying vec2 v_localUV;
  varying float v_opacity;
  varying float v_radius;


  uniform float u_edgeBleed;
  uniform float u_ceilingPass;
  uniform float u_ceilingFallback;
  uniform sampler2D u_previousCeiling;
  uniform vec3 u_color;
  uniform float u_lightnessMaterial;
  uniform float u_lightnessStrength;
  uniform float u_dualLightnessMaterial;
  uniform vec2 u_flip;
  uniform vec2 u_dualFlip;
  uniform vec4 u_grainTransform;
  uniform vec2 u_grainTone;
  uniform float u_grainBlend;
  uniform vec4 u_dualBounds;
  uniform sampler2D u_dual;
  uniform float u_dualKind;
  uniform float u_dualBlend;
  uniform float u_dualHardness;
  uniform float u_dualStrength;
  uniform sampler2D u_dualTexture;
  uniform vec2 u_dualTexOrigin;
  uniform float u_dualTexPeriod;
  uniform float u_dualTexStrength;
  uniform vec4 u_dualTransform;
  ${BRUSH_BLEND_GLSL}
  ${BRUSH_PACKED_EDGE_BLEED_GLSL}
  ${BRUSH_ALPHA_THRESHOLD_GLSL}
  ${BRUSH_LIGHTNESS_GLSL}
  ${BRUSH_TEXTURE_APPLICATION_GLSL}
  ${BRUSH_GAUSSIAN_GLSL}
  ${TANGENT_WASH_GLSL}
  void main() {
    float shape;
    vec3 pigment=u_color;
    mat2 gaussianFrame=mat2(1.0);
    if(u_tipKind>1.5 || u_dualKind>2.5) {
      float c=cos(u_angle),s=sin(u_angle);
      gaussianFrame=mat2(c,-s*u_aspectRatio,s,c*u_aspectRatio);
    }
    if (u_tipKind > 1.5) {
      vec2 pixel=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y)-u_dabCenter;
      shape=brushGaussianMask(pixel,gaussianFrame,u_gaussianGeometry.xy,u_tipProfile);
    } else if (u_tipKind < 0.5) {
      // Normalized radius: v_localUV is the dab's own frame, 1.0 at the
      // boundary, so this is scale-free and an ellipse comes out as one.
      float d = length(v_localUV);
      if (d >= 1.0 && u_edgeBleed<=0.0) discard;
      // The ramp is a fraction of the *mark*, not an absolute width: a soft
      // 200px brush has to have a 200px-scale falloff. u_aaPx enters only as
      // the floor, so the hardest brush still antialiases.
      float aaNorm = clamp(u_aaPx / max(v_radius, 1e-4), 0.004, 0.9);
      float inner = min(u_hardness, 1.0 - aaNorm);
      shape = 1.0 - smoothstep(inner, 1.0, d);
    } else {
      // The quad spans -1..1 in the stamp's own (rotated) frame, and the mask
      // is stored with row 0 on top — see tipMasks.ts on orientation.
      vec4 tipSample=brushTipSample(u_tip,u_tipBounds.xy+(v_localUV*u_flip*0.5+0.5)*u_tipBounds.zw,u_tipPacking);
      shape=mix(tipSample.r,tipSample.a,u_lightnessMaterial);
      if(u_lightnessMaterial>0.5) {
        float gray=tipSample.a>0.0 ? clamp(tipSample.r/tipSample.a,0.0,1.0) : 0.5;
        pigment=brushMaterialColor(u_color,gray,u_lightnessStrength);
        shape=min(shape,1.0); // opaque foreground alpha; flow is applied below
      }
    }

    if(u_edgeBleed>0.0) shape=brushEdgeBleed(u_tip,v_localUV,u_tipKind,u_hardness,u_flip,u_lightnessMaterial,u_edgeBleed,clamp(u_aaPx*(1.0+u_edgeBleed*0.15)/max(v_radius,0.0001),0.004,0.9));
    shape=brushAlphaThreshold(shape,u_alphaThreshold);
    if (u_dualKind > 0.5) {
      vec2 dualUV = v_localUV * u_dualTransform.xy;
      dualUV = mat2(u_dualTransform.z,-u_dualTransform.w,u_dualTransform.w,u_dualTransform.z)*dualUV;
      dualUV *= u_dualFlip;
      vec4 dualSample=brushTipSample(u_dual,u_dualBounds.xy+(dualUV*0.5+0.5)*u_dualBounds.zw,u_dualTipPacking);
      mat2 dualRotation=mat2(u_dualTransform.z,-u_dualTransform.w,u_dualTransform.w,u_dualTransform.z);
      mat2 dualScale=mat2(1.0,0.0,0.0,u_dualTransform.y/u_dualTransform.x);
      float secondary = u_dualKind > 2.5 ? brushGaussianMask(vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y)-u_dabCenter,dualRotation*dualScale*gaussianFrame,u_gaussianGeometry.zw,u_dualProfile) : u_dualKind > 1.5 ? mix(dualSample.r,dualSample.a,u_dualLightnessMaterial) : 1.0-smoothstep(min(u_dualHardness,0.99),1.0,length(dualUV));
      if (u_dualKind<2.5 && (abs(dualUV.x)>1.0 || abs(dualUV.y)>1.0)) secondary=0.0;
      secondary=brushAlphaThreshold(secondary,u_dualAlphaThreshold);
      if(u_dualTextureApplication.x>0.5) {
        vec2 local=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);
        secondary=brushTextureAlpha(secondary,brushTextureGrid(u_dualTexture,local,u_dualTextureApplication,u_dualTextureMapping,0.0),u_dualTexStrength,u_dualTextureApplication);
        secondary*=u_dualStrength;
      } else {
      secondary *= u_dualStrength;
      if(u_dualTexStrength>0.0) {
        vec2 dw=u_dualTexOrigin+vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);
        secondary *= mix(1.0,texture2D(u_dualTexture,dw/u_dualTexPeriod).r,u_dualTexStrength);
      }
      }
      shape = brushBlend(vec3(shape),vec3(secondary),u_dualBlend).r;
    }
    if (shape <= 0.0) discard;

    if(u_textureApplication.x>0.5) {
      vec2 local=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);
      shape=brushTextureAlpha(shape,brushTextureGrid(u_texture,local,u_textureApplication,u_textureMapping,0.0),u_texStrength,u_textureApplication);
    }

    // v_opacity carries this stamp's *flow* (per-pass normalized, jittered).
    float amount = shape * v_opacity;

    if (u_paper > 0.0) {
      // World-space paper, the same sampling DAB_FRAG uses (#141): the same
      // world point reads the same texel whichever tile it lands in.
      vec2 paperUV = (gl_FragCoord.xy + u_paperOrigin) / u_paperTexSize * u_paperScale;
      float paperCatch = texture2D(u_paperHeightMap, paperUV).a;
      // Pressure pushes the stick down into the valleys: at a light touch only
      // the ridges take pigment, at full weight most of the sheet does. One
      // sample of a value baked offline in double precision, a smoothstep and
      // a mix — nothing amplified, so every GPU agrees (.claude/rules.md).
      float reach = mix(0.62, 0.12, u_paperPressure);
      float tooth = smoothstep(reach, reach + 0.3, paperCatch);
      amount *= mix(1.0, tooth, u_paper);
    }
    if (u_textureApplication.x<0.5 && u_texStrength > 0.0) {
      // World position, top-down like every Dab.x/y; tiles draw with GL's
      // bottom-up rows, so y is measured back from the tile's top.
      vec2 w = vec2(u_texOrigin.x + gl_FragCoord.x,
                    u_texOrigin.y + (u_resolution.y - gl_FragCoord.y));

      w = mat2(u_grainTransform.z,-u_grainTransform.w,u_grainTransform.w,u_grainTransform.z)*(w-u_texOrigin)+u_grainTransform.xy;
      float g = texture2D(u_texture, w / u_texPeriod).r;
      g = clamp((g-0.5)*max(0.0,1.0+u_grainTone.y*2.0)+0.5+u_grainTone.x,0.0,1.0);
      // Same pressure-into-tooth rule as the paper above, on the brush's own
      // grain: a light touch catches only the high points.
      // Stays well above the bottom of the range even at full weight: a real
      // dry brush breaks up however hard it is pressed, which is the point.
      float reach = mix(0.7, 0.34, u_paperPressure);

      float tooth=smoothstep(reach-0.1,reach+0.14,g);
      amount *= mix(1.0,brushBlend(vec3(1.0),vec3(tooth),u_grainBlend).r,u_texStrength);
    }
    if (amount <= 0.0) discard;

    if (u_washMode > 0.5) {
      float M=clamp(amount,0.0,1.0), O=clamp(u_ceiling,0.0,1.0), F=u_washFlow;
      if (u_washMode > 4.5) {
        // Tangent pigment changes per dab. Both Krita alpha-darken variants
        // blend straight RGB before interpolating the full- and zero-flow alpha.
        vec4 previous=texture2D(u_previousCeiling,gl_FragCoord.xy/u_resolution);
        bool hard=u_washMode>5.5;
        gl_FragColor=tangentWash(previous,pigment,M,O,F,u_washAverage,hard);
        return;
      }
      if (u_washMode < 1.5 || u_washMode > 3.5) {
        // Native normal OVER consumes opacity; its composite ignores Flow.
        float a=M*O*(u_washMode>3.5 ? 1.0 : F); gl_FragColor=vec4(pigment*a,a); return;
      }
      float A=u_washAverage;
      if (u_washMode > 2.5) {
        // Constant pigment and D<=A: exact fixed-function alpha-darken.
        float q=A>0.0 ? M*F*O/A : 0.0;
        gl_FragColor=vec4(pigment*q,q); return;
      }
      vec4 previous=texture2D(u_previousCeiling,gl_FragCoord.xy/u_resolution);
      float D=previous.a, T=M*O;
      float H=A>O ? (A>D ? T+(A-T)*D/max(A,0.0000001) : D)
                  : (O>D ? D+(O-D)*M : D);
      float a=D+F*(H-D);
      vec3 C=D>0.0 ? mix(previous.rgb/D,pigment,T) : pigment;
      gl_FragColor=vec4(C*a,a); return;
    }

    // The ceiling follows the stamp's silhouette only as far as needed to stay
    // continuous: a hard step at the stamp's rim would draw a visible circle
    // wherever a firm stamp's edge crosses a lighter part of the same stroke.
    float ceiling = u_ceiling * mix(smoothstep(0.0, 0.3, shape), 1.0, u_uniformCeiling);
    if (u_ceilingFallback > 0.5) ceiling = max(ceiling,texture2D(u_previousCeiling,gl_FragCoord.xy/u_resolution).r); gl_FragColor = u_ceilingPass > 0.5 ? vec4(ceiling) : vec4(pigment * amount, amount);
  }
`

/** V2 coverage holds premultiplied pigment and flow, keeping colour dynamics
 * independent from the original layer and from the user's stroke opacity. */
export const BRUSH_COMPOSITE_FRAG = `
precision highp float;
uniform sampler2D u_original;
uniform sampler2D u_strokeCoverage;
uniform sampler2D u_ceiling;
uniform float u_physicalAccumulation;
uniform vec2 u_resolution;
uniform float u_opacity;
uniform float u_blend;
uniform float u_mode;
uniform float u_burntEdge;
uniform float u_burntBlend;
uniform float u_edgePx;
uniform float u_luminance;
uniform float u_gammaCorrect;
uniform sampler2D u_surfaceCloud;
uniform sampler2D u_surfaceGrain;
uniform vec4 u_surface;
uniform vec4 u_surfaceOrigin;
uniform vec2 u_screenOrigin;
uniform float u_screentone;
uniform float u_erase;
uniform sampler2D u_secondaryCoverage;
uniform float u_secondaryMode;
uniform float u_secondaryEnabled;
uniform float u_secondaryGrayA;
uniform float u_wetBrushUnderlay;
${BRUSH_BLEND_GLSL}
${TEXTURE_ALPHA_EXTENDED_GLSL}
void main() {
 vec2 uv=gl_FragCoord.xy/u_resolution;
 vec4 ink=texture2D(u_strokeCoverage,uv);

 vec4 base=texture2D(u_original,uv);
 vec3 pigment=u_physicalAccumulation>1.5 ? ink.rgb : ink.rgb/max(ink.a,0.00392157);
 float coverage=ink.a;
 if(u_secondaryEnabled>0.5 && coverage>0.0) {
  vec4 maskSurface=texture2D(u_secondaryCoverage,uv);
  // Mask190 paints into its own GrayA-equivalent surface. RGB is already
  // premultiplied, so luminance(rgb) is gray*alpha, not gray alone.
  bool grayMask=u_secondaryGrayA>0.5;
  float secondary=grayMask ? floor(clamp(dot(maskSurface.rgb,vec3(0.3,0.59,0.11)),0.0,1.0)*255.0+0.5)/255.0 : maskSurface.a;
  if(u_secondaryMode>100.5)coverage=brushTextureAlphaExtended(coverage,secondary,1.0,vec4(9.0,0.0,0.0,0.0));
  else if(u_secondaryMode>99.5)coverage=brushTextureAlphaExtended(coverage,secondary,1.0,vec4(10.0,0.0,0.0,0.0));
  // KisMaskingBrushCompositeOp applies the alpha-specific Dodge and Burn.
  else if(grayMask&&u_secondaryMode==8.0)coverage=brushTextureAlphaExtended(coverage,secondary,1.0,vec4(7.0,0.0,0.0,0.0));
  else if(grayMask&&u_secondaryMode==6.0)coverage=brushTextureAlphaExtended(coverage,secondary,1.0,vec4(8.0,0.0,0.0,0.0));
  else coverage=clamp(brushBlend(vec3(coverage),vec3(secondary),u_secondaryMode).r,0.0,1.0);
 }
 // Modes differ in optical density / accumulation, not in frame count.
 if(u_mode<0.5) coverage=1.0-pow(1.0-coverage,0.5);
 else if(u_mode<1.5) coverage=min(coverage,0.5)*2.0;
 else if(u_mode<2.5) coverage=1.0-pow(1.0-coverage,1.5);
 else if(u_mode<3.5) coverage=1.0-pow(1.0-coverage,2.5);
 else if(u_mode<4.5) coverage=smoothstep(0.0,0.8,coverage);
 else if(u_mode<5.5) coverage=1.0-pow(1.0-coverage,2.0);
 vec2 world=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);
 if(u_surface.y+u_surface.z>0.0) {
   float cloud=texture2D(u_surfaceCloud,(world+u_surfaceOrigin.xy)/640.0).r;
   coverage*=mix(1.0,0.55+cloud*0.65,u_surface.y);
   float bloom=smoothstep(0.45,0.75,cloud)*u_surface.z;
   pigment=mix(pigment,vec3(1.0),bloom*0.35);
 }
 if(u_surface.x>0.0) {
   float grain=texture2D(u_surfaceGrain,(world+u_surfaceOrigin.zw)/224.0).r;
   pigment*=mix(1.0,0.65+grain*0.5,u_surface.x);
 }
 if(u_surface.w>0.0) {
   vec2 px=vec2(1.0)/u_resolution;
   float neighbor=(texture2D(u_strokeCoverage,uv+vec2(px.x,0.0)).a+texture2D(u_strokeCoverage,uv-vec2(px.x,0.0)).a+texture2D(u_strokeCoverage,uv+vec2(0.0,px.y)).a+texture2D(u_strokeCoverage,uv-vec2(0.0,px.y)).a)*0.25;
   coverage=mix(coverage,neighbor,u_surface.w*0.5);
 }
 if(u_screentone>0.0) {
   vec2 cell=mod(world+u_screenOrigin,u_screentone*2.0)/u_screentone-1.0;
   float tone=1.0-dot(pigment,vec3(0.3,0.59,0.11));
   float dotMask=1.0-smoothstep(sqrt(max(0.0,tone))-0.06,sqrt(max(0.0,tone))+0.06,length(cell));
   coverage*=dotMask; pigment=vec3(0.0);
 }
 float edge=0.0;
 if(u_burntEdge>0.0) {
   vec2 e=vec2(u_edgePx)/u_resolution;
   float ring=texture2D(u_strokeCoverage,uv+vec2(e.x,0.0)).a+texture2D(u_strokeCoverage,uv-vec2(e.x,0.0)).a
     +texture2D(u_strokeCoverage,uv+vec2(0.0,e.y)).a+texture2D(u_strokeCoverage,uv-vec2(0.0,e.y)).a;
   edge=clamp((ink.a-ring*0.25)*3.0,0.0,1.0);
   pigment=mix(pigment,brushBlend(pigment,pigment*0.5,u_burntBlend),u_burntEdge*edge);
 }
 if(u_luminance>0.5) coverage*=1.0-dot(pigment,vec3(0.2126,0.7152,0.0722));
 float ceiling=u_physicalAccumulation>0.5 ? 1.0 : texture2D(u_ceiling,uv).r;
 float alpha=clamp(coverage*u_opacity*ceiling,0.0,1.0);
 if(u_erase>0.5){gl_FragColor=base*(1.0-alpha);return;}
 // In a wet wash fresh colour can cover mobile pigment. Dry paint below
 // the wash still darkens the new pigment from the very first dab.
 float wet=0.0;
 vec3 dryReflectance=vec3(1.0);
 if(u_wetBrushUnderlay>0.5 && alpha>0.0){
   wet=smoothstep(0.5/255.0,0.125,texture2D(u_secondaryCoverage,uv).a);
   if(wet>0.0){
     vec4 dryBase=texture2D(u_ceiling,uv);
     dryReflectance=vec3(1.0-dryBase.a)+dryBase.rgb;
   }
 }
 vec3 b=base.rgb/max(base.a,0.00392157);
 if(u_gammaCorrect>0.5) {
   vec3 bl=brushLinear(b), sl=brushLinear(pigment);
   vec3 source=mix(sl,brushBlend(bl,sl,u_blend),base.a);
   if(wet>0.0) source=mix(source,sl*brushLinear(dryReflectance),wet);
   float a=alpha+base.a*(1.0-alpha);
   gl_FragColor=vec4(brushEncoded((source*alpha+bl*base.a*(1.0-alpha))/max(a,0.00001))*a,a);
   return;
 }
 vec3 blend=brushBlend(b,pigment,u_blend);
 vec3 source=mix(pigment,blend,base.a);
 if(wet>0.0) source=mix(source,pigment*dryReflectance,wet);
 gl_FragColor=vec4(source*alpha+base.rgb*(1.0-alpha),alpha+base.a*(1.0-alpha));
}
`

/** One opt-in renderer capability. The immutable legacy shader text is kept
 * intact; both variants derive geometry and sampling from shared templates. */
export const DISSOLVE_BYTE_GLSL = `float dissolveByte(vec2 pixel, float seed) {
  vec2 q=mod(floor(pixel),4093.0);
  float x=mod(q.x+seed,4093.0),y=mod(q.y+seed*3.0,4093.0);
  float n=mod(mod(x*x,4093.0)+mod(1237.0*y,4093.0)+mod(seed*31.0,4093.0),4093.0);
  n=mod(mod(n*n,4093.0)+mod(193.0*x,4093.0)+mod(17.0*y,4093.0),4093.0);
  return floor(n*256.0/4093.0);
}
`

/** One opt-in composite family; historical shader literals stay byte-identical. */
export function createBrushCompositeFragment(extendedBlend=false,native194=false,greater198=false):string {
  if(greater198){
    if(native194)throw Error('Greater198 cannot use the Sketch/Spray composite')
    // Krita v6.0.4.1 KoCompositeOpGreater: alpha-weighted soft maximum,
    // applied to the original layer only after the Pixel wash has accumulated.
    // Float and colour-space rounding are intentionally approximate.
    const greater=` if(u_blend>32.5){
      float value=dissolveByte(world+u_dissolveOrigin,u_dissolveSeed);gl_FragColor=alpha>0.0&&value<=floor(alpha*255.0)?vec4(pigment,1.0):base;return;
    }
    if(u_blend>31.5){
      float oldAlpha=base.a;
      if(oldAlpha>=1.0){gl_FragColor=base;return;}
      float w=1.0/(1.0+exp(-40.0*(oldAlpha-alpha)));
      float outAlpha=max(oldAlpha,mix(alpha,oldAlpha,w));
      float amount=clamp((outAlpha-oldAlpha)/max(1.0-oldAlpha,0.000001),0.0,1.0);
      gl_FragColor=vec4(mix(base.rgb,pigment,amount),outAlpha);return;
    }
    vec3 b=base.rgb/max(base.a,0.00392157);`
    return BRUSH_COMPOSITE_FRAG.replace('precision highp float;','precision highp float;\n'+DISSOLVE_BYTE_GLSL).replace('uniform float u_erase;', 'uniform float u_erase;uniform vec2 u_dissolveOrigin;uniform float u_dissolveSeed;').replace(' vec3 b=base.rgb/max(base.a,0.00392157);',greater)
  }
  if(native194){
    const bank=createBrushBlendGLSL().replace('vec3 brushBlend(','vec3 nativeBlendBase194(')+`\nvec3 brushBlend(vec3 d,vec3 s,float mode){if(mode<27.5)return nativeBlendBase194(d,s,mode);vec3 du=floor(clamp(d,0.0,1.0)*255.0+0.5),su=floor(clamp(s,0.0,1.0)*255.0+0.5);return mode<28.5?clamp(du+su-127.0,0.0,255.0)/255.0:mode<29.5?clamp(du-su+127.0,0.0,255.0)/255.0:(255.0-abs(255.0-su-du))/255.0;}\n`;
    return BRUSH_COMPOSITE_FRAG.replace(BRUSH_BLEND_GLSL,bank).replace(' vec3 b=base.rgb/max(base.a,0.00392157);',' if(u_blend>31.5){gl_FragColor=base+vec4(pigment*alpha,alpha)*(1.0-base.a);return;}\n if(u_blend>30.5){gl_FragColor=mix(base,vec4(pigment*coverage,coverage),clamp(u_opacity,0.0,1.0));return;}\n vec3 b=base.rgb/max(base.a,0.00392157);');
  }
  if(!extendedBlend)return BRUSH_COMPOSITE_FRAG
  return BRUSH_COMPOSITE_FRAG.replace(BRUSH_BLEND_GLSL, 'uniform float u_hatchCopyMask;\n'+extendedBrushCompositeUniforms + createBrushBlendGLSL())
    .replace('vec3 blend=brushBlend(b,pigment,u_blend);', `
      if(u_hatchCopyMask>.5){
        float mask=texture2D(u_secondaryCoverage,uv).a;
        float opacity=u_rawAlphaControl.x;
        gl_FragColor=base*(1.0-mask*opacity)+ink*opacity;
        return;
      }
    `+extendedBrushCompositeBody)
}

export const MODULO_BLEND_GLSL = `uniform highp sampler2D u_moduloTable;
float moduloChannel(float dst, float src) {
  vec2 index = floor(clamp(vec2(dst, src), 0.0, 1.0) * 255.0 + 0.5);
  return texture2D(u_moduloTable, (index + 0.5) / 256.0).r;
}
vec3 moduloBlend(vec3 dst, vec3 src) {
  return vec3(moduloChannel(dst.r, src.r), moduloChannel(dst.g, src.g), moduloChannel(dst.b, src.b));
}
`

export const extendedBrushCompositeUniforms = MODULO_BLEND_GLSL + `uniform vec3 u_rawAlphaControl;
`

/** Shared RGBA transfer for final paint compositing and sampled Deform dabs. */
export const extendedBrushCompositeBody = `
 // Krita 3.1 Grain uses 127 as the RGBA8 midpoint. Parallel rounds
 // each byte reciprocal before calculating the harmonic mean.
 if(u_blend>=280.0&&u_blend<=282.0){
   vec3 dst=floor(clamp(b,0.0,1.0)*255.0+0.5);
   vec3 src=floor(clamp(pigment,0.0,1.0)*255.0+0.5);
   vec3 rgb;
   if(u_blend==280.0){
     rgb=dst+src-127.0;
   }else if(u_blend==281.0){
     rgb=dst-src+127.0;
   }else{
     vec3 dstReciprocal=mix(vec3(255.0),floor(65025.0/max(dst,1.0)+0.5),step(vec3(1.0),dst));
     vec3 srcReciprocal=mix(vec3(255.0),floor(65025.0/max(src,1.0)+0.5),step(vec3(1.0),src));
     rgb=floor(130050.0/(dstReciprocal+srcReciprocal));
   }
   vec3 source=mix(pigment,clamp(rgb/255.0,0.0,1.0),base.a);
   gl_FragColor=vec4(source*alpha+base.rgb*(1.0-alpha),alpha+base.a*(1.0-alpha));
   return;
 }
 // Alpha Darken and Marker share creamy alpha and differ in straight RGB weighting.
 if(u_blend==119.0||u_blend==120.0){
   float opacity=u_rawAlphaControl.x,flow=u_rawAlphaControl.y,average=u_rawAlphaControl.z;
   float applied=opacity*coverage;
   float fullFlowAlpha=base.a;
   if(average>opacity){
     if(average>base.a)fullFlowAlpha=mix(applied,average,base.a/average);
   }else if(opacity>base.a){
     fullFlowAlpha=mix(base.a,opacity,coverage);
   }
   float outAlpha=mix(base.a,fullFlowAlpha,flow);
   float weight=u_blend==120.0&&base.a>0.0?min(1.0,applied/base.a):applied;
   gl_FragColor=vec4((base.a>0.0?mix(b,pigment,weight):pigment)*outAlpha,outAlpha);
   return;
 }
 // Copy lerps premultiplied RGBA by painter opacity, independent of source alpha.
 if(u_blend==126.0){
   gl_FragColor=mix(base,vec4(pigment*coverage,coverage),u_rawAlphaControl.x);
   return;
 }
 // KoCompositeOpCopyChannel interpolates one straight RGB component and retains destination alpha.
 if(u_blend>=121.0&&u_blend<=123.0){
   vec3 channel=u_blend==121.0?vec3(1.0,0.0,0.0):u_blend==122.0?vec3(0.0,1.0,0.0):vec3(0.0,0.0,1.0);
   gl_FragColor=vec4(base.rgb+channel*(pigment*base.a-base.rgb)*alpha,base.a);
   return;
 }
 // The legacy RGB In/Out ops ignore masks and nonzero painter opacity.
 if(u_blend==127.0||u_blend==128.0){
   if(u_rawAlphaControl.x*255.0<0.5){gl_FragColor=base;return;}
   float srcByte=floor(coverage*255.0+0.5);
   float dstByte=floor(base.a*255.0+0.5);
   bool inside=u_blend==127.0;
   float src=srcByte/255.0;
   float dstAlpha=dstByte/255.0;
   float partial=inside?src*dstAlpha:1.0-src*dstAlpha;
   float factor=srcByte==0.0?(inside?0.0:1.0):srcByte==255.0?(inside?1.0:0.0):partial;
   float outAlpha=floor(dstByte*factor+0.5)/255.0;
   gl_FragColor=vec4(b*outAlpha,outAlpha);
   return;
 }
 // Bumpmap scales destination straight RGB by source luminance, with alpha locked.
 if(u_blend==129.0){
   float srcByte=floor(min(coverage,base.a)*255.0+0.5);
   float painterByte=floor(u_opacity*255.0+0.5);
   float applied=floor((srcByte*painterByte+127.0)/255.0);
   if(applied==0.0){gl_FragColor=base;return;}
   vec3 src=floor(clamp(pigment,0.0,1.0)*255.0+0.5);
   vec3 dst=floor(clamp(b,0.0,1.0)*255.0+0.5);
   float intensity=dot(src,vec3(306.0,601.0,117.0))/1024.0;
   vec3 darkened=floor(intensity*dst/255.0+0.5);
   vec3 result=dst-floor((dst-darkened)*applied/255.0);
   gl_FragColor=vec4(result*(base.a/255.0),base.a);
   return;
 }
 // Destination In and Atop receive precisely one dab rectangle.
 if(u_blend==117.0){gl_FragColor=base*alpha;return;}
 if(u_blend==118.0){gl_FragColor=vec4((base.rgb+pigment*(1.0-base.a))*alpha,alpha);return;}
 // KoCompositeOpGreater uses the applied alpha to calculate a soft maximum.
 if(u_blend==116.0){
   if(alpha==0.0||base.a>=1.0){gl_FragColor=base;return;}
   float weight=1.0/(1.0+exp(-40.0*(base.a-alpha)));
   float outAlpha=max(base.a,mix(alpha,base.a,weight));
   float amount=(outAlpha-base.a)/max(1.0-base.a,0.000001);
   gl_FragColor=vec4(mix(base.rgb,pigment,amount),outAlpha);
   return;
 }
 // KoCompositeOpBehind places the source below the existing pixel.
 if(u_blend==115.0){
   float visibleAlpha=alpha*(1.0-base.a);
   gl_FragColor=base+vec4(pigment*visibleAlpha,visibleAlpha);
   return;
 }
 // KoCompositeOpGenericSCAlpha adds to straight RGB, then uses union alpha.
 if(u_blend==100.0){
   float sourceAlpha=floor(alpha*255.0+0.5)/255.0;
   float outAlpha=sourceAlpha+base.a*(1.0-sourceAlpha);
   vec3 color=roundLightenU8(b+pigment*sourceAlpha);
   gl_FragColor=vec4(color*outAlpha,outAlpha);
   return;
 }
 vec3 blend=u_blend==92.0 ? moduloBlend(b,pigment) : brushBlend(b,pigment,u_blend);
`

export function createBrushStampFragment(procedural = false, integerImages = false, radialCurves = false, autoNoise=false,filteredGradient=false,textureLightness=false,textureGradient=false,composedTexture191=false): string {
  if(textureGradient&&(!autoNoise||filteredGradient&&!composedTexture191||textureLightness))throw Error('Texture Gradient requires its own effects capability')
  if(textureLightness&&(!autoNoise||filteredGradient&&!composedTexture191))throw Error('Texture Lightness requires its own effects capability')
  if(filteredGradient&&!autoNoise)throw Error('Filtered gradient requires the private effects capability')
  if(autoNoise&&(!procedural||!integerImages||!radialCurves))throw Error('Auto-mask noise requires the full procedural capability')
  if (!procedural && !integerImages && !radialCurves) return BRUSH_STAMP_FRAG
  let source = BRUSH_STAMP_FRAG
  const replace = (from: string, to: string): void => {
    if (source.split(from).length !== 2) throw new Error('Stamp procedural template replacement must match exactly once')
    source = source.replace(from, to)
  }
  replace(BRUSH_GAUSSIAN_GLSL, BRUSH_PROCEDURAL_GLSL)
  replace('  void main() {', `  uniform vec4 u_tipProcedural;
  uniform vec4 u_dualProcedural;
  uniform vec4 u_tipProceduralGeometry;
  uniform vec4 u_dualProceduralGeometry;
  uniform float u_dualProceduralAngle;
  void main() {`)
  replace('gaussianFrame=mat2(c,-s*u_aspectRatio,s,c*u_aspectRatio);', 'gaussianFrame=mat2(c,-s,s,c);')
  replace('brushGaussianMask(pixel,gaussianFrame,u_gaussianGeometry.xy,u_tipProfile)',
    'brushProceduralMask(pixel,gaussianFrame,u_tipProceduralGeometry,u_tipProcedural)')
  replace('brushGaussianMask(vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y)-u_dabCenter,dualRotation*dualScale*gaussianFrame,u_gaussianGeometry.zw,u_dualProfile)',
    'brushProceduralMask(vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y)-u_dabCenter,mat2(cos(u_dualProceduralAngle),-sin(u_dualProceduralAngle),sin(u_dualProceduralAngle),cos(u_dualProceduralAngle)),u_dualProceduralGeometry,u_dualProcedural)')
  if (integerImages) {
    replace('uniform vec4 u_tipBounds;', `${integerImageSamplingGLSL('r', true)}\nuniform vec4 u_tipBounds;`)
    replace('if(max(abs(p.x),abs(p.y))>=1.0) return 0.0;', 'if(u_tipImageEnabled<0.5 && max(abs(p.x),abs(p.y))>=1.0) return 0.0;')
    replace('vec4 sampleValue=brushTipSample(tip,u_tipBounds.xy+(p*flip*0.5+0.5)*u_tipBounds.zw,u_tipPacking);',
      'vec4 sampleValue=u_tipImageEnabled>0.5 ? integerImageSample(tip,u_tipBounds.xy+(p*flip*0.5+0.5)*u_tipBounds.zw,u_tipImageEnabled,u_tipImageDomain,u_tipImageUVShift) : brushTipSample(tip,u_tipBounds.xy+(p*flip*0.5+0.5)*u_tipBounds.zw,u_tipPacking);')
    replace('vec4 tipSample=brushTipSample(u_tip,u_tipBounds.xy+(v_localUV*u_flip*0.5+0.5)*u_tipBounds.zw,u_tipPacking);',
      `vec2 imageUV=v_localUV;
      if(u_tipImageEnabled>1.5) {
        vec2 delta=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y)-u_dabCenter;
        float c=cos(u_angle), s=sin(u_angle);
        imageUV=mat2(c,-s,s,c)*delta/(v_radius*vec2(u_aspectRatio,1.0));
      }
      vec4 tipSample=u_tipImageEnabled>0.5 ? integerImageSample(u_tip,u_tipBounds.xy+(imageUV*u_flip*0.5+0.5)*u_tipBounds.zw,u_tipImageEnabled,u_tipImageDomain,u_tipImageUVShift) : brushTipSample(u_tip,u_tipBounds.xy+(imageUV*u_flip*0.5+0.5)*u_tipBounds.zw,u_tipPacking);`)
    replace('vec4 dualSample=brushTipSample(u_dual,u_dualBounds.xy+(dualUV*0.5+0.5)*u_dualBounds.zw,u_dualTipPacking);', `if(u_dualImageEnabled>0.5) {
        vec2 pixel=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y)-u_dabCenter;
        dualUV=mat2(cos(u_dualProceduralAngle),-sin(u_dualProceduralAngle),sin(u_dualProceduralAngle),cos(u_dualProceduralAngle))*pixel/u_dualProceduralGeometry.xy;
      }
      vec4 dualSample=u_dualImageEnabled>0.5 ? integerImageSample(u_dual,u_dualBounds.xy+(dualUV*0.5+0.5)*u_dualBounds.zw,u_dualImageEnabled,u_dualImageDomain,u_dualImageUVShift) : brushTipSample(u_dual,u_dualBounds.xy+(dualUV*0.5+0.5)*u_dualBounds.zw,u_dualTipPacking);`)
    replace('if (u_dualKind<2.5 && (abs(dualUV.x)>1.0 || abs(dualUV.y)>1.0)) secondary=0.0;', 'if (u_dualImageEnabled<0.5 && u_dualKind<2.5 && (abs(dualUV.x)>1.0 || abs(dualUV.y)>1.0)) secondary=0.0;')
  }
  if (radialCurves) {
    replace(BRUSH_PROCEDURAL_GLSL, BRUSH_PROCEDURAL_GLSL + BRUSH_RADIAL_CURVE_GLSL + BRUSH_RADIAL_SOFTNESS_GLSL + `
    uniform vec2 u_autoSpikes;
    uniform float u_autoSpikeAngle;
    uniform vec4 u_tipSoftnessBasis;
    uniform vec4 u_dualSoftnessBasis;
    uniform float u_tipSoftness;
    uniform float u_dualSoftness;
    float brushProceduralMaskWithSoftness(vec2 pixel,mat2 frame,vec4 geometry,vec4 profile,sampler2D lookup,vec4 basis,float softness) {
      if(profile.x<3.5)return brushProceduralMaskWithCurve(pixel,frame,geometry,profile,lookup);
      vec2 p=(frame*pixel)/geometry.xy;
      return brushRadialSoftnessMask(lookup,dot(p,p),basis,softness);
    }
    ` + BRUSH_AUTO_SPIKES_GLSL + `
    mat2 brushAutoSpikeFrame(mat2 original,float spikes,float angle,vec2 flip) {
      if(spikes<2.5)return original;
      float c=cos(angle),s=sin(angle);return mat2(c*flip.x,-s*flip.y,s*flip.x,c*flip.y);
    }
    float brushAutoSpikeAlpha(vec2 point,vec2 radii,vec4 profile,sampler2D lookup,vec4 basis,float softness,float spikes) {
      vec2 p=brushAutoSpikeFold(point,spikes,profile.x>1.5&&profile.x<2.5);
      if(profile.x<0.5)return (255.0-brushGaussianTransparency(vec2(p.x,p.y*radii.x/radii.y),radii.x,vec2(profile.y,profile.w)))/255.0;
      if(profile.x<2.5)return (255.0-brushStandardTransparency(p,radii,profile))/255.0;
      vec2 u=p/radii;float q=dot(u,u);
      if(profile.x>3.5){
        if(profile.w>0.5)return brushRadialSoftnessMaskAA(lookup,q,basis,softness,radii);
        return brushRadialSoftnessMask(lookup,q,basis,softness);
      }
      return brushRadialCurveMask(lookup,q,profile,radii);
    }
    float brushProceduralMaskWithSpikes(vec2 pixel,mat2 frame,vec4 geometry,vec4 profile,sampler2D lookup,vec4 basis,float softness,float spikes) {
      if(spikes<2.5&&(profile.x<3.5||profile.w<0.5))return brushProceduralMaskWithSoftness(pixel,frame,geometry,profile,lookup,basis,softness);
      float n=geometry.z;
      if(n<1.5)return brushAutoSpikeAlpha(frame*pixel,geometry.xy,profile,lookup,basis,softness,spikes);
      float sum=0.0;
      for(int y=0;y<6;y++)for(int x=0;x<6;x++){
        if(float(x)<n&&float(y)<n){
          vec2 offset=vec2(float(x),float(y))/n;
          sum+=floor(255.0*(1.0-brushAutoSpikeAlpha(frame*(pixel+offset),geometry.xy,profile,lookup,basis,softness,spikes))+0.5);
        }
      }
      return (255.0-floor(sum/(n*n)))/255.0;
    }
    `)
    replace('brushProceduralMask(pixel,gaussianFrame,u_tipProceduralGeometry,u_tipProcedural)', 'brushProceduralMaskWithSpikes(pixel,brushAutoSpikeFrame(gaussianFrame,u_autoSpikes.x,u_autoSpikeAngle,u_flip),u_tipProceduralGeometry,u_tipProcedural,u_tip,u_tipSoftnessBasis,u_tipSoftness,u_autoSpikes.x)')
    replace('u_dualProceduralGeometry,u_dualProcedural)', 'u_dualProceduralGeometry,u_dualProcedural,u_dual,u_dualSoftnessBasis,u_dualSoftness,u_autoSpikes.y)')
    replace('brushProceduralMask(vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y)-u_dabCenter,', 'brushProceduralMaskWithSpikes(vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y)-u_dabCenter,')
  }
  if(radialCurves) {
    // The primary quad may be a world-axis allocation bbox. Bitmap masks must
    // still use their own physical source frame, never that enlarged quad UV.
    replace('      dualUV *= u_dualFlip;', `      if(u_autoSpikes.x>2.5){
        vec2 pixel=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y)-u_dabCenter;
        float c=cos(u_dualProceduralAngle),s=sin(u_dualProceduralAngle);
        dualUV=(mat2(c,-s,s,c)*pixel)/u_dualProceduralGeometry.xy;
      }
      dualUV *= u_dualFlip;`)
    replace('mat2(cos(u_dualProceduralAngle),-sin(u_dualProceduralAngle),sin(u_dualProceduralAngle),cos(u_dualProceduralAngle)),u_dualProceduralGeometry,u_dualProcedural,u_dual,u_dualSoftnessBasis,u_dualSoftness,u_autoSpikes.y)',
      'brushAutoSpikeFrame(mat2(cos(u_dualProceduralAngle),-sin(u_dualProceduralAngle),sin(u_dualProceduralAngle),cos(u_dualProceduralAngle)),u_autoSpikes.y,u_dualProceduralAngle,u_dualFlip),u_dualProceduralGeometry,u_dualProcedural,u_dual,u_dualSoftnessBasis,u_dualSoftness,u_autoSpikes.y)')
  }
  if(autoNoise){
    replace('    uniform vec2 u_autoSpikes;',BRUSH_AUTO_RECTANGLE_GLSL+`
    uniform vec4 u_rectangleCoefficients;
    uniform vec4 u_rectangleGeometry;
    uniform vec2 u_autoSpikes;`)
    replace('  void main() {',`
    float brushEffectsTransparency(vec2 point,vec2 radii,vec4 profile,sampler2D lookup,vec4 basis,float softness,float spikes) {
      vec2 p=brushAutoSpikeFold(vec2(point.x,abs(point.y)),spikes,false);
      if(profile.x<5.5)return brushGaussianEllipseTransparency(p,radii,vec2(profile.y,profile.w));
      if(profile.x<6.5)return brushGaussianRectangleTransparency(p,u_rectangleCoefficients,u_rectangleGeometry);
      return brushCurveRectangleTransparency(p,radii,lookup,vec4(profile.y,profile.z,profile.w,0.0),profile.x>7.5?basis:vec4(profile.y,profile.z,0.0,1.0),softness,profile.x>7.5?1.0:0.0);
    }
    float brushEffectsMask(vec2 pixel,mat2 frame,vec4 geometry,vec4 profile,sampler2D lookup,vec4 basis,float softness,float spikes) {
      if(profile.x<4.5)return brushProceduralMaskWithSpikes(pixel,frame,geometry,profile,lookup,basis,softness,spikes);
      float n=geometry.z,total=0.0;
      if(n<1.5)return (255.0-brushEffectsTransparency(frame*pixel,geometry.xy,profile,lookup,basis,softness,spikes))/255.0;
      for(int y=0;y<6;y++)for(int x=0;x<6;x++)if(float(x)<n&&float(y)<n){
        vec2 offset=vec2(float(x),float(y))/n;
        total+=brushEffectsTransparency(frame*(pixel+offset),geometry.xy,profile,lookup,basis,softness,spikes);
      }
      return (255.0-floor(total/(n*n)))/255.0;
    }
    void main() {`)
    replace('brushProceduralMaskWithSpikes(pixel,brushAutoSpikeFrame(gaussianFrame,u_autoSpikes.x,u_autoSpikeAngle,u_flip),u_tipProceduralGeometry,u_tipProcedural,u_tip,u_tipSoftnessBasis,u_tipSoftness,u_autoSpikes.x)',
      'brushEffectsMask(pixel,brushAutoSpikeFrame(gaussianFrame,u_autoSpikes.x,u_autoSpikeAngle,u_flip),u_tipProceduralGeometry,u_tipProcedural,u_tip,u_tipSoftnessBasis,u_tipSoftness,u_autoSpikes.x)')
    replace('  void main() {',GIH_FRAME_SAMPLING_GLSL+PIXEL_ORIGINAL_RGBA_GLSL+'\n  uniform float u_originalRgbaTip;\n  void main() {')
    replace('vec4 tipSample=u_tipImageEnabled>0.5 ?', 'vec4 tipSample=u_gihFrame.x>0.5 ? brushGihFrameSample(u_tip,v_localUV) : u_tipImageEnabled>0.5 ?')
    replace('      shape=mix(tipSample.r,tipSample.a,u_lightnessMaterial);',`      if(u_originalRgbaTip>0.5){shape=tipSample.a;pigment=brushOriginalRgbaPigment(tipSample);}
      else shape=mix(tipSample.r,tipSample.a,u_lightnessMaterial);`)
    replace(BRUSH_TEXTURE_APPLICATION_GLSL, TEXTURE_ALPHA_EXTENDED_GLSL+BRUSH_TEXTURE_APPLICATION_GLSL.replace(' if(application.x<1.5)',' if(application.x>2.5)return brushTextureAlphaExtended(a,t,s,application);\n if(application.x<1.5)'))
    replace('  void main() {',BRUSH_AUTO_MASK_NOISE_GLSL+`
      uniform vec4 u_autoNoiseConfig;
      uniform vec4 u_autoNoiseKey;
      uniform vec4 u_autoNoiseGridX;
      uniform vec4 u_autoNoiseGridY;
      void main() {`)
    replace('    shape=brushAlphaThreshold(shape,u_alphaThreshold);',`
      vec4 noiseX=brushNoiseAddOffset(u_autoNoiseGridX,floor(gl_FragCoord.x)*u_autoNoiseConfig.z);
      vec4 noiseY=brushNoiseAddOffset(u_autoNoiseGridY,floor(gl_FragCoord.y)*u_autoNoiseConfig.w);
      shape=brushAutoMaskNoiseU8(floor(clamp(shape,0.0,1.0)*255.0+0.5),u_autoNoiseConfig.xy,u_autoNoiseKey,noiseX,noiseY)/255.0;
      shape=brushAlphaThreshold(shape,u_alphaThreshold);`)
  }
  if(filteredGradient){
    replace('  void main() {',PIXEL_FILTERED_GRADIENT_GLSL+'\n  void main() {')
    replace('if(u_originalRgbaTip>0.5){shape=tipSample.a;pigment=brushOriginalRgbaPigment(tipSample);}', 'if(u_originalRgbaTip>0.5){vec4 mapped=brushFilteredGradient(tipSample);shape=mapped.a;pigment=mapped.rgb;}')
  }
  if(textureLightness){
    const grid=BRUSH_TEXTURE_APPLICATION_GLSL.slice(BRUSH_TEXTURE_APPLICATION_GLSL.indexOf('float brushTextureGrid(')).replace('float brushTextureGrid(','vec4 brushTextureGridRgba(').replace('return mix(value.r,value.a,alphaChannel);','return value;')
    replace('  void main() {',grid+'\n  uniform float u_textureMaterial;\n  void main() {')
    replace('    if(u_textureApplication.x>0.5) {',`    if(u_textureMaterial>0.5) {
      vec2 local=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);
      vec4 pattern=brushTextureGridRgba(u_texture,local,u_textureApplication,u_textureMapping,0.0);
      pigment=brushMaterialColor(pigment,pattern.r,clamp(u_texStrength,0.0,1.0));
      shape=min(shape,pattern.a);
    } else if(u_textureApplication.x>0.5) {`)
  }
  if(textureGradient){
    const grid=BRUSH_TEXTURE_APPLICATION_GLSL.slice(BRUSH_TEXTURE_APPLICATION_GLSL.indexOf('float brushTextureGrid(')).replace('float brushTextureGrid(','vec4 brushTextureGridRgba(').replace('return mix(value.r,value.a,alphaChannel);','return value;')
    replace('  void main() {',grid+`
  uniform float u_textureMaterial;
${filteredGradient?'':'  uniform sampler2D u_gradientPalette;'}
  void main() {`)
    replace('    if(u_textureApplication.x>0.5) {',`    if(u_textureMaterial>0.5) {
      vec2 local=vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y);
      vec4 pattern=brushTextureGridRgba(u_texture,local,u_textureApplication,u_textureMapping,0.0);
      float index=floor(clamp(pattern.r,0.0,1.0)*255.0+0.5);
      vec4 palette=texture2D(u_gradientPalette,vec2((index+0.5)/256.0,0.5));
      float w=floor(clamp(u_texStrength,0.0,1.0)*255.0+0.5)/255.0;
      float sourceAlpha=clamp(shape,0.0,1.0),mappedAlpha=min(palette.a*pattern.a,sourceAlpha);
      float mixedAlpha=sourceAlpha*(1.0-w)+mappedAlpha*w;
      vec3 mixedPremul=pigment*sourceAlpha*(1.0-w)+palette.rgb*mappedAlpha*w;
      pigment=mixedAlpha>0.0?mixedPremul/mixedAlpha:vec3(0.0);
      shape=mixedAlpha;
    } else if(u_textureApplication.x>0.5) {`)
  }
  return source
}

// Krita's RGB8 Quadratic modes round multiplication and division separately.
const KRITA_QUADRATIC_GLSL = `
float quadraticByte(float value) {
  return floor(clamp(value, 0.0, 1.0) * 255.0 + 0.5);
}
float quadraticDivideSquare(float value, float divisor) {
  float product = value * value + 128.0;
  float square = floor((floor(product / 256.0) + product) / 256.0);
  return min(255.0, floor((square * 255.0 + floor(divisor / 2.0)) / divisor));
}
float quadraticGlow(float src, float dst) {
  if (dst == 255.0) return 255.0;
  return quadraticDivideSquare(src, 255.0 - dst);
}
float quadraticHeat(float src, float dst) {
  if (src == 255.0) return 255.0;
  if (dst == 0.0) return 0.0;
  return 255.0 - quadraticDivideSquare(255.0 - src, dst);
}
float quadraticHelow(float src, float dst) {
  if (src + dst > 255.0) return quadraticHeat(src, dst);
  return src == 0.0 ? 0.0 : quadraticGlow(src, dst);
}
float quadraticFrect(float src, float dst) {
  if (src + dst > 255.0) return quadraticHeat(dst, src);
  return dst == 0.0 ? 0.0 : quadraticGlow(dst, src);
}
float quadraticGleat(float src, float dst) {
  if (dst == 255.0) return 255.0;
  return src + dst > 255.0 ? quadraticGlow(src, dst) : quadraticHeat(src, dst);
}
float quadraticChannel(float src, float dst, float mode) {
  // CFAllanon truncates the sum scaled by the U8 half value, 127.
  if (mode > 48.5) return floor((quadraticFrect(src, dst) + quadraticHelow(src, dst)) * 127.0 / 255.0);
  if (mode > 47.5) return quadraticFrect(src, dst);
  if (mode > 46.5) return quadraticGleat(dst, src);
  if (mode > 45.5) return quadraticHelow(src, dst);
  if (mode > 44.5) return quadraticGleat(src, dst);
  if (mode > 43.5) return quadraticHeat(dst, src);
  if (mode > 42.5) return quadraticHeat(src, dst);
  if (mode > 41.5) return quadraticGlow(dst, src);
  return quadraticGlow(src, dst);
}
float brushQuadratic(float dst, float src, float mode) {
  return quadraticChannel(quadraticByte(src), quadraticByte(dst), mode) / 255.0;
}
`

const KRITA_LIGHTEN_GLSL = `
float lightenMulU8(float left, float right) {
  return floor((left * right + 127.0) / 255.0);
}

float brushSoftPegtop(float dst, float src) {
  dst = floor(clamp(dst, 0.0, 1.0) * 255.0 + 0.5);
  src = floor(clamp(src, 0.0, 1.0) * 255.0 + 0.5);
  float screen = src + dst - lightenMulU8(src, dst);
  float light = lightenMulU8(dst, screen);
  float shade = lightenMulU8(lightenMulU8(src, dst), 255.0 - dst);
  return min(255.0, light + shade) / 255.0;
}

float flatLightPenumbra(float src, float dst) {
  if (dst == 255.0) return 255.0;
  if (dst + src < 255.0) {
    float divisor = 255.0 - dst;
    return floor(floor((src * 255.0 + floor(divisor / 2.0)) / divisor) / 2.0);
  }
  if (src == 0.0) return 0.0;
  return 255.0 - floor(floor(((255.0 - dst) * 255.0 + floor(src / 2.0)) / src) / 2.0);
}

float flatLight(float dst, float src) {
  src = floor(src * 255.0 + 0.5);
  dst = floor(dst * 255.0 + 0.5);
  if (src == 0.0) return 0.0;
  return (dst > src ? flatLightPenumbra(src, dst) : flatLightPenumbra(dst, src)) / 255.0;
}

vec3 superLight(vec3 dst, vec3 src) {
  const vec3 power = vec3(2.875);
  const vec3 root = vec3(1.0 / 2.875);
  vec3 dark = 1.0 - pow(pow(1.0 - dst, power) + pow(max(1.0 - 2.0 * src, 0.0), power), root);
  vec3 light = pow(pow(dst, power) + pow(max(2.0 * src - 1.0, 0.0), power), root);
  return mix(dark, light, step(vec3(0.5), src));
}

vec3 roundLightenU8(vec3 value) {
  return floor(clamp(value, 0.0, 1.0) * 255.0 + 0.5) / 255.0;
}
`

/** The same full 28-mode bank for fixed-selection filters and pigment compositing. */
// Krita's int operand transform retains 255 - channel in the low byte.
const KRITA_BINARY_GLSL = `
vec3 kritaBinary(vec3 dst, vec3 src, float mode) {
  vec3 d = floor(clamp(dst, 0.0, 1.0) * 255.0 + 0.5);
  vec3 s = floor(clamp(src, 0.0, 1.0) * 255.0 + 0.5);
  vec3 dBits = d;
  vec3 sBits = s;
  vec3 sharedBits = vec3(0.0);
  float weight = 1.0;
  for (int i = 0; i < 8; ++i) {
    sharedBits += mod(dBits, 2.0) * mod(sBits, 2.0) * weight;
    dBits = floor(dBits * 0.5);
    sBits = floor(sBits * 0.5);
    weight *= 2.0;
  }
  vec3 either = d + s - sharedBits;
  vec3 exclusive = either - sharedBits;
  vec3 full = vec3(255.0);
  vec3 result;
  if (mode == 101.0) result = exclusive;
  else if (mode == 102.0) result = either;
  else if (mode == 103.0) result = sharedBits;
  else if (mode == 104.0) result = full - sharedBits;
  else if (mode == 105.0) result = full - either;
  else if (mode == 106.0) result = full - exclusive;
  else if (mode == 107.0) result = full - d + sharedBits;
  else if (mode == 108.0) result = d - sharedBits;
  else if (mode == 109.0) result = full - s + sharedBits;
  else result = s - sharedBits;
  return result / 255.0;
}
`

const KRITA_LAMBERT_GLSL = `
vec3 kritaLambert(vec3 dst, vec3 src, float scale, float highlight) {
  vec3 product = src * dst * scale;
  vec3 excess = max(product - 1.0, vec3(0.0));
  vec3 mapped = min(product, vec3(1.0)) + excess * excess * highlight;
  float peak = max(mapped.r, max(mapped.g, mapped.b));
  if (peak > 1.0) {
    float intensity = (mapped.r + mapped.g + mapped.b) / 3.0;
    float stretch = peak - intensity;
    if (intensity > 1.0 || stretch < 1.1920929e-7) return vec3(1.0);
    mapped = intensity + (mapped - intensity) * (1.0 - intensity) / stretch;
  }
  return floor(clamp(mapped, 0.0, 1.0) * 255.0 + 0.5) / 255.0;
}
`

export function createBrushBlendGLSL():string {
 return BRUSH_BLEND_GLSL.replace('vec3 brushBlend(',KRITA_BINARY_GLSL+KRITA_LIGHTEN_GLSL+KRITA_LAMBERT_GLSL+KRITA_HARD_MIX_GLSL+KRITA_HSV251_GLSL+KRITA_HSI252_GLSL+KRITA_HSL253_GLSL+KRITA_HSY254_GLSL+'float brushEasyDodge(float d,float s){if(s>=1.0)return 1.0;if(d<=0.0)return 0.0;return pow(d,(1.0-s)*1.039999999);}\nfloat brushEasyBurn(float d,float s){if(d<=0.0)return 0.0;float base=s>=1.0?1e-12:1.0-s;return 1.0-pow(base,d*1.039999999);}\nfloat brushPNorm(float d,float s,float p,float invP){float v=pow(max(d,0.0),p)+pow(max(s,0.0),p);return v<=0.0?0.0:min(1.0,pow(v,invP));}\nfloat brushSoftIFS(float d,float s){return d<=0.0?0.0:pow(d,pow(2.0,1.0-2.0*s));}\nfloat brushPenumbraB(float s,float d){if(d>=1.0)return 1.0;if(d+s<1.0)return 0.5*s/(1.0-d);if(s<=0.0)return 0.0;return 1.0-clamp(0.5*(1.0-d)/s,0.0,1.0);}\nfloat brushPenumbraD(float s,float d){if(d>=1.0)return 1.0;return atan(s,1.0-d)*0.6366197723675814;}\nfloat brushPenumbra(float d,float s,float mode){if(mode>54.5)return brushPenumbraD(s,d);if(mode>53.5)return brushPenumbraD(d,s);if(mode>52.5)return brushPenumbraB(s,d);return brushPenumbraB(d,s);}\nfloat brushInterpolation(float d,float s){return 0.5-0.25*cos(3.141592653589793*s)-0.25*cos(3.141592653589793*d);}\nfloat brushInterpolation2x(float d,float s){float a=brushInterpolation(d,s);return brushInterpolation(a,a);}\n'+KRITA_QUADRATIC_GLSL+'float brushGammaDark(float d,float s){if(d<=0.0)return 0.0;if(d>=1.0)return 1.0;if(s<1e-30)return 0.0;return pow(d,1.0/s);}\nfloat brushGammaLight(float d,float s){if(d<=0.0)return 0.0;if(d>=1.0)return 1.0;return pow(d,s);}\nfloat brushGammaIllumination(float d,float s){return 1.0-brushGammaDark(1.0-d,1.0-s);}\nfloat brushParallel(float d,float s){return (d<0.000001||s<0.000001)?0.0:2.0*d*s/(d+s);}\nfloat brushArcTangent(float d,float s){return d<=0.0?(s<=0.0?0.0:1.0):atan(s,d)*0.6366197723675814;}\nvec3 brushBlend(').replace('  return brushSetLum(b,brushLum(s));','  if(mode==124.0) {\n    if(s.b==0.0) return b;\n    vec3 t=2.0*s-vec3(1.0,1.0,0.0);\n    vec3 u=(2.0*b-1.0)*vec3(-1.0,-1.0,1.0);\n    vec3 r=t*(dot(t,u)/t.z)-u;\n    return dot(r,r)>0.0?normalize(r)*0.5+0.5:b;\n  }\n  if(mode==125.0) return clamp(s+b-vec3(0.5,0.5,1.0),0.0,1.0);\n  if(mode==113.0) return kritaLambert(b,s,1.0/0.215686,0.01925);\n  if(mode==114.0) return kritaLambert(b,s,2.0,0.4);\n  if(mode==111.0) return roundLightenU8(3.0*b-2.0*(1.0-s));\n  if(mode==112.0) {\n    vec3 dst=roundLightenU8(b),src=roundLightenU8(s);\n    vec3 low=dst*2.0*src, high=dst/max(2.0*(1.0-src),vec3(1e-6));\n    return roundLightenU8(mix(low,high,step(vec3(127.0/255.0),src)));\n  }\n  if(mode>=101.0&&mode<=110.0) return kritaBinary(b,s,mode);\n  if(mode==99.0) return roundLightenU8(1.0-(1.0-s)*(s+1.0-b));\n  if(mode==98.0) return roundLightenU8(s*(1.0-b)+sqrt(b));\n  if(mode==97.0) return roundLightenU8(superLight(b,s));\n  if(mode==96.0) return vec3(flatLight(b.r,s.r),flatLight(b.g,s.g),flatLight(b.b,s.b));\n  if(mode==95.0) return floor(clamp(s*(b+1.0-s),0.0,1.0)*255.0+0.5)/255.0;\n  if(mode==93.0) return roundLightenU8(mix(b-(1.0-2.0*s)*b*(1.0-b),b+(2.0*s-1.0)*(sqrt(b)-b),step(vec3(0.5),s)));\n  if(mode==94.0) return floor(clamp(vec3(1.0)-(vec3(1.0)-b)*s-sqrt(vec3(1.0)-s),0.0,1.0)*255.0+0.5)/255.0;\n  if(mode>85.5) return hsy254Blend(b,s,mode-86.0);\n  if(mode>77.5) return hsl253Blend(b,s,mode-78.0);\n  if(mode>69.5) return hsi252Blend(b,s,mode-70.0);\n  if(mode>61.5) return hsv251Blend(b,s,mode-62.0);\n  if(mode>60.5) return vec3(brushEasyBurn(b.r,s.r),brushEasyBurn(b.g,s.g),brushEasyBurn(b.b,s.b));\n  if(mode>59.5) return vec3(brushEasyDodge(b.r,s.r),brushEasyDodge(b.g,s.g),brushEasyDodge(b.b,s.b));\n  if(mode>58.5) return vec3(brushPNorm(b.r,s.r,4.0,0.25),brushPNorm(b.g,s.g,4.0,0.25),brushPNorm(b.b,s.b,4.0,0.25));\n  if(mode>57.5) return vec3(brushPNorm(b.r,s.r,2.3333333333333333,0.428571428571434),brushPNorm(b.g,s.g,2.3333333333333333,0.428571428571434),brushPNorm(b.b,s.b,2.3333333333333333,0.428571428571434));\n  if(mode>56.5) return vec3(brushSoftPegtop(b.r,s.r),brushSoftPegtop(b.g,s.g),brushSoftPegtop(b.b,s.b));\n  if(mode>55.5) return roundLightenU8(vec3(brushSoftIFS(b.r,s.r),brushSoftIFS(b.g,s.g),brushSoftIFS(b.b,s.b)));\n  if(mode>51.5) return vec3(brushPenumbra(b.r,s.r,mode),brushPenumbra(b.g,s.g,mode),brushPenumbra(b.b,s.b,mode));\n  if(mode>50.5) return vec3(brushInterpolation2x(b.r,s.r),brushInterpolation2x(b.g,s.g),brushInterpolation2x(b.b,s.b));\n  if(mode>49.5) return vec3(brushInterpolation(b.r,s.r),brushInterpolation(b.g,s.g),brushInterpolation(b.b,s.b));\n  if(mode>40.5) return vec3(brushQuadratic(b.r,s.r,mode),brushQuadratic(b.g,s.g,mode),brushQuadratic(b.b,s.b,mode));\n  if(mode>39.5) return vec3(brushGammaIllumination(b.r,s.r),brushGammaIllumination(b.g,s.g),brushGammaIllumination(b.b,s.b));\n  if(mode>38.5) return vec3(brushGammaLight(b.r,s.r),brushGammaLight(b.g,s.g),brushGammaLight(b.b,s.b));\n  if(mode>37.5) return vec3(brushGammaDark(b.r,s.r),brushGammaDark(b.g,s.g),brushGammaDark(b.b,s.b));\n  if(mode>36.5) return vec3(brushParallel(b.r,s.r),brushParallel(b.g,s.g),brushParallel(b.b,s.b));\n  if(mode>35.5) return sqrt(max(b,vec3(0.0))*max(s,vec3(0.0)));\n  if(mode>34.5) return vec3(brushArcTangent(b.r,s.r),brushArcTangent(b.g,s.g),brushArcTangent(b.b,s.b));\n  if(mode>33.5) return abs(sqrt(max(b,vec3(0.0)))-sqrt(max(s,vec3(0.0))));\n  if(mode>30.5) return (b+s)*0.5;\n  if(mode>29.5) return vec3(1.0)-abs(vec3(1.0)-b-s);\n  if(mode>28.5) return clamp(b-s+vec3(0.5),0.0,1.0);\n  if(mode>27.5) return clamp(b+s-vec3(0.5),0.0,1.0);\n  if(mode>26.5) return vec3(brushKritaHardMix(b.r,s.r),brushKritaHardMix(b.g,s.g),brushKritaHardMix(b.b,s.b));\n  if(mode>25.5) return vec3(b.r+s.r>1.0?1.0:0.0,b.g+s.g>1.0?1.0:0.0,b.b+s.b>1.0?1.0:0.0);\n  return brushSetLum(b,brushLum(s));')
}

/** Per-pixel Krita colour source (pattern or total random): pigment and alpha come
 * from a nearest texel of a repeating rect, indexed by tile pixel plus a per-dab origin. */
export function colorSourceStampFragment(base:string, tipMaterial?: 'gradient' | 'lightness'):string {
  let source=base
  const replace=(from:string,to:string):void=>{
    if(source.split(from).length!==2)throw Error('Colour source template replacement must match exactly once')
    source=source.replace(from,to)
  }
  replace('void main() {',`uniform sampler2D u_colorSource;
  uniform vec4 u_colorSourceRect;
  uniform vec3 u_colorSourceOrigin;
  void main() {`)
  replace('vec3 pigment=u_color;',`vec2 sourceCell=floor(vec2(gl_FragCoord.x,u_resolution.y-gl_FragCoord.y))+u_colorSourceOrigin.xy;
    vec2 sourcePhase=sourceCell-u_colorSourceRect.zw*floor((sourceCell+0.5)/u_colorSourceRect.zw);
    vec4 sourceTexel=texture2D(u_colorSource,(u_colorSourceRect.xy+sourcePhase+0.5)/u_colorSourceOrigin.z);
    vec3 pigment=sourceTexel.a>0.0?sourceTexel.rgb/sourceTexel.a:u_color;`)
  if (tipMaterial === 'gradient') {
    replace('if(u_originalRgbaTip>0.5){shape=tipSample.a;pigment=brushOriginalRgbaPigment(tipSample);}',
      'if(u_originalRgbaTip>0.5){shape=tipSample.a*(1.0-tipSample.r);}')
  }
  if (tipMaterial === 'lightness') {
    replace(`float gray=tipSample.a>0.0 ? clamp(tipSample.r/tipSample.a,0.0,1.0) : 0.5;
        pigment=brushMaterialColor(u_color,gray,u_lightnessStrength);`,
      'shape=max(0.0,tipSample.a-tipSample.r);')
  }
  replace('float amount = shape * v_opacity;','float amount = shape * sourceTexel.a * v_opacity;')
  return source
}
