import { markerCompositeProgram } from '@grafetto/shared'
import {hasParticleWideScope} from '@grafetto/shared'
import {hasImageStampErase262Scope,isTimedImageStampErase} from '@grafetto/shared'
import {hasHatchingOpaqueWash263Scope,hasHatchingNoisyWash266Candidate,hasHatchingTextureWash267Candidate,hasHatchingMaskWash265Candidate} from '@grafetto/shared'
import {hasHatchingTimedWash195Scope} from '@grafetto/shared'
import {hasPixelBinaryScope, isPixelBinaryMode} from '@grafetto/shared'
import {hasPixelModuloScope, isPixelModuloMode} from '@grafetto/shared'
import {hasPixelHsy254Scope} from '@grafetto/shared'
import {hasPixelHsl253Scope} from '@grafetto/shared'
import {hasPixelHsi252Scope} from '@grafetto/shared'
import {hasPixelHsv251Scope} from '@grafetto/shared'
import {hasPixelEasy250Scope} from '@grafetto/shared'
import {hasPixelPNorm247Scope} from '@grafetto/shared'
import {hasPixelSoftVariants249Scope} from '@grafetto/shared'
import {hasPixelPenumbra248Scope} from '@grafetto/shared'
import {hasPixelInterpolation246Scope} from '@grafetto/shared'
import {hasPixelQuadratic245Scope} from '@grafetto/shared'
import {hasPixelGamma243Scope} from '@grafetto/shared'
import {hasPixelParallel242Scope} from '@grafetto/shared'
import {hasPixelGeometricMean241Scope} from '@grafetto/shared'
import {hasPixelArcTangent240Scope} from '@grafetto/shared'
import {hasPixelAdditiveSubtractive239Scope} from '@grafetto/shared'
import {hasPixelNegation238Scope} from '@grafetto/shared'
import {hasPixelGrain237Scope} from '@grafetto/shared'
import {hasPixelAllanon236Scope} from '@grafetto/shared'
import {hasCurveWash227Scope} from '@grafetto/shared'
import{hasHatchingTexture222Scope,hasCloneTexture218Scope,hasTangentTexture295Scope,hasDyna210Scope,hasPixelAlignment211Scope}from'@grafetto/shared'
import{hasLegacyColorSmudgeArithmetic175Scope,hasLegacyColorSmudgeDodgeBurn176Scope,hasLegacyColorSmudgeMinMax172Scope,hasLegacyColorSmudgeOverlay154Scope,hasSprayWash133Scope}from'../presets/stationary195Scopes'
import{usesNativeSmudgeTexture,usesNativePixelMaterials}from'../presets/nativeBrushFeatures'
import{hasBristleWash135Scope,hasFilterBitmapMaskScope,hasFilterMask192Scope,hasParticleWash134Scope,hasTangentNormalWash136Scope}from'../presets/stationary195Scopes'
import{hasParticleMask212Candidate,hasStationary195Scope}from'@grafetto/shared'
import{usesNativeFilterMask,usesNativeSketchSpray,usesNativeSmudgeFeatures}from'../presets/nativeBrushFeatures'
import{ hasSketchSpray194Scope,hasColorSmudge193Scope,hasIndependentMask190Scope,hasNativePixel202Scope,isTextureCombinations191Scope }from'@grafetto/shared'
import{assertAnimatedAlphaChild184Ready}from'../presets/animatedAlphaChild184'
import{hasSketchAngularGih182Scope}from'@grafetto/shared'
import{assertTextureGradientWash180Scope}from'@grafetto/shared'
import{assertTextureGradientWash180Planes}from'../presets/textureGradientWash180'


import{prepareSketchMask}from'../presets/sketchMask'
import{assertTextureLightnessWash171Planes}from'../presets/textureLightnessWash171'


import{isBrushPattern,type BrushPattern}from'@grafetto/shared'
import{hasSprayRectangleNoise155Scope}from'@grafetto/shared'

import {assertBristleSource143Ready} from '../presets/bristleInitialization140'



import{isBrushSpray}from'@grafetto/shared'
import{hasSmudgeTextureErase131Scope}from'@grafetto/shared'
import{assertIndependentLightness128}from'../presets/independentLightness128'
import{assertUnequalLightnessGih124}from'../presets/gihUnequalLightness124'
import{assertEqualLightnessGih123}from'../presets/gihEqualLightness123'
import {textureMaterialKind} from '../presets/textureLightness'
import {usesColorSmudgeTexture} from '../presets/colorSmudgeTexture'
import {BRISTLE_SATURATION_GPU_BYTES,BRISTLE_SATURATION_UPLOAD_BYTES,bristleSaturationResourceKey} from './BristleSaturationResource'
import {prepareVariableGih,usesVariableGih} from '../presets/gihFramePreparation'
import {usesPixelOriginalRgba,assertPixelOriginalRgba,pixelOriginalRgbaFrames} from '../presets/pixelOriginalRgba'
import {textureEraseId} from '../presets/brushTextureErase'
import {validateRadialSoftnessTexture,type RadialSoftnessLayout} from '../raster/radialSoftness'
import { radialCurveTextureSide } from '../raster/radialCurve'
import { proceduralProfileUniforms } from '../raster/brushProcedural'
import { nativeImageBank, type NativeImageResource } from './NativeImageBank'
import { materialPackingPlan, materialGroupBytes, type MaterialTextureGroup } from '../presets/brushMaterialPacking'
import { assertPackedTipPlane, packedTipTextureSize, type PackedTipImage } from './PackedTipImage'
import { importedAssetPixels } from '../presets/importedBrushes'
import{brushTipColorPlanes,isBrushGradient,type BrushBristle,type BrushDescriptor,type BrushTip,type BrushTextureId,type TipMaskId}from'@grafetto/shared'

import { compactStampPatternSide } from './brushTextureApplication'

export interface BrushPreparationResource { painter: 'stamp' | 'wet';canvasPattern?:true; bristleSaturation?:BrushBristle; gradientMap?:true;gradientLut?:string;gradientSource?:true;gradientPalette?:true;colorPlanes?: readonly [string,string,string]; id: TipMaskId | BrushTextureId; grain: boolean; packedImage?: PackedTipImage; patternAlpha?:string;compactPatternSide?:number;patternSize?:{width:number;height:number}; gray?: string; discrete?: true; materialGroup?: MaterialTextureGroup; materialChannels?: 'ra' | 'rg' | 'ba'; nativeImage?: NativeImageResource; lookup32?: true }
export interface BrushPreparationOptions { pattern?:BrushPattern;gradient?:string;signal?: AbortSignal; onProgress?: (done: number, total: number) => void }
export interface BrushPreparationResult { status: 'ready' | 'skipped' | 'cancelled' }
export const brushTextureResourceKey = (resource: Pick<BrushPreparationResource,'id'|'grain'|'discrete'|'packedImage'|'patternAlpha'|'compactPatternSide'|'patternSize'|'gray'|'materialGroup'|'nativeImage'|'lookup32'|'colorPlanes'|'gradientMap'|'gradientLut'|'gradientSource'|'gradientPalette'|'bristleSaturation'>): string => {
  const key = resource.patternAlpha ? `g:lightness108:${resource.id}:${resource.patternAlpha}:${resource.patternSize?.width}x${resource.patternSize?.height}` : (resource.bristleSaturation ? bristleSaturationResourceKey(resource.bristleSaturation) : undefined) ?? (resource.gradientSource ? `t:gradient-source:filteredGray-v1:${resource.id}:${resource.colorPlanes?.[0]}` : undefined) ?? (resource.gradientPalette ? `t:gradient-palette:filteredGray-v1:${resource.gradientLut ?? 'unbound'}` : undefined) ?? (resource.gradientMap ? `t:gradient:${resource.id}:${resource.colorPlanes?.[0]}:${resource.gradientLut ?? 'unbound'}` : undefined) ?? (resource.colorPlanes ? `t:rgba:${resource.id}:${resource.colorPlanes.join(':')}` : undefined) ?? (resource.lookup32 ? `t:lookup32:${resource.id}` : undefined) ?? resource.nativeImage?.key ?? resource.materialGroup?.key ?? (resource.gray ? `t:lightness:${resource.id}:${resource.gray}` : `${resource.grain ? resource.discrete ? 'g:grid' : 'g' : 't'}:${resource.id}`)
  if (resource.compactPatternSide) return `${key}:side:${resource.compactPatternSide}`
  return resource.packedImage ? `t:packed:${resource.packedImage.width}x${resource.packedImage.height}:${key}` : key
}
export function bindBrushGradient(resources:readonly BrushPreparationResource[],lut:string|undefined):BrushPreparationResource[] {
 return resources.map(resource=>{
  if(!resource.gradientMap&&!resource.gradientPalette)return resource
  if(!isBrushGradient(lut))throw Error('Gradient tip preparation requires a captured palette')
  return {...resource,gradientLut:lut}
 })
}
/** Small preflight shared by selected and never-selected READ paths. */
export function brushUsesStampEffects(brush:BrushDescriptor):boolean {
 const activeNoise=!!brush.tip.autoNoise&&(brush.tip.autoNoise.density!==1||brush.tip.autoNoise.randomness!==0)
 const extended=(b:BrushDescriptor|undefined)=>{const mode=b?.texture?.application?.mode;return mode==='darken'||mode==='overlay'||mode==='linearDodge'||mode==='linearBurn'||mode==='colorDodge'||mode==='colorBurn'||mode==='hardMixPhotoshop'||mode==='hardMixSofterPhotoshop'||mode==='height'||mode==='linearHeight'||mode==='heightPhotoshop'||mode==='linearHeightPhotoshop'}
 const inline=brush.behavior?.dual?.sampling!=='independent'?brush.behavior?.dual?.brush:undefined
 return !!textureMaterialKind(brush)||usesVariableGih(brush.tip)||usesPixelOriginalRgba(brush)||activeNoise||extended(brush)||extended(inline)||brush.tip.profile?.kind==='gaussian2D'||brush.tip.profile?.kind==='curveRectangle'||brush.tip.profile?.kind==='curveRectangleSoftness'
}
export const BRUSH_PREPARATION_BYTES = 16 * 1024 * 1024

export function brushTipSamplerId(tip?: BrushTip): TipMaskId | undefined {
  return ((tip?.profile?.kind === 'radialCurve') || tip?.profile?.kind === 'radialCurveSoftness' || tip?.profile?.kind === 'curveRectangle' || tip?.profile?.kind === 'curveRectangleSoftness') ? tip.profile.lookup : tip?.mask
}
const softnessBases=new WeakMap<BrushTip,{lookup:string;resolution:number;minimum:number;span:number;basis:RadialSoftnessLayout}>()
export function brushTipSoftnessLayout(tip:BrushTip):RadialSoftnessLayout {
  const profile=tip.profile
  if(profile?.kind!=='radialCurveSoftness'&&profile?.kind!=='curveRectangleSoftness')throw Error('Expected radial softness tip')
  const old=softnessBases.get(tip)
  if(old&&old.lookup===profile.lookup&&old.resolution===profile.resolution&&old.minimum===profile.minimum&&old.span===profile.span)return old.basis
  const basis=validateRadialSoftnessTexture(importedAssetPixels(profile.lookup),profile)
  softnessBases.set(tip,{lookup:profile.lookup,resolution:profile.resolution,minimum:profile.minimum,span:profile.span,basis})
  return basis
}
export function brushTipSoftnessBasisUniforms(tip?:BrushTip):[number,number,number,number] {
  if(tip?.profile?.kind!=='radialCurveSoftness'&&tip?.profile?.kind!=='curveRectangleSoftness')return [0,0,0,1]
  const basis=brushTipSoftnessLayout(tip)
  return [basis.resolution,basis.textureSide,basis.minimum,basis.span]
}
export function brushTipProfileUniforms(tip?: BrushTip): [number,number,number,number] {
  const profile=tip?.profile
  if((profile?.kind==='radialCurveSoftness'||profile?.kind==='curveRectangleSoftness'))return proceduralProfileUniforms(profile,brushTipSoftnessLayout(tip!).textureSide)
  return proceduralProfileUniforms(profile, (profile?.kind === 'radialCurve'||profile?.kind === 'curveRectangle') ? radialCurveTextureSide(importedAssetPixels(profile.lookup), profile.resolution) : undefined)
}

const materialPlans = new WeakMap<BrushTip, ReturnType<typeof materialPackingPlan>>()
/** One physical resource resolver for preparation, pinning and render lookup. */
export function brushTipResource(id: TipMaskId, gray?: string, tip?: BrushTip): Omit<BrushPreparationResource,'painter'> {
  if((tip?.profile?.kind==='radialCurveSoftness'||tip?.profile?.kind==='curveRectangleSoftness')){
    brushTipSoftnessLayout(tip)
    return {id:tip.profile.lookup,grain:false,lookup32:true}
  }
  if ((tip?.profile?.kind === 'radialCurve'||tip?.profile?.kind === 'curveRectangle')) {
    radialCurveTextureSide(importedAssetPixels(tip.profile.lookup),tip.profile.resolution)
    return {id:tip.profile.lookup,grain:false,lookup32:true}
  }
  if (tip?.packedImage) return { id, grain: false, gray, packedImage: tip.packedImage }
  if (!gray || !tip?.material || !tip.animation) return {id,grain:false,...(gray ? {gray} : {})}
  let plan=materialPlans.get(tip)
  if(!plan){
    const frames=tip.animation.frames.map((alpha,index)=>({alpha,gray:tip.material!.grayFrames?.[index] ?? tip.material!.gray}))
    const sizes=tip.animation?.geometry&&tip.material?frames.map(frame=>Math.sqrt(importedAssetPixels(frame.alpha).length)):undefined
    plan=materialPackingPlan(frames,Math.sqrt(importedAssetPixels(frames[0].alpha).length),sizes)
    materialPlans.set(tip,plan)
  }
  const index=tip.animation.frames.findIndex((alpha,index)=>alpha===id && (tip.material!.grayFrames?.[index] ?? tip.material!.gray)===gray)
  if(index<0)throw Error('Material frame is absent from its tip plan')
  const view=plan.frames[index]
  return {id,gray,grain:false,materialGroup:view.group,materialChannels:view.channels}
}

/** Matches sampler routes, rather than uploading both formats for every tip. */
export function brushPreparationPlan(brush: BrushDescriptor, capturedErase = !!brush.behavior?.erase): {
  resources: BrushPreparationResource[]
  capabilities: ('stamp' | 'wet' | 'stampImage' | 'wetImage' | 'stampCircleBand' | 'stampCurve' | 'stampEffects' | 'compositeEffects' | 'greater198' | 'native194'|'nativeSpray194' | 'wetCurve' | 'colorSmudge' | 'colorSmudgeTexture' | 'colorSmudgeForeground' | 'colorSmudgeLegacy' | 'colorSmudgeLegacyMinMax172' | 'colorSmudgeLegacyArithmetic175' | 'colorSmudgeLegacyDodgeBurn176' | 'colorSmudgeMean' | 'projectionCanvas' | 'sprayShapes'|'sprayImages'|'spraySources'|'sprayWash'|'requestWash'|'bristleWash'|'sketchLines'|'hatching'|'grid'|'polygonFill'|'canvasEffect'|'filterBrush'|'cloneBrush')[]
} {
  if ((brush.version === 282 || isPixelBinaryMode(brush.behavior?.rendering?.blendMode)) &&
      (!hasPixelBinaryScope(brush) || capturedErase)) throw Error('Invalid Pixel Binary scope')
  if ((brush.version === 268 || isPixelModuloMode(brush.behavior?.rendering?.blendMode)) &&
      (!hasPixelModuloScope(brush) || capturedErase)) throw Error('Invalid Pixel Modulo scope')
  if((brush.version===254||['hsyTint','hsyLuminize','hsyIncreaseSaturation','hsyDecreaseSaturation','hsyIncreaseLuminosity','hsyDecreaseLuminosity'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelHsy254Scope(brush)||capturedErase))throw Error('Invalid PixelHsy254 scope')
  if((brush.version===253||['hslColor','hslHue','hslSaturation','hslIncreaseSaturation','hslDecreaseSaturation','hslLightness','hslIncreaseLightness','hslDecreaseLightness'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelHsl253Scope(brush)||capturedErase))throw Error('Invalid PixelHsl253 scope')
  if((brush.version===252||['hsiColor','hsiHue','hsiSaturation','hsiIncreaseSaturation','hsiDecreaseSaturation','hsiIntensity','hsiIncreaseIntensity','hsiDecreaseIntensity'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelHsi252Scope(brush)||capturedErase))throw Error('Invalid PixelHsi252 scope')
  if((brush.version===251||['hsvColor','hsvHue','hsvSaturation','hsvIncreaseSaturation','hsvDecreaseSaturation','hsvValue','hsvIncreaseValue','hsvDecreaseValue'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelHsv251Scope(brush)||capturedErase))throw Error('Invalid PixelHsv251 scope')
  if((brush.version===250||['easyDodge','easyBurn'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelEasy250Scope(brush)||capturedErase))throw Error('Invalid PixelEasy250 scope')
  if((brush.version===247||['pNormA','pNormB'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelPNorm247Scope(brush)||capturedErase))throw Error('Invalid PixelPNorm247 scope')
  if((brush.version===249||['softLightPhotoshop','softLightIFS','softLightPegtop','shadeIFS','fogDarkenIFS','flatLight','superLight','tintIFS','fogLightenIFS','luminositySAI'].includes(brush.behavior?.rendering?.blendMode??''))&&!(brush.behavior?.rendering?.blendMode==='softLightPhotoshop'&&hasDyna210Scope(brush))&&(!hasPixelSoftVariants249Scope(brush)||capturedErase))throw Error('Invalid PixelSoftVariants249 scope')
  if((brush.version===248||['kritaHardMixSofter','lambertLighting','lambertLightingGamma22','pixelGreater','pixelDestinationIn','pixelDestinationAtop','pixelIn','pixelOut','pixelBumpmap','pixelAlphaDarken','pixelMarker','pixelBehind','pixelCopyRed','pixelCopyGreen','pixelCopyBlue','pixelCombineNormal','pixelTangentNormalMap','pixelCopy','hardOverlay','penumbraA','penumbraB','penumbraC','penumbraD'].includes(brush.behavior?.rendering?.blendMode??''))&&(capturedErase||!(brush.behavior?.rendering?.blendMode==='pixelBehind'&&hasDyna210Scope(brush)||hasPixelPenumbra248Scope(brush))))throw Error('Invalid PixelPenumbra248 scope')
  if((brush.version===246||['interpolation','interpolation2x'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelInterpolation246Scope(brush)||capturedErase))throw Error('Invalid PixelInterpolation246 scope')
  if((brush.version===245||['glow','reflect','heat','freeze','glowHeat','heatGlow','reflectFreeze','freezeReflect','heatGlowFreezeReflectHybrid'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelQuadratic245Scope(brush)||capturedErase))throw Error('Invalid PixelQuadratic245 scope')
  if((brush.version===243||['gammaDark','gammaLight','gammaIllumination'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelGamma243Scope(brush)||capturedErase))throw Error('Invalid PixelGamma243 scope')
  if((brush.version===242||brush.behavior?.rendering?.blendMode==='parallel')&&(capturedErase||!(hasDyna210Scope(brush)||hasPixelParallel242Scope(brush))))throw Error('Invalid PixelParallel242 scope')
  if((brush.version===241||brush.behavior?.rendering?.blendMode==='geometricMean')&&(!hasPixelGeometricMean241Scope(brush)||capturedErase))throw Error('Invalid PixelGeometricMean241 scope')
  if((brush.version===240||brush.behavior?.rendering?.blendMode==='arcTangent')&&(!hasPixelArcTangent240Scope(brush)||capturedErase))throw Error('Invalid PixelArcTangent240 scope')
  if((brush.version===239||brush.behavior?.rendering?.blendMode==='additiveSubtractive')&&(!hasPixelAdditiveSubtractive239Scope(brush)||capturedErase))throw Error('Invalid PixelAdditiveSubtractive239 scope')
  if((brush.version===238||brush.behavior?.rendering?.blendMode==='negation')&&(!hasPixelNegation238Scope(brush)||capturedErase))throw Error('Invalid PixelNegation238 scope')
  if((brush.version===237||['grainMerge','grainExtract'].includes(brush.behavior?.rendering?.blendMode??''))&&(capturedErase||!(hasDyna210Scope(brush)||hasPixelGrain237Scope(brush))))throw Error('Invalid PixelGrain237 scope')
  if((brush.version===236||brush.behavior?.rendering?.blendMode==='allanon')&&(!hasPixelAllanon236Scope(brush,true)||capturedErase))throw Error('Invalid PixelAllanon236 scope')
  if((brush.version===210||brush.dyna)&&!hasDyna210Scope(brush))throw Error('Invalid DynaDraw210 scope')
  if ((brush.version === 211 || brush.tip.alphaThreshold?.alignment)
    && !(brush.version === 190 && hasIndependentMask190Scope(brush))
    && !hasPixelAlignment211Scope(brush)) throw Error('Invalid Pixel outline alignment scope')
  if(brush.version===260&&capturedErase)throw Error('Master mask260 erase override is not supported')
  if((brush.version===262||isTimedImageStampErase(brush))&&(!hasImageStampErase262Scope(brush)||!capturedErase))throw Error('Invalid IMAGESTAMP erase262 preparation scope')
  if(brush.version===266&&(!hasHatchingNoisyWash266Candidate(brush)||capturedErase!==!!brush.behavior?.erase))throw Error('Invalid Hatching noisy Wash266 preparation scope')
  if(brush.version===267&&!hasHatchingTextureWash267Candidate(brush))throw Error('Invalid Hatching texture Wash267 preparation scope')
  if(brush.version===265&&(!hasHatchingMaskWash265Candidate(brush)||capturedErase!==!!brush.behavior?.erase))throw Error('Invalid Hatching mask Wash265 preparation scope')
  if(brush.version===263&&(!hasHatchingOpaqueWash263Scope(brush)||capturedErase!==!!brush.behavior?.erase))throw Error('Invalid Hatching opaque Wash263 preparation scope')
  if(brush.version===195&&brush.hatching&&brush.behavior?.rendering?.accumulation==='alphaDarken'&&(!hasHatchingTimedWash195Scope(brush)||capturedErase))throw Error('Invalid Hatching timed Wash195 preparation scope')
  const mask190=brush.version===265?hasHatchingMaskWash265Candidate(brush):brush.version===212?hasParticleMask212Candidate(brush):brush.version===202?hasNativePixel202Scope(brush):brush.version===195?hasStationary195Scope(brush):usesNativeSketchSpray(brush)?hasSketchSpray194Scope(brush):usesNativeSmudgeFeatures(brush)?hasColorSmudge193Scope(brush):usesNativeFilterMask(brush)?hasFilterMask192Scope(brush):usesNativePixelMaterials(brush)?isTextureCombinations191Scope(brush):hasIndependentMask190Scope(brush)
  if((brush.version===265||brush.version===202||brush.version===195||brush.version===190||brush.version===260||usesNativePixelMaterials(brush)||usesNativeFilterMask(brush)||usesNativeSmudgeFeatures(brush)||usesNativeSketchSpray(brush))&&!mask190)throw Error('Invalid whole Mask190 preparation scope')
  if(!mask190)assertAnimatedAlphaChild184Ready(brush,capturedErase)
  if(brush.spray&&brush.version===155&&(!hasSprayRectangleNoise155Scope(brush)||capturedErase))throw Error('Invalid Spray rectangle noise155 scope')
  if((brush.mixer?.colorRateComposite==='dodge'||brush.mixer?.colorRateComposite==='burn')&&(!usesNativePixelMaterials(brush)&&!usesNativeSmudgeFeatures(brush)&&(!hasLegacyColorSmudgeDodgeBurn176Scope(brush)||capturedErase)))throw Error('Invalid legacy foreground DodgeBurn176 scope')
  if((brush.mixer?.colorRateComposite==='add'||brush.mixer?.colorRateComposite==='subtract')&&(!usesNativePixelMaterials(brush)&&!usesNativeSmudgeFeatures(brush)&&(!hasLegacyColorSmudgeArithmetic175Scope(brush)||capturedErase)))throw Error('Invalid legacy foreground Arithmetic175 scope')
  if((brush.mixer?.colorRateComposite==='darken'||brush.mixer?.colorRateComposite==='lighten')&&(!usesNativePixelMaterials(brush)&&!usesNativeSmudgeFeatures(brush)&&(!hasLegacyColorSmudgeMinMax172Scope(brush)||capturedErase)))throw Error('Invalid legacy foreground MinMax172 scope')
  if(brush.mixer?.colorRateComposite==='overlay'&&(!usesNativePixelMaterials(brush)&&!usesNativeSmudgeFeatures(brush)&&(!hasLegacyColorSmudgeOverlay154Scope(brush)||capturedErase)))throw Error('Invalid legacy foreground Overlay154 scope')
  if(brush.tangentNormal&&brush.behavior?.rendering?.accumulation==='alphaDarken'&&!hasTangentNormalWash136Scope(brush))throw Error('Invalid Tangent Wash136 scope')
  if(!usesNativePixelMaterials(brush)&&!usesNativeSmudgeFeatures(brush)&&assertTextureGradientWash180Scope(brush)&&capturedErase)throw Error('Texture Gradient Wash180 erase is outside scope')
  const bristleWash=hasBristleWash135Scope(brush)
  if(brush.bristle&&brush.behavior?.rendering?.accumulation==='alphaDarken'&&!bristleWash)throw Error('Invalid Bristle Wash135 scope')
  const particleWash=hasParticleWideScope(brush)&&brush.behavior?.rendering?.accumulation==='alphaDarken'||hasParticleWash134Scope(brush)||brush.version===212&&mask190
  if(brush.particle&&brush.behavior?.rendering?.accumulation==='alphaDarken'&&!particleWash)throw Error('Invalid Particle Wash134 scope')
  const sprayWash=hasSprayWash133Scope(brush)||usesNativeSketchSpray(brush)&&!!brush.spray&&brush.behavior?.rendering?.accumulation==='alphaDarken'
  if(brush.spray&&brush.behavior?.rendering?.accumulation==='alphaDarken'&&(!sprayWash||!isBrushSpray(brush.spray)))throw Error('Invalid Spray Wash133 scope')
  if(!mask190&&assertIndependentLightness128(brush)&&brush.tip.animation)materialPlans.delete(brush.tip)
  // New123 inputs validate before touching the existing descriptor plan cache.
  // A fresh metadata plan avoids stale rows for direct mutable test/API inputs.
  if(assertEqualLightnessGih123(brush,mask190)||assertUnequalLightnessGih124(brush,mask190))materialPlans.delete(brush.tip)
  if(!usesNativeFilterMask(brush))usesColorSmudgeTexture(brush)
  textureMaterialKind(brush)
  assertTextureLightnessWash171Planes(brush)
  assertTextureGradientWash180Planes(brush)
  if(brush.sketch?.maskSignal==='gih-alpha-v1'&&brush.tip.animation?.mode==='angular'&&(!hasSketchAngularGih182Scope(brush)||capturedErase))throw Error('Invalid Sketch182 angular scope')
  if(brush.sketch?.maskSignal==='procedural-standard-v1'||brush.sketch?.maskSignal==='gih-alpha-v1')prepareSketchMask(brush)
  if(usesVariableGih(brush.tip))prepareVariableGih(brush,mask190)
  const capabilities = new Set<'stamp' | 'wet' | 'stampImage' | 'wetImage' | 'stampCircleBand' | 'stampCurve' | 'stampEffects' | 'compositeEffects' | 'greater198' | 'native194'|'nativeSpray194' | 'wetCurve' | 'colorSmudge' | 'colorSmudgeTexture' | 'colorSmudgeForeground' | 'colorSmudgeLegacy' | 'colorSmudgeLegacyMinMax172' | 'colorSmudgeLegacyArithmetic175' | 'colorSmudgeLegacyDodgeBurn176' | 'colorSmudgeMean' | 'projectionCanvas' | 'sprayShapes'|'sprayImages'|'spraySources'|'sprayWash'|'requestWash'|'bristleWash'|'sketchLines'|'hatching'|'grid'|'polygonFill'|'canvasEffect'|'filterBrush'|'cloneBrush'>()
  const pathComposite=brush.experiment?.composite??brush.curveTrace?.composite??brush.cloneSourceOrigin?.composite??brush.bristle?.composite??brush.hatching?.composite
  if(pathComposite)capabilities.add(pathComposite==='dissolve'?'greater198':'compositeEffects')
  if(brush.markerComposite)capabilities.add(markerCompositeProgram(brush.markerComposite))
  if(brush.particle?.composite)capabilities.add(brush.particle.composite==='dissolve'?'greater198':'compositeEffects')
  if(usesNativeSketchSpray(brush)){capabilities.add('native194');if(brush.spray)capabilities.add('nativeSpray194')}
  if((brush.behavior?.rendering?.blendMode==='hardMixPhotoshop'||brush.behavior?.rendering?.blendMode==='kritaHardMix'||brush.behavior?.rendering?.blendMode==='allanon'||brush.behavior?.rendering?.blendMode==='grainMerge'||brush.behavior?.rendering?.blendMode==='grainExtract'||brush.behavior?.rendering?.blendMode==='negation'||brush.behavior?.rendering?.blendMode==='additiveSubtractive'||brush.behavior?.rendering?.blendMode==='arcTangent'||brush.behavior?.rendering?.blendMode==='geometricMean'||brush.behavior?.rendering?.blendMode==='parallel'||brush.behavior?.rendering?.blendMode==='gammaDark'||brush.behavior?.rendering?.blendMode==='gammaLight'||brush.behavior?.rendering?.blendMode==='gammaIllumination'||brush.behavior?.rendering?.blendMode==='glow'||brush.behavior?.rendering?.blendMode==='reflect'||brush.behavior?.rendering?.blendMode==='heat'||brush.behavior?.rendering?.blendMode==='freeze'||brush.behavior?.rendering?.blendMode==='glowHeat'||brush.behavior?.rendering?.blendMode==='heatGlow'||brush.behavior?.rendering?.blendMode==='reflectFreeze'||brush.behavior?.rendering?.blendMode==='freezeReflect'||brush.behavior?.rendering?.blendMode==='heatGlowFreezeReflectHybrid'||brush.behavior?.rendering?.blendMode==='interpolation'||brush.behavior?.rendering?.blendMode==='interpolation2x'||brush.behavior?.rendering?.blendMode==='kritaHardMixSofter'||brush.behavior?.rendering?.blendMode==='lambertLighting'||brush.behavior?.rendering?.blendMode==='lambertLightingGamma22'||brush.behavior?.rendering?.blendMode==='pixelGreater'||brush.behavior?.rendering?.blendMode==='pixelDestinationIn'||brush.behavior?.rendering?.blendMode==='pixelDestinationAtop'||brush.behavior?.rendering?.blendMode==='pixelIn'||brush.behavior?.rendering?.blendMode==='pixelOut'||brush.behavior?.rendering?.blendMode==='pixelBumpmap'||brush.behavior?.rendering?.blendMode==='pixelAlphaDarken'||brush.behavior?.rendering?.blendMode==='pixelMarker'||brush.behavior?.rendering?.blendMode==='pixelBehind'||brush.behavior?.rendering?.blendMode==='pixelCopyRed'||brush.behavior?.rendering?.blendMode==='pixelCopyGreen'||brush.behavior?.rendering?.blendMode==='pixelCopyBlue'||brush.behavior?.rendering?.blendMode==='pixelCombineNormal'||brush.behavior?.rendering?.blendMode==='pixelTangentNormalMap'||brush.behavior?.rendering?.blendMode==='pixelCopy'||brush.behavior?.rendering?.blendMode==='hardOverlay'||brush.behavior?.rendering?.blendMode==='penumbraA'||brush.behavior?.rendering?.blendMode==='penumbraB'||brush.behavior?.rendering?.blendMode==='penumbraC'||brush.behavior?.rendering?.blendMode==='penumbraD'||brush.behavior?.rendering?.blendMode==='softLightPhotoshop'||brush.behavior?.rendering?.blendMode==='softLightIFS'||brush.behavior?.rendering?.blendMode==='softLightPegtop'||brush.behavior?.rendering?.blendMode==='shadeIFS'||brush.behavior?.rendering?.blendMode==='fogDarkenIFS'||brush.behavior?.rendering?.blendMode==='flatLight'||brush.behavior?.rendering?.blendMode==='superLight'||brush.behavior?.rendering?.blendMode==='tintIFS'||brush.behavior?.rendering?.blendMode==='fogLightenIFS'||brush.behavior?.rendering?.blendMode==='luminositySAI'||brush.behavior?.rendering?.blendMode==='pNormA'||brush.behavior?.rendering?.blendMode==='pNormB'||brush.behavior?.rendering?.blendMode==='easyDodge'||brush.behavior?.rendering?.blendMode==='easyBurn'||brush.behavior?.rendering?.blendMode==='hsiColor'||brush.behavior?.rendering?.blendMode==='hsiHue'||brush.behavior?.rendering?.blendMode==='hsiSaturation'||brush.behavior?.rendering?.blendMode==='hsiIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsiDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsiIntensity'||brush.behavior?.rendering?.blendMode==='hsiIncreaseIntensity'||brush.behavior?.rendering?.blendMode==='hsiDecreaseIntensity'||isPixelModuloMode(brush.behavior?.rendering?.blendMode)||isPixelBinaryMode(brush.behavior?.rendering?.blendMode)||brush.behavior?.rendering?.blendMode==='hsyTint'||brush.behavior?.rendering?.blendMode==='hsyLuminize'||brush.behavior?.rendering?.blendMode==='hsyIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsyDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsyIncreaseLuminosity'||brush.behavior?.rendering?.blendMode==='hsyDecreaseLuminosity'||brush.behavior?.rendering?.blendMode==='hslColor'||brush.behavior?.rendering?.blendMode==='hslHue'||brush.behavior?.rendering?.blendMode==='hslSaturation'||brush.behavior?.rendering?.blendMode==='hslIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hslDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hslLightness'||brush.behavior?.rendering?.blendMode==='hslIncreaseLightness'||brush.behavior?.rendering?.blendMode==='hslDecreaseLightness'||brush.behavior?.rendering?.blendMode==='hsvColor'||brush.behavior?.rendering?.blendMode==='hsvHue'||brush.behavior?.rendering?.blendMode==='hsvSaturation'||brush.behavior?.rendering?.blendMode==='hsvIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsvDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsvValue'||brush.behavior?.rendering?.blendMode==='hsvIncreaseValue'||brush.behavior?.rendering?.blendMode==='hsvDecreaseValue'))capabilities.add('compositeEffects')
  if(brush.behavior?.rendering?.pixelComposite==='greater'||brush.behavior?.rendering?.pixelComposite==='dissolve')capabilities.add('greater198')
  if(brush.experiment||brush.dyna){capabilities.add('polygonFill');capabilities.add('sketchLines')}
  if(bristleWash||brush.bristle?.composite||hasCurveWash227Scope(brush)||brush.curveTrace&&(brush.curveTrace.composite||brush.behavior?.rendering?.blendMode!=='normal')||usesNativeSketchSpray(brush)&&brush.sketch&&brush.behavior?.rendering?.accumulation==='alphaDarken')capabilities.add('bristleWash')
  if(particleWash)capabilities.add('requestWash')
  else if(brush.particle){capabilities.add('sketchLines');capabilities.add('sprayShapes')}
  if(brush.clone)capabilities.add('cloneBrush')
  if(brush.filter)capabilities.add('filterBrush')
  if(brush.deform)capabilities.add('canvasEffect')
  if(brush.grid)capabilities.add('grid')
  if(brush.hatching)capabilities.add('hatching')
  if(brush.sketch||brush.bristle&&(!bristleWash||brush.bristle.version===2||!brush.bristle.antialias&&!brush.bristle.compositing)||brush.curveTrace||(brush.version===195||brush.version===209||brush.version===273)&&brush.tangentNormal?.sharpnessChecked)capabilities.add('sketchLines')
  if(sprayWash)capabilities.add('sprayWash')
  else if(brush.spray&&(brush.spray.color.sampleInput||brush.spray.color.mixBackground||brush.spray.color.fillBackground))capabilities.add('spraySources')
  else if(brush.spray?.particle.image)capabilities.add('sprayImages')
  else if(brush.spray && brush.spray.particle.shape!=='tip')capabilities.add('sprayShapes')
  if(usesNativeSmudgeFeatures(brush)||usesNativePixelMaterials(brush)&&brush.model==='mixer'&&brush.texture?.application)capabilities.add('colorSmudgeTexture')
  else if(brush.mixer?.algorithm)capabilities.add(brush.texture?.application&&['darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop'].includes(brush.texture.application.mode)?'colorSmudgeTexture':['grainMerge','grainExtract','negation','erase'].includes(brush.mixer.colorRateComposite ?? '')?'colorSmudgeForeground':'colorSmudge')
  else if(brush.mixer?.colorRateComposite==='dodge'||brush.mixer?.colorRateComposite==='burn')capabilities.add('colorSmudgeLegacyDodgeBurn176')
  else if(brush.mixer?.colorRateComposite==='add'||brush.mixer?.colorRateComposite==='subtract')capabilities.add('colorSmudgeLegacyArithmetic175')
  else if(brush.mixer?.colorRateComposite==='darken'||brush.mixer?.colorRateComposite==='lighten')capabilities.add('colorSmudgeLegacyMinMax172')
  else if(['multiply','screen','erase','overlay'].includes(brush.mixer?.colorRateComposite ?? '')){if(brush.mixer?.colorRateComposite==='overlay'&&!hasLegacyColorSmudgeOverlay154Scope(brush))throw Error('Invalid legacy foreground Overlay154 scope');capabilities.add('colorSmudgeLegacy')}
  if(brush.mixer?.source==='projectionCanvas')capabilities.add('projectionCanvas')
  if(brush.mixer?.sampling?.mode==='adaptiveMean')capabilities.add('colorSmudgeMean')
  const resources = new Map<string, BrushPreparationResource>()
  const add = (painter: 'stamp' | 'wet', id: TipMaskId | BrushTextureId | undefined, grain = false, discrete = false, gray?: string, tip?: BrushTip, colorPlanes?:readonly [string,string,string], compactPatternSide?:number) => {
    if (id) {
      if (!grain && tip?.imageSampling) {
        for (const nativeImage of nativeImageBank(id as TipMaskId, tip)) {
          const resource: BrushPreparationResource = { painter, id, grain: false, nativeImage }
          resources.set(`${painter}:${brushTextureResourceKey(resource)}`, resource)
        }
        return
      }
      if(colorPlanes&&tip?.color&&'gradient'in tip.color&&tip.color.gradient.sampling==='filteredGray-v1'){
        const source:BrushPreparationResource={painter,id,grain:false,colorPlanes,packedImage:tip.packedImage,gradientSource:true},palette:BrushPreparationResource={painter,id,grain:false,gradientPalette:true}
        resources.set(`${painter}:${brushTextureResourceKey(source)}`,source);resources.set(`${painter}:${brushTextureResourceKey(palette)}`,palette);return
      }
      const resource:BrushPreparationResource=colorPlanes ? {painter,id,grain:false,colorPlanes,packedImage:tip?.packedImage,...(tip?.color&&'gradient' in tip.color?{gradientMap:true as const}:{})} : {painter,...(grain ? {id,grain,...(discrete ? {discrete:true as const} : {}),...(compactPatternSide ? {compactPatternSide} : {})} : brushTipResource(id as TipMaskId,gray,tip))}
      resources.set(`${painter}:${brushTextureResourceKey(resource)}`,resource)
    }
  }
  const visit = (b: BrushDescriptor, painter: 'stamp' | 'wet', covered = false) => {
    if(mask190&&usesVariableGih(b.tip))prepareVariableGih(b,true)
    if(mask190){assertEqualLightnessGih123(b,true);assertUnequalLightnessGih124(b,true)}
    // Source143 is CPU initialization data, never a GPU sampler or lease.
    assertBristleSource143Ready(b)
    if(b.texture?.application&&['colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop'].includes(b.texture.application.mode)){
      if(b.version<105||b!==brush&&!(mask190&&b===brush.behavior?.dual?.brush))throw Error('Texture105 requires a prepared Pixel brush')
      if(usesNativeFilterMask(b)&&mask190){/* Native Filter uses the existing scalar alpha texture shader. */}
      else if(b.model==='mixer')usesColorSmudgeTexture(b)
      else if(!hasCloneTexture218Scope(b)&&!hasTangentTexture295Scope(b)&&!hasHatchingTexture222Scope(b)&&!hasHatchingTextureWash267Candidate(b)&&!hasHatchingMaskWash265Candidate(b)&&(b.model!=='stamp'||b.behavior?.dual&&!mask190||['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>b[k as keyof BrushDescriptor]!==undefined)))throw Error('Texture105 requires root Pixel or modern MASK')
    }
    if(b.bristle?.version===2&&b.bristle.ink.useSaturation){
      if(painter!=='stamp'||!b.bristle.saturationLookup)throw Error('Compiled Bristle saturation requires the stamp renderer')
      const resource:BrushPreparationResource={painter,id:b.bristle.saturationLookup.asset,grain:false,bristleSaturation:b.bristle}
      resources.set(`${painter}:${brushTextureResourceKey(resource)}`,resource)
    }
    if(!mask190&&b.behavior?.dual&&usesVariableGih(b.behavior.dual.brush.tip))throw Error('Variable GIH child is unsupported')
    if(usesPixelOriginalRgba(b)){assertPixelOriginalRgba(b,mask190);if(b.tip.animation&&b.tip.color&&'gradient'in b.tip.color)pixelOriginalRgbaFrames(b,mask190)}
    if(!mask190&&b.behavior?.dual&&usesPixelOriginalRgba(b.behavior.dual.brush))throw Error('Pixel original RGBA child is not supported')
    if(painter!=='stamp'&&b.texture?.eraseId){
      if(b!==brush||(usesNativePixelMaterials(b)||usesNativeSmudgeTexture(b)||usesNativeSmudgeFeatures(b)?!mask190:!hasSmudgeTextureErase131Scope(b)))throw Error('Texture erase variants require the stamp renderer or closed modern MASK131')
      const ids=[...(usesNativeSmudgeFeatures(b)&&b.tip.kind!=='bitmap'?[]:[b.tip.kind==='bitmap'?b.tip.mask:undefined]),b.texture.id,b.texture.eraseId]
      const sides=ids.map(id=>id?.startsWith('asset:')?Math.sqrt(importedAssetPixels(id).length):NaN)
      if(sides.some(side=>!Number.isInteger(side)||side<2||side>(usesNativePixelMaterials(b)||usesNativeSmudgeTexture(b)||usesNativeSmudgeFeatures(b)?2048:512)||(side&(side-1))!==0)||sides[sides.length-2]!==sides[sides.length-1])throw Error('Texture erase131 requires bounded paired CAS')
    }
    const newMask=(tip:BrushTip)=>tip.profile?.kind==='gaussian2D'||tip.profile?.kind==='curveRectangle'||tip.profile?.kind==='curveRectangleSoftness'
    if(!mask190&&newMask(b.tip)&&(painter!=='stamp'||b.model!=='stamp'||b.tip.autoNoise&&(b.version<(b.tip.autoShape?296:98)||b.spray&&!hasSprayRectangleNoise155Scope(b))||b.behavior?.dual))throw Error('New rectangle profiles require an unpaired stamp without noise')
    if(!mask190&&b.behavior?.dual&&newMask(b.behavior.dual.brush.tip))throw Error('New rectangle child profiles are not supported')
    if(!mask190&&b.behavior?.dual?.brush.tip.autoNoise)throw Error('Child Auto-mask noise is not supported')
    if(b.tip.autoNoise&&painter!=='stamp'&&!usesNativeSmudgeFeatures(b))throw Error('Auto-mask noise requires the stamp renderer')
    if (b.tip.profile?.kind === 'circleBand') {
      if (painter !== 'stamp' || b.behavior?.rendering?.accumulation !== 'maxAlpha') throw Error('Circle band requires stamp max-alpha accumulation')
      capabilities.add('stampCircleBand')
    }
    if(!usesNativeSmudgeFeatures(b)&&painter==='wet'&&(b.tip.autoShape||b.behavior?.dual?.sampling!=='independent'&&b.behavior?.dual?.brush.tip.autoShape))throw Error('Auto spikes require the stamp renderer')
    if(!usesNativeSmudgeFeatures(b)&&painter==='wet'&&(b.tip.profile?.kind==='radialCurveSoftness'||b.behavior?.dual?.sampling!=='independent'&&b.behavior?.dual?.brush.tip.profile?.kind==='radialCurveSoftness'))throw Error('Dynamic radial softness requires the stamp renderer')
    if(!usesNativeSmudgeFeatures(b)&&b.tip.profile?.kind==='gaussian' && painter==='wet') throw Error('Procedural tip profile requires the stamp renderer')
    if(b.tip.material && painter==='wet' && !b.mixer?.paintThickness) throw Error('Lightness tip material requires a material renderer')
    const inline = b.behavior?.dual?.sampling !== 'independent' ? b.behavior?.dual?.brush : undefined
    if (!covered) {
      const curve = !!b.tip.autoShape || !!inline?.tip.autoShape || b.tip.profile?.kind === 'radialCurve' || b.tip.profile?.kind === 'radialCurveSoftness' || inline?.tip.profile?.kind === 'radialCurve' || inline?.tip.profile?.kind === 'radialCurveSoftness'
      if(painter==='stamp'&&(b.texture?.material||brushUsesStampEffects(b)))capabilities.add('stampEffects')
      else if (curve) capabilities.add(painter === 'stamp' ? 'stampCurve' : 'wetCurve')
      else {
        if (b.tip.imageSampling || inline?.tip.imageSampling) capabilities.add(painter === 'stamp' ? 'stampImage' : 'wetImage')
        if (painter === 'stamp'
          ? b.tip.kind === 'procedural' && b.tip.profile?.kind !== 'circleBand' || inline?.tip.kind === 'procedural'
          : b.tip.profile?.kind === 'standard' || inline?.tip.profile?.kind === 'standard') capabilities.add(painter)
      }
    }
    if(usesNativeSketchSpray(b)&&b.sketch){
      prepareSketchMask(b)
      add('stamp','cloud',true)
      add('stamp','grit',true)
      const dual=b.behavior?.dual
      if(dual?.sampling==='independent')visit(dual.brush,'stamp')
      return
    }
    const frames=b.tip.animation?.frames ?? (brushTipSamplerId(b.tip) ? [brushTipSamplerId(b.tip)!] : [])
    frames.forEach((id,index)=>{
      const gray=b.tip.material?.grayFrames?.[index] ?? b.tip.material?.gray
      const colorPlanes=(painter==='wet' && b.mixer?.paintThickness || usesNativeSketchSpray(b)&&b.spray)&&gray ? [gray,gray,gray] as const : brushTipColorPlanes(b.tip,index)
      add(painter,id,false,false,gray,b.tip,colorPlanes)
    })
    if(b.texture?.material){
      const maskChild=mask190&&brush.behavior?.dual?.sampling==='independent'&&brush.behavior.dual.brush===b
      if(!textureMaterialKind(b,false,maskChild)||painter!=='stamp')throw Error('Invalid texture material preparation scope')
      const resource:BrushPreparationResource={painter,id:b.texture.id,grain:true,discrete:true,patternAlpha:b.texture.material.alpha,patternSize:b.texture.patternSize}
      resources.set(`${painter}:${brushTextureResourceKey(resource)}`,resource)
      if(b.texture.eraseId&&b.texture.material.eraseAlpha){const erased:BrushPreparationResource={...resource,id:b.texture.eraseId,patternAlpha:b.texture.material.eraseAlpha};resources.set(`${painter}:${brushTextureResourceKey(erased)}`,erased)}
      if(b.texture.material.kind==='gradient'){const palette:BrushPreparationResource={painter,id:b.texture.id,grain:false,gradientPalette:true};resources.set(`${painter}:${brushTextureResourceKey(palette)}`,palette)}
    } else {
      const id = textureEraseId(b.texture,capturedErase)
      add(painter,id,true,!!b.texture?.application,undefined,undefined,undefined,painter === 'stamp' ? compactStampPatternSide(b.texture,id) : undefined)
    }
    if (painter === 'stamp') { add('stamp', 'cloud', true); add('stamp', 'grit', true) }
    const dual = b.behavior?.dual
    if (!dual) return
    if (dual.sampling === 'independent') visit(dual.brush, 'stamp')
    else if (painter === 'stamp') visit(dual.brush, 'stamp', true)
    else {
      if(dual.brush.texture?.eraseId)throw Error('Texture erase variants require the stamp renderer')
      if(dual.brush.tip.profile?.kind==='gaussian') throw Error('Procedural dual profile requires the stamp renderer')
      if(dual.brush.tip.material) throw Error('Lightness dual material requires the stamp renderer')
      for (const id of dual.brush.tip.animation?.frames ?? (brushTipSamplerId(dual.brush.tip) ? [brushTipSamplerId(dual.brush.tip)!] : [])) add('wet', id, false, false, undefined, dual.brush.tip)
      if(dual.brush.texture?.application)add('wet',textureEraseId(dual.brush.texture,capturedErase),true,true)
    }
  }
  // Legacy filter masks and the selected native mask paths use the stamp renderer.
  const usesStampFilterMask = brush.filter?.version === 1 ||
    (mask190 && ((brush.version === 195 && !!brush.filter) || usesNativeFilterMask(brush))) ||
    hasFilterBitmapMaskScope(brush)
  const painter = brush.model === 'mixer' && !usesStampFilterMask ? 'wet' : 'stamp'
  visit(brush, painter, sprayWash || particleWash || bristleWash)
  return { resources: [...resources.values()], capabilities: [...capabilities] }
}

export function brushPreparationResources(brush: BrushDescriptor, capturedErase?:boolean): BrushPreparationResource[] {
  return brushPreparationPlan(brush,capturedErase).resources
}

export function brushPreparationBytes(resources: readonly BrushPreparationResource[], size: (id: string) => number): number {
  return resources.reduce((total, resource) => {
    if (resource.bristleSaturation) return total+BRISTLE_SATURATION_GPU_BYTES
    if(resource.gradientPalette)return total+1024
    if (resource.packedImage) {
      const { width, height } = packedTipTextureSize(resource.packedImage)
      return total + width * height * 4
    }
    if (resource.colorPlanes) return total + size(resource.id) ** 2 * 4
    if (resource.compactPatternSide) return total + resource.compactPatternSide ** 2 * 4
    if (resource.lookup32) return total + size(resource.id) ** 2
    if (resource.nativeImage) return total + resource.nativeImage.width * resource.nativeImage.height * 4
    if(resource.materialGroup)return total+materialGroupBytes(resource.materialGroup).gpu
    let side = size(resource.id), bytes = 0
    while (side >= 1) { bytes += side * side * 4; if(resource.discrete)break; side = Math.floor(side / 2) }
    return total + bytes
  }, 0)
}

/** One static alpha tip and the two built-in grains may occupy an exclusive
 * draw group. Keep the original mip chain for the sampled mask. */
export function isLargeStaticAlphaGroup(brush: BrushDescriptor, resources: readonly BrushPreparationResource[], maximumTextureSide: number): boolean {
  const size = (id: string) => Math.sqrt(importedAssetPixels(id).length)
  const {tip} = brush
  if (brush.model !== 'stamp' || tip.kind !== 'bitmap' || !tip.mask?.startsWith('asset:') ||
      tip.animation || tip.material || tip.color || tip.packedImage || tip.imageSampling ||
      brush.behavior?.dual || !Number.isFinite(maximumTextureSide) || maximumTextureSide < 2048 || size(tip.mask) !== 2048) return false
  const maskKey = `t:${tip.mask}`
  const keys = new Set([maskKey, 'g:cloud', 'g:grit'])
  return resources.length === keys.size && resources.every(resource =>
    resource.painter === 'stamp' && keys.delete(brushTextureResourceKey(resource)))
}

export function brushSelectionFitsBudget(brush: BrushDescriptor, resources: readonly BrushPreparationResource[], maximumTextureSide: number): boolean {
  const size = (id: string) => id.startsWith('asset:') ? Math.sqrt(importedAssetPixels(id).length) : 256
  return brushPreparationBytes(resources, size) + brushPreparationTransientBytes(resources) <= BRUSH_PREPARATION_BYTES ||
    isLargeStaticAlphaGroup(brush, resources, maximumTextureSide)
}

/** Large native Lightness tensors keep immutable source planes on CPU and
 * prepare only one frame plus static textures on GPU. Each requested frame is
 * subsequently protected and loaded by the existing wet-texture LRU. */
export function streamingSmudgeResources(brush:BrushDescriptor,resources:readonly BrushPreparationResource[],maximumTextureSide:number):BrushPreparationResource[] {
 const animation=brush.tip.animation
 if(!usesNativeSmudgeFeatures(brush)||brush.model!=='mixer'||brush.mixer?.algorithm!=='krita-mask'||!brush.mixer.paintThickness||brush.tip.material?.kind!=='lightness'||(!animation||(animation.mode!=='dimensions'&&animation.mode!=='random'))||animation.frames.length<2||animation.geometry||brush.tip.color||brush.behavior?.dual||brush.texture?.material)return [...resources]
 const assetSize=(id:string)=>id.startsWith('asset:')?Math.sqrt(importedAssetPixels(id).length):256
 if(brushPreparationBytes(resources,assetSize)+brushPreparationTransientBytes(resources)<=BRUSH_PREPARATION_BYTES)return [...resources]
 const frames=resources.filter(r=>r.painter==='wet'&&!r.grain&&!!r.colorPlanes),fixed=resources.filter(r=>!(r.painter==='wet'&&!r.grain&&r.colorPlanes))
 if(!Number.isFinite(maximumTextureSide)||maximumTextureSide<2||!frames.length||frames.some(r=>r.nativeImage||r.lookup32||r.gradientLut||r.colorPlanes?.length!==3))throw Error('Invalid streaming smudge frame inventory')
 const size=(id:string)=>id.startsWith('asset:')?Math.sqrt(importedAssetPixels(id).length):256
 const fixedBytes=brushPreparationBytes(fixed,size)
 for(const frame of frames){
  const side=size(frame.id)
  if(!Number.isSafeInteger(fixedBytes)||!Number.isInteger(side)||side<2||side>maximumTextureSide||(side&(side-1))!==0||frame.colorPlanes!.some(id=>size(id)!==side)||fixedBytes+brushPreparationBytes([frame],size)+brushPreparationTransientBytes([...fixed,frame])>BRUSH_PREPARATION_BYTES)throw Error('Streaming smudge frame exceeds the texture budget')
 }
 return [...fixed,frames[0]]
}

/** Stream large independent Pixel-mask Lightness pages through the existing
 * per-dab protected texture LRU. Only the first page and static resources are
 * leased; validate room for that page plus any subsequently selected page. */
export function isStreamingMaskBrush(brush:BrushDescriptor):boolean {
 const animation=brush.tip.animation,child=brush.behavior?.dual?.brush
 return (hasIndependentMask190Scope(brush)||hasNativePixel202Scope(brush))&&brush.tip.material?.kind==='lightness'&&(animation?.mode==='dimensions'||animation?.mode==='random')&&animation.frames.length>1&&!animation.geometry&&!brush.tip.color&&!brush.texture?.material&&(!child||['procedural','bitmap'].includes(child.tip.kind)&&!child.tip.color&&!child.tip.material&&!child.texture)
}
export function streamingMaskResources(brush:BrushDescriptor,resources:readonly BrushPreparationResource[],maximumTextureSide:number):BrushPreparationResource[] {
 const animation=brush.tip.animation
 if(!isStreamingMaskBrush(brush)||!animation)return [...resources]
 const assetSize=(id:string)=>id.startsWith('asset:')?Math.sqrt(importedAssetPixels(id).length):256
 if(brushPreparationBytes(resources,assetSize)+brushPreparationTransientBytes(resources)<=BRUSH_PREPARATION_BYTES)return [...resources]
 const ids=new Set<string>(animation.frames),pages=resources.filter(r=>r.painter==='stamp'&&!!r.materialGroup&&r.materialGroup.frames.every(f=>ids.has(f.alpha))),fixed=resources.filter(r=>!pages.includes(r))
 if(!Number.isFinite(maximumTextureSide)||maximumTextureSide<2||!pages.length||pages.some(r=>!r.materialGroup||r.materialGroup.size>maximumTextureSide||r.materialGroup.frames.some(f=>!ids.has(f.alpha)))||animation.frames.some(id=>!pages.some(p=>p.materialGroup!.frames.some(f=>f.alpha===id))))throw Error('Invalid streaming mask frame inventory')
 const size=(id:string)=>id.startsWith('asset:')?Math.sqrt(importedAssetPixels(id).length):256
 const sorted=[...pages].sort((a,b)=>brushPreparationBytes([b],size)-brushPreparationBytes([a],size)),working=[...fixed,...sorted.slice(0,2)]
 if(brushPreparationBytes(working,size)+brushPreparationTransientBytes(working)>BRUSH_PREPARATION_BYTES)throw Error('Streaming mask frames exceed the texture budget')
 return [...fixed,pages[0]]
}

/** Native policy promises a complete finite working bank, never a legacy
 * lazy-upload fallback after readiness reported an oversized skip. */
export function assertNativeImageAdmission(resources: readonly BrushPreparationResource[], maximumTextureSide: number): void {
  if (!resources.some(resource => resource.canvasPattern||resource.packedImage||resource.nativeImage || resource.lookup32 || resource.bristleSaturation || resource.gradientSource || resource.gradientPalette || resource.patternAlpha)) return
  const bytes = brushPreparationBytes(resources, id => id.startsWith('asset:') ? Math.sqrt(importedAssetPixels(id).length) : 256)
  if (bytes+brushPreparationTransientBytes(resources) > BRUSH_PREPARATION_BYTES) throw Error('Native image bank exceeds the brush texture budget')
  for (const resource of resources) {
    if (resource.packedImage) {
      const ids = [resource.id, resource.gray, ...(resource.colorPlanes ?? [])]
      for (const id of ids) {
        if (id !== undefined) assertPackedTipPlane(resource.packedImage, importedAssetPixels(id).length)
      }
      const { width, height } = packedTipTextureSize(resource.packedImage)
      if (!Number.isFinite(maximumTextureSide) || width > maximumTextureSide || height > maximumTextureSide) {
        throw new Error(`Packed tip texture ${width}×${height} exceeds GPU limit ${maximumTextureSide}`)
      }
    }
    if(resource.canvasPattern&&(!Number.isFinite(maximumTextureSide)||Math.sqrt(importedAssetPixels(resource.id).length)>maximumTextureSide))throw Error('Canvas pattern exceeds GPU dimension limit')
    if(resource.patternAlpha&&Math.sqrt(importedAssetPixels(resource.id).length)>maximumTextureSide)throw Error('Lightness pattern exceeds GPU dimension limit')
    if(resource.gradientPalette&&maximumTextureSide<256||resource.gradientSource&&!resource.packedImage&&Math.sqrt(importedAssetPixels(resource.id).length)>maximumTextureSide)throw Error('Filtered-gradient resources exceed GPU dimension limit')
    if(resource.bristleSaturation&&(!Number.isFinite(maximumTextureSide)||maximumTextureSide<1024))throw Error('Bristle saturation exceeds GPU texture dimension limit')
    if (resource.lookup32 && (!Number.isFinite(maximumTextureSide) || Math.sqrt(importedAssetPixels(resource.id).length)/2 > maximumTextureSide)) throw Error('Radial curve exceeds GPU texture dimension limit')
    const image = resource.nativeImage
    if (!image) continue
    if (!Number.isFinite(maximumTextureSide) || image.width > maximumTextureSide || image.height > maximumTextureSide) throw Error('Native image bank exceeds the GPU texture dimension limit')
    if (image.nativeWidth > 4096 || image.nativeHeight > 4096 || image.width * image.height > 4 * 1024 * 1024) throw Error('Native image bank exceeds the CPU derivative dimensions budget')
  }
}

/** Cheap metadata-only batch pin plan; CPU mip arrays are not built here. */
export function brushTextureLeaseResources(brush: BrushDescriptor, painter: 'stamp' | 'wet'): { key: string; bytes: number }[] {
  return brushTextureLeasePlan(brushPreparationResources(painter === 'stamp' && brush.model === 'mixer' ? { ...brush, model: 'stamp' } : brush), painter)
}

/** Reuse a single paint-local plan for admission and pinning. */
export function brushTextureLeasePlan(resources: readonly BrushPreparationResource[], painter: 'stamp' | 'wet'): { key: string; bytes: number }[] {
  return resources.filter(resource => resource.painter === painter)
    .map(resource => ({ key: brushTextureResourceKey(resource), bytes: brushPreparationBytes([resource], id => id.startsWith('asset:') ? Math.sqrt(importedAssetPixels(id).length) : 256) }))
}

type PreparationOutcome = { result: BrushPreparationResult } | { error: unknown }
interface PreparationSubscriber {
  finish: (outcome: PreparationOutcome) => void
  progress?: (done: number, total: number) => void
}
interface PreparationRun {
  key?: string
  done: number
  total: number
  finished: boolean
  subscribers: Set<PreparationSubscriber>
  finish: (outcome: PreparationOutcome) => void
}
const cancelledPreparation: PreparationOutcome = { result: { status: 'cancelled' } }

/** One upload per frame. A selected immutable preset may share its work, but
 * each caller owns its cancellation/progress subscription. No stroke state.
 */
export class BrushPreparation {
  private active?: PreparationRun
  cancel(): void { this.active?.finish(cancelledPreparation) }

  private subscribe(run: PreparationRun, options: BrushPreparationOptions): Promise<BrushPreparationResult> {
    return new Promise((resolve, reject) => {
      let settled = false
      const finish = (outcome: PreparationOutcome) => {
        if (settled) return
        settled = true
        options.signal?.removeEventListener('abort', abort)
        run.subscribers.delete(subscriber)
        if ('error' in outcome) reject(outcome.error); else resolve(outcome.result)
        if (!run.finished && !run.subscribers.size) run.finish(cancelledPreparation)
      }
      const abort = () => finish(cancelledPreparation)
      const subscriber: PreparationSubscriber = { finish, progress: options.onProgress }
      run.subscribers.add(subscriber)
      if (options.signal?.aborted) { abort(); return }
      options.signal?.addEventListener('abort', abort, { once: true })
      // Late joiners see the actual shared bank's progress, not a second
      // missing-resource plan's smaller total. An observer error is local.
      if (run.done && subscriber.progress) {
        try { subscriber.progress(run.done, run.total) }
        catch (error) { finish({ error }) }
      }
    })
  }

  run(jobs: readonly (() => void)[], options: BrushPreparationOptions, available: () => boolean, key?: string): Promise<BrushPreparationResult> {
    if (options.signal?.aborted) return Promise.resolve({ status: 'cancelled' })
    try { if (!available()) return Promise.resolve({ status: 'cancelled' }) }
    catch (error) { return Promise.reject(error) }
    if (key !== undefined && this.active?.key === key) return this.subscribe(this.active, options)
    this.cancel()
    let frame: number | undefined
    const run: PreparationRun = {
      key, done: 0, total: jobs.length, finished: false, subscribers: new Set(),
      finish: outcome => {
        if (run.finished) return
        run.finished = true
        if (frame !== undefined) cancelAnimationFrame(frame)
        if (this.active === run) this.active = undefined
        for (const subscriber of [...run.subscribers]) subscriber.finish(outcome)
      },
    }
    this.active = run
    const pending = this.subscribe(run, options)
    const step = () => {
      frame = undefined
      if (run.finished) return
      try {
        if (!available()) { run.finish(cancelledPreparation); return }
        jobs[run.done]?.()
        if (run.done < jobs.length) run.done++
        for (const subscriber of [...run.subscribers]) {
          // A preceding callback may abort another subscriber or cancel all.
          if (!run.subscribers.has(subscriber)) continue
          try { subscriber.progress?.(run.done, jobs.length) }
          catch (error) { subscriber.finish({ error }) }
        }
        if (run.finished) return
        if (run.done === jobs.length) run.finish({ result: { status: 'ready' } })
        else frame = requestAnimationFrame(step)
      } catch (error) { run.finish({ error }) }
    }
    if (!run.finished) {
      if (!jobs.length) run.finish({ result: { status: 'ready' } })
      else frame = requestAnimationFrame(step)
    }
    return pending
  }
}

/** At most one selected page is repacked at once. This is CPU upload staging,
 * separate from both GPU residency and the room-owned raw CAS byte plane. */
export function brushPreparationTransientBytes(resources:readonly BrushPreparationResource[]):number {
  return Math.max(
    resources.some(r => r.bristleSaturation) ? BRISTLE_SATURATION_UPLOAD_BYTES : 0,
    ...resources.map(resource => {
      if (resource.packedImage) {
        const { width, height } = packedTipTextureSize(resource.packedImage)
        return width * height * (resource.colorPlanes ? 8 : resource.gray ? 4 : 1)
      }
      if (resource.compactPatternSide) return resource.compactPatternSide ** 2
      if (resource.patternAlpha || resource.gradientSource) return importedAssetPixels(resource.id).length * 4
      return resource.gradientPalette ? 1024 : 0
    }),
  )
}

/** Bound execution resource joins the same existing stamp texture inventory. */
export function bindBrushPattern(resources:readonly BrushPreparationResource[],pattern:BrushPattern|undefined):BrushPreparationResource[]{
 if(pattern===undefined)return [...resources]
 if(!isBrushPattern(pattern))throw Error('Invalid canvas pattern metadata')
 if(pattern.kind==='none')return [...resources]
 if([pattern.alpha,...pattern.planes].some(id=>importedAssetPixels(id).length!==pattern.side*pattern.side))throw Error('Canvas pattern CAS dimensions mismatch')
 const resource:BrushPreparationResource={painter:'stamp',id:pattern.alpha,colorPlanes:pattern.planes,grain:false,canvasPattern:true}
 return resources.some(r=>brushTextureResourceKey(r)===brushTextureResourceKey(resource))?[...resources]:[...resources,resource]
}
