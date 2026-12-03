import {isDabSpacingRandomDraws} from './dabCodec.js'
import {isExperimentComposite, type ExperimentComposite} from './brushExperiment.js'
import {hasPixelBinaryScope, isPixelBinaryMode} from './brushPixelBinary.js'
import {hasPixelModuloScope, isPixelModuloMode} from './brushPixelModulo.js'
import {hasPixelHsy254Scope} from './brushPixelHsy254.js'
import {hasPixelHsl253Scope} from './brushPixelHsl253.js'
import {hasPixelHsi252Scope} from './brushPixelHsi252.js'
import {hasPixelHsv251Scope} from './brushPixelHsv251.js'
import {hasPixelEasy250Scope} from './brushPixelEasy250.js'
import {hasPixelPNorm247Scope} from './brushPixelPNorm247.js'
import {hasPixelSoftVariants249Scope} from './brushPixelSoftVariants249.js'
import {hasPixelPenumbra248Scope} from './brushPixelPenumbra248.js'
import {hasPixelInterpolation246Scope} from './brushPixelInterpolation246.js'
import {hasPixelQuadratic245Scope} from './brushPixelQuadratic245.js'
import {hasPixelGamma243Scope} from './brushPixelGamma243.js'
import {hasPixelParallel242Scope} from './brushPixelParallel242.js'
import {hasPixelGeometricMean241Scope} from './brushPixelGeometricMean241.js'
import {hasPixelArcTangent240Scope} from './brushPixelArcTangent240.js'
import {hasPixelAdditiveSubtractive239Scope} from './brushPixelAdditiveSubtractive239.js'
import {hasPixelNegation238Scope} from './brushPixelNegation238.js'
import {hasPixelGrain237Scope} from './brushPixelGrain237.js'
import {hasPixelAllanon236Scope} from './brushPixelAllanon236.js'
import {hasGihRandom234Scope} from './brushGihRandom234.js'
import {capturesThinPixelGeometry,hasPixelThin233Scope} from './brushPixelThin233.js'
import {hasBristleErase226Scope} from './brushBristle.js'
import {hasParticleWideScope,hasParticleErase232Scope,hasParticleWash134Scope} from './brushParticle.js'
import {hasPixelPressureIn231Scope} from './brushPressureIn231.js'
import {hasPixelDarken230Scope} from './brushDarken230.js'
import {hasKritaTilt215Controls,hasKritaTilt215Scope,hasSketchTilt194Scope,hasSmudgeTilt193Scope,hasFilterTilt192Scope,hasCloneTiltScope,hasTangentTiltScope,hasStationaryRateTiltScope} from './brushKritaTilt215.js'
import {hasParticleMask212Candidate} from './particleMask212.js'
import{hasNativePixel202Scope}from'./nativePixel202.js'
export{hasNativePixel202Scope}from'./nativePixel202.js'
import {resolveStationary195Role,isStationary195Component,hasStationary195Scope,stationary195RateInputRequirements} from './brushStationary195.js'
export {resolveStationary195Role,isStationary195Component,hasStationary195Scope,stationary195RateInputRequirements,type Stationary195Family,type Stationary195Role} from './brushStationary195.js'
import {STATIONARY195_STRUCTURE} from './brushStructurePolicy.js'
export {STATIONARY195_STRUCTURE,type BrushStructurePolicy} from './brushStructurePolicy.js'
import {isBristleDescriptor} from './brushBristle.js'
import {isCurveTraceDescriptor,hasCurveErase225Scope,hasCurveWash227Scope} from './brushCurveTrace.js'
import {hasHatchingTexture222Scope,hasHatchingWash223Scope,hasHatchingOpaqueWash263Scope,hasHatchingNoisyWash266Candidate,hasHatchingTextureWash267Candidate,hasHatchingMaskWash265Candidate,hasHatchingTimedWash195Scope,hasHatchingErase224Scope,hasHatchingWashGihScope,isHatchingDescriptor} from './brushHatching.js'
import{hasSketch194Scope,hasSpray194Scope,isSketchSpray194Component}from'./brushSketchSpray194.js'
export{hasSketch194Scope,hasSpray194Scope,hasSketchSpray194Scope,isSketchSpray194Component,type SketchSprayComposite194}from'./brushSketchSpray194.js'
import{hasColorSmudge193Scope,isColorSmudge193Wash}from'./brushColorSmudge193.js'
export{hasColorSmudge193Scope,isColorSmudge193Wash,COLOR_SMUDGE193_COMPOSITES,COLOR_SMUDGE193_WASH_COMPOSITES,type ColorSmudgeComposite193,type ColorSmudgeWashComposite193}from'./brushColorSmudge193.js'
import{hasFilterMask192Scope}from'./brushFilterMask192.js'
export{hasFilterMask192Scope,isFilterMask192Payload,isFilterComposite192,type FilterMask192Policy,type FilterComposite192}from'./brushFilterMask192.js'
import{isTextureCombinations191Scope,isTextureCombinations191MaskScope,isTextureCombinations191Component}from'./brushTextureCombinations191.js'
export{isTextureCombinations191Scope,isTextureCombinations191MaskScope,isTextureCombinations191Component,TEXTURE191_APPLICATIONS}from'./brushTextureCombinations191.js'
import{hasIndependentMask190Scope,isIndependentMask190Component,usesNativeMask190Controls}from'./independentMask190.js'
export{hasIndependentMask190Scope,isIndependentMask190Component,usesNativeMask190Controls,INDEPENDENT_MASK190_MODES}from'./independentMask190.js'
import{hasAdapterSensor872Scope,hasRecordedPen188Scope,usesRecordedPen188Controls}from'./brushRecordedPen188.js'
export{hasAdapterSensor872Scope,hasRecordedPen188Scope,usesRecordedPen188Controls}from'./brushRecordedPen188.js'
import{hasIndependentChildAbsoluteSize187Scope,hasLockedChildAbsoluteSize189Scope}from'./childAbsoluteSize187.js'
export{hasIndependentChildAbsoluteSize187Scope,hasLockedChildAbsoluteSize189Scope}from'./childAbsoluteSize187.js'
import{hasAnimatedAlphaChild184Scope}from'./brushAnimatedAlphaChild184.js'
export{hasAnimatedAlphaChild184Scope,assertAnimatedAlphaChild184Scope}from'./brushAnimatedAlphaChild184.js'
export{hasTextureStrengthWash183Scope}from'./brushTextureLightnessWash171.js'
import{hasTextureGradientWash180Scope}from'./brushTextureGradientWash180.js'
export{hasTextureGradientWash180Scope,assertTextureGradientWash180Scope}from'./brushTextureGradientWash180.js'
import{hasLegacyColorSmudgeDodgeBurn176Scope}from'./legacyColorSmudgeDodgeBurn176.js'
export{hasLegacyColorSmudgeDodgeBurn176Scope}from'./legacyColorSmudgeDodgeBurn176.js'
import{hasLegacyColorSmudgeArithmetic175Scope}from'./legacyColorSmudgeArithmetic175.js'
export{hasLegacyColorSmudgeArithmetic175Scope}from'./legacyColorSmudgeArithmetic175.js'
import{hasTextureLightnessWash171Scope}from'./brushTextureLightnessWash171.js'
export{hasTextureLightnessWash171Scope,assertTextureLightnessWash171Scope}from'./brushTextureLightnessWash171.js'
import{hasLegacyColorSmudgeMinMax172Scope}from'./legacyColorSmudgeMinMax172.js'
export{hasLegacyColorSmudgeMinMax172Scope}from'./legacyColorSmudgeMinMax172.js'
import{hasPixelAlphaDual170Scope}from'./brushDualMask170.js'
export{hasPixelAlphaDual170Scope,assertPixelAlphaDual170Scope}from'./brushDualMask170.js'
import{hasPixelAlphaDual168Scope}from'./brushDualMask168.js'
export{hasPixelAlphaDual168Scope,assertPixelAlphaDual168Scope}from'./brushDualMask168.js'
import{hasCurveHostTimer167Scope}from'./brushCurveTrace.js'
export{hasCurveHostTimer167Scope,curveHostInterval167,hasCurveWash227Scope}from'./brushCurveTrace.js'
import{hasSketchImageAlpha162Scope,hasSketchProcedural173Scope,hasSketchGih174Scope,hasSketchPressureGih181Scope,hasSketchAngularGih182Scope}from'./brushSketch.js'
export{hasSketchImageAlpha162Scope,hasSketchProcedural173Scope,hasSketchGih174Scope,hasSketchPressureGih181Scope,hasSketchAngularGih182Scope}from'./brushSketch.js'
import{hasSketchTimer161Scope}from'./brushSketch.js'
export{hasSketchTimer161Scope}from'./brushSketch.js'
export {hasExperimentCurrentPattern158Scope} from './brushExperiment.js'
export {isBrushPattern,copyBrushPattern,brushPatternAssetIds,type BrushPattern} from './brushPattern.js'
import{hasParticleTimer157Scope}from'./brushParticle.js'
export{hasParticleTimer157Scope}from'./brushParticle.js'
export{hasFilterUnsharp159Scope,type UnsharpSmudge159,hasFilterGaussian153Scope,type GaussianSmudge153}from'./brushFilter.js'
import{hasLegacyColorSmudgeOverlay154Scope}from'./legacyColorSmudgeOverlay154.js'
export{hasLegacyColorSmudgeOverlay154Scope}from'./legacyColorSmudgeOverlay154.js'
import{hasSprayRectangleNoise155Scope}from'./brushSprayRectangleNoise155.js'
export{hasSprayRectangleNoise155Scope}from'./brushSprayRectangleNoise155.js'
import{hasPixelOriginalDual151Scope}from'./brushPixelOriginalDual151.js'
export{hasPixelOriginalDual151Scope}from'./brushPixelOriginalDual151.js'
import{hasPixelOriginalHsv150Scope}from'./brushPixelOriginalHsv150.js'
import{hasImageStampErase262Scope}from'./brushImageStampErase262.js'
export{hasImageStampErase262Scope,isTimedImageStampErase}from'./brushImageStampErase262.js'
export{hasPixelOriginalHsv150Scope}from'./brushPixelOriginalHsv150.js'
import{hasPixelGradientWash138Scope}from'./brushPixelGradientWash138.js'
export{hasPixelGradientWash138Scope}from'./brushPixelGradientWash138.js'
export{hasTangentNormalWash136Scope,hasTangentTexture295Scope}from'./brushTangentNormal.js'
export {hasBristleWash135Scope,hasBristleSoak139Scope,hasBristleSoak140Scope,hasBristleResize141Scope,hasBristleSource143Scope,hasBristleNativePointCoverage,hasBristleInitializationScope,bristleInitializationSourceSide,hasBristleSoakBeginIdentity139}from'./brushBristle.js'
export {hasParticleWash134Scope,isBrushParticle}from'./brushParticle.js'
import{hasTimeControl132,isIndependentChildClock132Pair}from'./brushChildClock132.js'
export{hasTimeControl132,isIndependentChildClock132Pair,isPrimaryClockRead132Marker}from'./brushChildClock132.js'
import{hasSmudgeTextureErase131Scope}from'./smudgeTextureErase131.js'
export{hasSmudgeTextureErase131Scope}from'./smudgeTextureErase131.js'
import{hasLegacySmudgeTiming129Scope}from'./legacySmudgeTiming129.js'
export{hasLegacySmudgeTiming129Scope}from'./legacySmudgeTiming129.js'
import{isOriginalRgbaGih119,isEqualOriginalRgbaGih121,isEqualLightnessGih123,isEqualGradientGih125,isUnequalGradientGih126,isUnequalLightnessGih124}from'./gihOriginalRgba119.js'
export{isOriginalRgbaGih119,hasOriginalRgbaGih119Scope,isEqualOriginalRgbaGih121,hasEqualOriginalRgbaGih121Scope,isEqualLightnessGih123,hasEqualLightnessGih123Scope,isEqualGradientGih125,hasEqualGradientGih125Scope,isUnequalGradientGih126,hasUnequalGradientGih126Scope,isUnequalLightnessGih124,hasUnequalLightnessGih124Scope}from'./gihOriginalRgba119.js'
import{gihTiltIndex,validGihCellCount}from'./gihTilt.js'
export{gihTiltIndex,validGihCellCount}from'./gihTilt.js'
import{isTangentNormalDescriptor,hasTangentNormalWash136Scope,hasTangentTexture295Scope,type BrushTangentNormal}from'./brushTangentNormal.js'
export type{BrushTangentNormal}from'./brushTangentNormal.js'
import{isMyPaintDescriptor,hasMyPaintTilt244Scope,type BrushMyPaint}from'./brushMyPaint.js'
export type{BrushMyPaint}from'./brushMyPaint.js'
export{isMyPaintDescriptor,hasMyPaintTimer177Scope,hasMyPaintTilt244Scope}from'./brushMyPaint.js'
import{hasCloneTexture218Scope,hasCloneHealing152Scope,hasCloneProjection149Scope,isCloneDescriptor,type BrushClone}from'./brushClone.js'
export type{BrushClone}from'./brushClone.js'
export{hasCloneResetBeginScope,hasCloneTexture218Scope,hasCloneHealing152Scope,hasCloneProjection149Scope}from'./brushClone.js'
import{hasFilterSmudge147Scope,hasFilterHostInitial186Scope,isFilterDescriptor,type BrushFilter}from'./brushFilter.js'
export type{BrushFilter,NativeFilterMask192,KritaSpatialFilter}from'./brushFilter.js'
export{hasFilterHostInitial186Scope,hasFilterBitmap169Scope,hasFilterBitmap179Scope,hasFilterBitmapMaskScope,hasFilterSmudge147Scope,isFilterDescriptor,isPosterizeBrushFilter}from'./brushFilter.js'
import{hasWideStationaryDeformSpacing,hasDeformTimer160Scope,hasDeformOldData145Scope,hasDeformWide214Scope,isDeformDescriptor,type BrushDeform}from'./brushDeform.js'
export type{BrushDeform}from'./brushDeform.js'
export{hasDeformTimer160Scope,hasDeformOldData145Scope,hasDeformWide214Scope,usesDeformErase}from'./brushDeform.js'
import{hasExperimentCurrentPattern158Scope,isExperimentDescriptor,type BrushExperiment}from'./brushExperiment.js'
import{hasPixelAlignment211Scope}from'./brushPixelAlignment.js'
export{hasPixelAlignment211Scope}from'./brushPixelAlignment.js'
import{hasDyna210Scope,type BrushDyna}from'./brushDyna.js'
export{hasDyna210Scope,dynaHostInterval}from'./brushDyna.js'
export type{BrushDyna}from'./brushDyna.js'
export type{BrushExperiment}from'./brushExperiment.js'
import{isParticleDescriptor,type BrushParticle}from'./brushParticle.js'
export type{BrushParticle}from'./brushParticle.js'
import{isGridDescriptor,hasGridWash137Scope,type BrushGrid}from'./brushGrid.js'
export type{BrushGrid}from'./brushGrid.js'
export{hasGridWash137Scope,hasGridBeginIdentity137}from'./brushGrid.js'
import{type BrushHatching}from'./brushHatching.js'
export{hasHatchingTexture222Scope,hasHatchingOpaqueWash263Scope,hasHatchingTimedWash195Scope,hasHatchingWashGihScope}from'./brushHatching.js'
export type{BrushHatching}from'./brushHatching.js'
import {type BrushCurveTrace}from'./brushCurveTrace.js'
export type {BrushCurveTrace}from'./brushCurveTrace.js'
import {hasBristleWash135Scope,hasBristleSoak139Scope,hasBristleInitializationScope,hasBristleResize141Scope,hasBristleSource143Scope,isBristleSaturationLookup,type BrushBristle} from './brushBristle.js'
export type {BrushBristle,BrushBristleInk,BrushBristleSaturationLookup,BrushBristleSoak,BrushBristleInitialization} from './brushBristle.js'
import {isBrushSketch,type BrushSketch} from './brushSketch.js'
export type {BrushSketch} from './brushSketch.js'
import { hasSpraySource146Scope,hasSprayWash133Scope,isBrushSpray, type BrushSpray } from './brushSpray.js'
export type { BrushSpray } from './brushSpray.js'
export {hasSpraySource146Scope,hasSprayWash133Scope,isBrushSpray} from './brushSpray.js'
import { isDabSourceTime } from './dabCodec.js'
import { isBrushCurve as curve, type BrushCurve } from './brushCurves.js'
export type { BrushCurve } from './brushCurves.js'
import { BRUSH_BLEND_MODES, isBrushBehavior, type BrushBlendMode, type BrushBehavior, type BrushCompatibility, type BrushDynamic } from './brushBehavior.js'
/** Immutable rendering data shared by built-in brushes, importers and room clients. */
export type AssetId = `asset:${string}`
export type TipMaskId = 'chalk' | 'rough' | 'bristle' | 'speckle' | 'grass' | 'leaf' | 'clumps' | AssetId
export type BrushTextureId = 'dry' | 'grit' | 'cloud' | AssetId

/** How the footprint is oriented in the world.
 *
 *  Not a free angle function, deliberately: these are the answers that mean
 *  something to a painter, and each is a different *frame* (ADR 012 §3 makes
 *  the same distinction for the marker's chisel). A round tip ignores all of
 *  them, which is why the field can be there from day one at no cost. */
export type TipRotation =
  /** Anchored to the canvas — a flat brush held at one angle, the way a
   *  calligrapher holds a chisel. The mark is wide across the travel and thin
   *  along it, which is the whole expressive range of a flat brush. Also what a
   *  stamp that must stay upright (a grass clump) wants. */
  | 'fixed'
  /** Swings to follow the stroke, unless the pen is tilted, in which case the
   *  pen's own azimuth wins (tiltOrPathAngle). Right for a round tip, where the
   *  angle only matters for the shape of an elongated one. */
  | 'path'
  /** (#573) Follows the direction of travel and nothing else. A bristle tip's
   *  hairs have to sit *across* the stroke for each to drag its own streak, and
   *  letting pen tilt turn them would line them up along it — one streak. */
  | 'travel'

export interface BrushTip {
  /** WIP: zero authored diameter is distinct from its allocation width. */
  /** Original generator operand retained for integer construction at thin aspect ratios. */
  generatorRatio?: number
  generatorSize?: {version:1;authoredDiameter:0;masterCoefficient?:number;maxDiameter?:number}
  /** Legacy round ramp, sampled bitmap, or an explicit mathematical profile.
   * Existing round Gaussian descriptors retain their immutable renderer path. */
  kind: 'round' | 'bitmap' | 'procedural'
  /** Which mask, when kind is 'bitmap'. */
  mask?: TipMaskId
  /** Sample this square inside the padded asset, retaining the source tip size. */
  maskBounds?: { x: number; y: number; width: number; height: number }
  /** Original raster dimensions for row-major planes in square CAS storage. */
  packedImage?: { width: number; height: number }
  /** Actual static native Smudge193 source dimensions. Independent of the
   * square POT crop; this is not an artificial single-frame animation. */
  sourceGeometry?: {version:1;width:number;height:number}
  /** Explicit integer source grid for an opaque grayscale image pyramid.
   * Stored bytes are inverse gray coverage; resize brightness before inversion.
   * Absence preserves the recorded padded-POT/trilinear sampler. The rectangle
   * addresses actual source texels, independently of the square drawing crop. */
  imageSampling?: {
    kind: 'integer-pyramid'
    signal: 'inverse-gray' | 'inverse-gray-qt'
    sourceRect: { x: number; y: number; width: number; height: number }
  }
  /** Standard axial masks work with stamp and mixer; Gaussian remains stamp-only.
   * Absence preserves legacy round/bitmap sampling. */
  profile?: { kind: 'gaussian'; fade: number; antialias: boolean }
    | {kind:'gaussian2D';shape:'ellipse'|'rectangle';horizontalFade:number;verticalFade:number;antialias:boolean}
    | {kind:'curveRectangle';lookup:AssetId;resolution:number;encoding:'unorm32be';antialias:boolean}
    | {kind:'curveRectangleSoftness';lookup:AssetId;resolution:number;encoding:'softness-affine-unorm32be-v1';minimum:number;span:number;antialias:boolean}
    | { kind: 'standard'; shape: 'ellipse' | 'rectangle'; horizontalFade: number; verticalFade: number; antialias: boolean }
    /** Opaque core plus a one-pixel outward band linear in squared distance. */
    | { kind: 'circleBand'; antialias: true; sizeDynamics?:BrushDynamic[] }
    /** Native radial response table, UNORM32 big-endian words in CAS bytes. */
    | { kind: 'radialCurve'; lookup: AssetId; resolution: number; encoding: 'unorm32be'; antialias: boolean }
    | { kind:'radialCurveSoftness';lookup:AssetId;resolution:number;encoding:'softness-affine-unorm32be-v1';minimum:number;span:number;antialias:boolean }
  /** Native angular folding; source axes retain their independent ratio. */
  autoShape?:{version:1;spikes:number}
  /** Functional D16/R8 stochastic mask law, versioned independently of native RNG. */
  autoNoise?:{version:1;density:number;randomness:number}
  /** Quantized mask operation before texture, flow and opacity. */
  alphaThreshold?: { value: number; softness: number; alignment?:{width:number;height:number} }
  /** Equal-size image-pipe frames; one selection per logical dab, before scatter. */
  animation?: { mode: 'random' | 'incremental' | 'constant' | 'pressure' | 'velocity' | 'angular' | 'xtilt' | 'ytilt' | 'dimensions'; dimensions?: {mode:'constant'|'pressure'|'velocity'|'angular'|'xtilt'|'ytilt'|'random'|'incremental';rank:number}[]; randomPolicy?:'grafetto-dim-stream-v1'; rank?: number; nativePipeCells?: number; cursorPolicy?: 'first-request-v1' | 'stroke-origin-v1'; roundingPolicy?:'qt5-half-up-v1'; frames: AssetId[]; geometry?: {version:1;frames:{sourceWidth:number;sourceHeight:number;maskBounds:{x:number;y:number;width:number;height:number}}[]} }
  /** Straight adjusted-gray CAS plane paired with mask alpha; frame indices are shared. */
  material?: { kind: 'lightness'; gray: AssetId; grayFrames?: AssetId[]; strength: number }
  /** RGB planes or adjusted gray for a captured gradient, paired with mask alpha. */
  color?: { adjustmentPolicy?:'native-image-stamp-v1'; planes: [AssetId, AssetId, AssetId]; frames?: [AssetId, AssetId, AssetId][] }
    | {gradient:{gray:AssetId;grayFrames?:AssetId[];sampling?:'filteredGray-v1'}}
  /** 0 = a gradient with no edge at all, 1 = a disc. Feeds the round stamp's
   *  profile, and also dabSpacing's footprint rule — a hard-edged stamp has to
   *  be laid denser or the mark reads as a row of discs (#478). A bitmap tip's
   *  edge is in its picture; there it only feeds the spacing rule. */
  hardness: number
  /** Long axis / short axis. 1 = round. Above 1 the tip is flat, and what the
   *  stroke's width does then is decided by `rotation`. */
  aspect: number
  rotation: TipRotation
  /** World angle of the long axis, radians, read only when rotation is 'fixed'.
   *  Canvas-anchored rather than screen-anchored, so rotating the viewport does
   *  not rotate the brush — see DabShapingProfile.angle on why the frame has to
   *  be named rather than assumed. */
  angle: number
}

/** Independent foreground colour rate and its sensor responses. */
export interface BrushForegroundRate {rate:number;dynamics?:BrushDynamic[]}
/** A gradient variant omits the outer rate, so older validators reject it. */
export type BrushForeground=BrushForegroundRate|{gradient:BrushForegroundRate & {value:number;positionDynamics?:BrushDynamic[]}}
export function brushForegroundRate(foreground:BrushForeground|undefined):BrushForegroundRate|undefined {
 return foreground && 'gradient' in foreground ? foreground.gradient : foreground
}
export function brushUsesGradient(brush:BrushDescriptor):boolean {
 const own=(b:BrushDescriptor):boolean=>b.texture?.material?.kind==='gradient' || b.behavior?.colorSource?.kind==='gradient' || !!b.tip.color && 'gradient' in b.tip.color || !!b.mixer?.foreground && 'gradient' in b.mixer.foreground
 const dual=brush.behavior?.dual
 return own(brush) || dual?.sampling==='independent'&&dual.brush.texture?.material?.kind==='gradient' || (brush.version===190||brush.version===194||isTextureCombinations191MaskScope(brush)) && !!brush.behavior?.dual && own(brush.behavior.dual.brush)
}
export function brushTipColorPlanes(tip:BrushTip,index=0):readonly [AssetId,AssetId,AssetId]|undefined {
 const color=tip.color
 if(!color)return undefined
 if('gradient' in color){const gray=color.gradient.grayFrames?.[index] ?? color.gradient.gray;return[gray,gray,gray]}
 return color.frames?.[index] ?? color.planes
}
function isBrushForeground(value:unknown):boolean {
 if(!record(value))return false
 const gradient='gradient' in value
 if(gradient && (Object.keys(value).length!==1 || !record(value.gradient)))return false
 const rate=gradient ? value.gradient : value
 if(!record(rate)||!numberIn(rate.rate,0,1))return false
 if(Object.keys(rate).some(key=>!(gradient ? ['rate','dynamics','value','positionDynamics'] : ['rate','dynamics']).includes(key)))return false
 if(rate.dynamics!==undefined&&!isBrushBehavior({version:2,modulations:{flow:rate.dynamics}}))return false
 return !gradient || numberIn(rate.value,0,1) && (rate.positionDynamics===undefined||isBrushBehavior({version:2,modulations:{flow:rate.positionDynamics}}))
}

/** How one recorded dab becomes several stamps, and how much each stamp is
 *  allowed to differ from the dab it came from.
 *
 *  Every value is a *spread*, never a direction, and every draw comes out of
 *  brushDabRandom seeded by the dab itself (see brushDabSeed) — so the teacher's
 *  splatter lands on the student's screen drop for drop. None of it is
 *  recorded: the dab is, and the stamps are a pure function of it. */
export interface BrushScatter {
  /** Stamps per dab. */
  count: number
  /** How far a stamp may land from the dab, as a fraction of the dab's
   *  diameter. 0 stamps on the path. */
  radius: number
  /** Each stamp's size as a fraction of the dab's — a splatter is a spray of
   *  drops much smaller than the area it covers. 1 = the dab's own size. */
  scale: number
  /** 0..1 — how much smaller than `scale` a stamp may randomly come out. */
  sizeJitter: number
  /** 0..1 of a full turn a stamp may be rotated by at random. 1 spins it
   *  freely, which is what keeps a textured tip from printing the same picture
   *  in a visible row. */
  angleJitter: number
  /** 0..1 — how much lighter than full a stamp may randomly come out. */
  flowJitter: number
}

/** Rows of the brush picker, in display order (#573). A property of the brush
 *  rather than a table in the UI, so a brush cannot be added without deciding
 *  where it goes. */
export type BrushCategory = 'line' | 'paint' | 'wet' | 'soft' | 'texture' | 'scatter'

/** Which renderer a brush goes through.
 *
 *  - `ribbon`: v1's path, the ribbon machinery's coverage stamp (DAB_FRAG's
 *    u_inkMode=10) with flow driven by pressure. Kept, unchanged, only so that
 *    strokes recorded with a `@1` token of the original six brushes replay
 *    exactly as drawn — no brush in the current set uses it (ADR 013 §7).
 *  - `stamp`: the brush's own stamp and composite programs (#573) — bitmap
 *    tips, scatter, paper tooth, screentone, and pressure acting on opacity as
 *    a real ceiling rather than on flow.
 *  - `mixer`: the smudge tool's carried imprint with the brush's own colour
 *    loaded into it (#573) — a brush that paints and picks up what it paints
 *    over. See digitalBrushMixer. */
export type BrushModel = 'ribbon' | 'stamp' | 'mixer'

export interface BrushDescriptor {
  markerComposite?: import('./brushRgbComposite.js').MarkerComposite
  behavior?: BrushBehavior
  /** Stable across versions — it is half of the recorded preset token. */
  id: string
  /** Bumped by **any** edit that changes a pixel. See ADR 013 §7: the token a
   *  stroke records carries this, so improving a brush never repaints the
   *  strokes already drawn with it — the old version keeps resolving to the old
   *  numbers forever, and new strokes record the new one.
   *
   *  This is the same permanence rule `dabs`/`dabsPacked` follow in
   *  StrokeOperation, and it is the whole reason the token is not just an id. */
  version: number
  model: BrushModel
  category: BrushCategory
  /** The shape of one imprint. See BrushTip — and note that this is the only
   *  field here that describes the *mark*; everything else describes behaviour. */
  tip: BrushTip
  /** How strongly the paper's own relief breaks this brush's contact with it,
   *  0..1. A property of the **preset**, not of the tool, and that correction
   *  came out of the design review: v1's ADR said "a digital brush does not
   *  touch paper, full stop", which is right for Hard Round and wrong for the
   *  whole Dry/Rough family, where the sheet's tooth *is* the mechanism of the
   *  texture. Grafetto has a real height-mapped paper, so declining to use it
   *  would be throwing away the one thing we have that Procreate does not.
   *
   *  Read by the `stamp` model only; pressure pushes the mark into the tooth,
   *  the way a pastel stick is pushed into a sheet. */
  paperInteraction: number
  /** Step between stamps as a fraction of the footprint's diameter. Smaller
   *  than the engine's 0.22 default for every continuous brush here: that
   *  number was calibrated for tools whose dabs blend through paper grain, and
   *  a soft digital stamp shows its own ripple much sooner. Larger for a
   *  scatter brush, whose dabs are places to throw stamps from rather than a
   *  line being traced. */
  spacing: number
  /** How much **one full pass of the brush** lays down — 1 is a solid mark
   *  from a single stroke, 0.3 needs three or four passes to get there.
   *
   *  Per *pass*, not per stamp, when `flowPer` is 'pass' (every continuous
   *  brush): stamps sit a twentieth of the footprint apart, so ~20 of them
   *  cover any given pixel in one pass, and read as a per-stamp amount even
   *  0.12 accumulated to 0.92. The engine converts this to a per-stamp value
   *  against the distance actually travelled, which also makes the density
   *  independent of how fast the stroke was drawn.
   *
   *  Kept strictly apart from opacity, which the composite applies once to the
   *  finished silhouette. Collapsing the two is precisely what makes a
   *  hand-rolled digital brush darken at every self-crossing; see ADR 013 §3. */
  flow: number
  /** (#573) 'pass' for a continuous brush (see `flow`); 'stamp' for a scatter
   *  brush, whose stamps are separate marks — a splatter drop is as dark as
   *  its flow says, however far apart the dabs that threw it were. */
  flowPer: 'pass' | 'stamp'
  /** (#573) The width, as a fraction of the dab's diameter, that one pass is
   *  measured across when `flowPer` is 'pass'. 1 for a tip that fills its
   *  footprint. A bristle tip's footprint is mostly empty: each hair is a
   *  twentieth of the brush across, so a pixel under a hair is crossed by a
   *  twentieth as many stamps as the whole-brush reading assumes, and the
   *  streaks came out at a twentieth of the flow asked for. */
  flowSpan?: number
  /** Multiplier on the size slider, per dab, as a function of pressure.
   *  Switched off by the tool's "pressure changes size" setting. */
  sizeByPressure: BrushCurve
  /** `ribbon` model only: multiplier on `flow` as a function of pressure. */
  flowByPressure: BrushCurve
  /** `stamp` and `mixer` models (#573): the stroke's opacity *ceiling* as a
   *  function of pressure — the Photoshop/Krita sense of pressure→opacity, not
   *  flow. Going back over the stroke's own tail at the same light pressure
   *  cannot darken it past this; pressing harder can. Switched off by the
   *  tool's "pressure changes opacity" setting, which pins it at 1. */
  opacityByPressure: BrushCurve
  /** Distance, world px, over which the pressure low-pass reaches ~63% of a new
   *  reading. Digital brushes track pressure closely enough for a tablet's own
   *  noise to show, exactly as the brush pen does (#454) — and for the same
   *  reason this is a distance rather than a per-sample weight (#472): a weight
   *  makes the filter's cutoff the digitiser's report rate, so the same gesture
   *  comes out differently on a 60 Hz and a 240 Hz stylus. */
  pressureSmoothingPx: number
  /** Stroke opacity this brush is authored at, before the user's own slider. */
  opacity: number
  /** (#573) Several stamps per dab, each jittered. Absent = one stamp exactly
   *  on the dab. */
  experiment?:BrushExperiment
  dyna?:BrushDyna
  particle?:BrushParticle
  tangentNormal?:BrushTangentNormal
  mypaint?:BrushMyPaint
  cloneSourceOrigin?:{offsetX:number;offsetY:number;reset?:true;composite?:BrushBlendMode|ExperimentComposite;sourceLayerPolicy?:'picked-layer-v1'}
  clone?:BrushClone
  filter?:BrushFilter
  deform?:BrushDeform
  grid?:BrushGrid
  hatching?:BrushHatching
  curveTrace?:BrushCurveTrace
  bristle?:BrushBristle
  sketch?:BrushSketch
  spray?: BrushSpray
  scatter?: BrushScatter
  /** (#573) The brush's own grain, anchored to the canvas rather than to the
   *  stamp — see tipMasks.ts on why only that survives the overlap of a
   *  continuous stroke. `periodPx` is the world size of one tile of it. */
  texture?: {
    id: BrushTextureId; eraseId?:AssetId; periodPx: number; strength: number
    /** Pixel108: compiled pattern gray id + independent alpha plane. */
    material?: {kind:'lightness'|'gradient';alpha:AssetId;eraseAlpha?:AssetId}
    /** Explicit operation on the dab mask; absent preserves historical grain. */
    application?: { mode: 'multiply' | 'subtract' | 'darken' | 'overlay' | 'linearDodge' | 'linearBurn' | 'colorDodge' | 'colorBurn' | 'hardMixPhotoshop' | 'hardMixSofterPhotoshop' | 'height' | 'linearHeight' | 'heightPhotoshop' | 'linearHeightPhotoshop'; soft: boolean }
    /** Integer repeat grid at the top-left of its padded square asset. */
    patternSize?: { width: number; height: number }
    /** Canvas phase in world pixels; random axes are selected once per gesture. */
    offset?: { x: number; y: number; randomX: boolean; randomY: boolean }
  }
  /** (#579) How the finished stroke is rendered like wet media — the digital
   *  watercolor family, built the way Procreate builds its own: from the
   *  stroke's coverage and a few render settings, with no fluid anywhere. The
   *  physical watercolor tool (ADR 011) is a separate thing and stays one.
   *
   *  All four act in the composite, on the finished coverage, so none of them
   *  is erased by stamps overlapping — the reason tone effects cannot live in
   *  the tip (see tipMasks.ts on brush textures). */
  wet?: {
    /** 0..1 — pigment pulled to the rim: the interior lightens, the edge
     *  keeps its full tone. Procreate's "Wet edges". */
    edge: number
    /** 0..1 — blooms: tone varied by a large canvas-anchored cloud texture. */
    mottle: number
    /** 0..1 — pigment settling into a fine grain. */
    granulation: number
    /** Multiply with what is already on the layer instead of covering it,
     *  so strokes darken where they overlap — a transparent glaze. */
    glaze: boolean
    /** (#581) Which renderer: 1 = #579's (tone by coverage), frozen for the
     *  strokes already drawn with it; 2 = density through a power on the
     *  colour's transmittance, with the two-scale edge, blooms, paper
     *  granulation and feathering. Absent means 1. */
    model?: 1 | 2
    /** (#581) 0..1 — backruns: lighter patches with dark branching borders. */
    bloom?: number
    /** (#581) 0..1 — wet-in-wet: the rim dissolves into a feathered fringe. */
    feather?: number
  }
  /** (#573) Halftone pitch, world px — the composite turns the stroke's tone
   *  into dots of a fixed screen instead of a continuous fill. World-anchored,
   *  so two strokes of tone line up into one screen the way two pieces of
   *  screentone film cut from one sheet do. */
  screentonePx?: number
  /** (#573) `mixer` model only. */
  mixer?: {
    /** How much of the brush's own colour is folded back into what it carries
     *  per radius travelled. 1 = never picks anything up (a plain brush); low =
     *  mostly drags what is already on the canvas. */
    load: number
    /** Foreground fraction at contact; absent preserves the historical .85 prime. */
    initialLoad?: number
    /** How much of what is under the brush it picks up per radius
     *  travelled. Together with `load` this sets how far a colour is dragged:
     *  the carried paint forgets at `pickup + load` per radius. */
    pickup: number
    /** Include transparent canvas pixels in pickup; absent preserves opaque pickup. */
    smearAlpha?: boolean
    /** Sample the previous placed dab's canvas neighbourhood instead of a reservoir. */
    source?: 'previousCanvas'|'projectionCanvas'
    /** New mask strategy: feedback composition precedes foreground and mask. */
    algorithm?: 'krita-mask' | 'krita-stamp'
    /** Native foreground-only operation; final canvas transfer remains COPY. */
    colorRateComposite?: import('./brushColorSmudge193.js').ColorSmudgeComposite193
    /** Color Smudge Wash merge op without a BrushBlendMode. */
    washComposite?: import('./brushColorSmudge193.js').ColorSmudgeWashComposite193
    /** Uniform previous-canvas area mean. Fixed64 sample cap. */
    sampling?: { mode: 'uniformMean' | 'adaptiveMean' | 'maskMean'; radius: number; radiusDynamics?: BrushDynamic[] }
    /** Source-over foreground added to sampled canvas before masked transfer.
     * Rate and its input responses multiply effective dab opacity once here;
     * transfer independently applies pickup and effective opacity. No reservoir. */
    foreground?: BrushForeground
    /** LIGHTNESSMAP stores unshaded colour and accumulated height per tile. */
    paintThickness?: {value:number;mode:'overlay'|'overwrite';dynamics?:BrushDynamic[]}
    /** Multiplicative input responses for the pickup/transfer amount. */
    pickupDynamics?: BrushDynamic[]
    /** How strongly the carried paint is laid down per radius travelled. */
    strength: number
  }
}

export interface ImportedBrush {
  /** Server-generated sample, independent of original author artwork. */
  strokePreview?: string
  descriptor: BrushDescriptor
  name: string
  source: string
  /** Hidden from new selection only; immutable descriptors remain available to replay. */
  archived?: boolean
  /** Original author artwork, sanitized PNG at most 128px; display only. */
  preview?: string
  /** Source editor defaults; opacity/flow already contribute to descriptor rendering. */
  sourceDefaults?: { sizePx: number; opacity: number; flow: number }
  warnings: string[]
  compatibility?: BrushCompatibility[]
}
export interface BrushAsset { id: AssetId; size: number; file: string }
export interface BrushLibrary {
  nativePreviews?: Record<string, string>
  /** Picker membership only; resources may include older history versions. */
  selection?: string[]
  schemaVersion: 1
  brushes: ImportedBrush[]
  assets: BrushAsset[]
  skipped: { name: string; reasons: string[] }[]
}

import { hasRoundMarker258Scope,markerControls } from './brushRoundMarker258.js'
import { hasPixelColorSource290Scope } from './brushColorSource290.js'

/** These ordinary paintops apply an incremental alpha mask before their own compositing. */
export function incrementalAlphaGeometryFamily(value: unknown): 'hatching' | 'clone' | 'tangentNormal' | undefined {
  if (!record(value) || value.model !== 'stamp' || value.texture !== undefined
      || !record(value.tip) || value.tip.kind !== 'bitmap' || value.tip.color !== undefined
      || value.tip.material !== undefined || !record(value.tip.animation) || value.tip.animation.mode !== 'incremental'
      || !record(value.behavior) || value.behavior.dual !== undefined || value.behavior.timing !== undefined
      || value.behavior.erase === true || !record(value.behavior.rendering)
      || value.behavior.rendering.accumulation !== 'directOver') return undefined
  if (value.version === 47 && record(value.hatching)) return 'hatching'
  if (value.version === 54 && record(value.clone)) return 'clone'
  if (value.version === 56 && record(value.tangentNormal)) return 'tangentNormal'
  return undefined
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function numberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}
const ASSET = /^asset:[a-f0-9]{64}$/
/** Validate untrusted conversion output at both ends of the wire. Imported
 * presets currently target the stamp model, with explicit conversion warnings. */
/** PNG display payloads never become brush resources or execution inputs. */
function isBrushPreview(value: unknown): boolean {
  if (typeof value !== 'string' || value.length > 90022 || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return false
  try {
    const bytes = atob(value.slice(22))
    if (bytes.slice(0, 8) !== '\x89PNG\r\n\x1a\n' || bytes.slice(12, 16) !== 'IHDR') return false
    const dimension = (offset: number) => Array.from(bytes.slice(offset, offset + 4)).reduce((n, c) => n * 256 + c.charCodeAt(0), 0)
    return bytes.length >= 33 && dimension(16) > 0 && dimension(16) <= 128 && dimension(20) > 0 && dimension(20) <= 128
  } catch { return false }
}

function isBrushSampleUrl(value: unknown): boolean { return typeof value === 'string' && /^\/api\/brush-gallery\/previews\/[a-f0-9]{64}(?:\?roomId=[A-Za-z0-9_%.~-]+)?$/.test(value) }
export function isBrushLibrary(value: unknown, limits: { maxBytes?: number; maxBrushes?: number; maxAssets?: number } = {}): value is BrushLibrary {
 return isBrushLibraryWithMaskContext(value,limits)
}
/** Private WIP resource proof; it does not admit the 265 root or authorize painting. */
export function validateHatchingMask265Child(root:unknown, assets:unknown):boolean {
 if(!hasHatchingMaskWash265Candidate(root)||!record(root)||!record(root.behavior)||!record(root.behavior.dual))return false
 return isBrushLibraryWithMaskContext({schemaVersion:1,assets,brushes:[{name:'secondary',source:'private',warnings:[],descriptor:root.behavior.dual.brush}],skipped:[]},{},root)
}
/** Only internal recursion can supply the actual validated190 parent. */
function isBrushLibraryWithMaskContext(value:unknown,limits:{maxBytes?:number;maxBrushes?:number;maxAssets?:number}={},maskRoot?:unknown):value is BrushLibrary {
  if (!record(value) || value.schemaVersion !== 1 || !Array.isArray(value.assets) || !Array.isArray(value.brushes)
    || !Array.isArray(value.skipped) || value.brushes.length > (limits.maxBrushes ?? 512) || value.assets.length > (limits.maxAssets ?? 8192)) return false
  if (value.selection !== undefined && (!Array.isArray(value.selection) || value.selection.length > 512 || !value.selection.every(v => typeof v === 'string' && /^(?:native:[A-Za-z]+|brush:imported-[a-f0-9]+@\d+)$/.test(v)))) return false
  if (value.nativePreviews !== undefined && (!record(value.nativePreviews) || Object.keys(value.nativePreviews).length > 20 || !Object.values(value.nativePreviews).every(isBrushSampleUrl))) return false
  const ids = new Set<string>()
  const assetSizes = new Map<string, number>()
  let bytes = 0
  for (const a of value.assets) {
    if (!record(a) || typeof a.id !== 'string' || !ASSET.test(a.id) || ids.has(a.id)
      || !numberIn(a.size, 2, 2048) || !Number.isInteger(a.size) || (a.size & (a.size - 1)) !== 0
      || a.file !== `${a.id.slice(6)}.bin`) return false
    ids.add(a.id); assetSizes.set(a.id, a.size); bytes += a.size * a.size
  }
  if (bytes > (limits.maxBytes ?? 256 * 1024 * 1024)) return false
  const keys = new Set<string>()
  const ref = (id: unknown): boolean => typeof id === 'string' && ids.has(id)
  for (const b of value.brushes) {
    if (!record(b) || typeof b.name !== 'string' || b.name.length > 256 || typeof b.source !== 'string' || b.source.length > 256
      || !Array.isArray(b.warnings) || b.warnings.length > 100 || !b.warnings.every(w => typeof w === 'string' && w.length <= 2000)
      || !record(b.descriptor)) return false
    if (b.archived !== undefined && typeof b.archived !== 'boolean') return false
    if (b.sourceDefaults !== undefined && (!record(b.sourceDefaults)
      || Object.keys(b.sourceDefaults).some(key => !['sizePx','opacity','flow'].includes(key))
      || !numberIn(b.sourceDefaults.sizePx, (record(b.descriptor.spray)&&b.descriptor.spray.version===3)||(record(b.descriptor.curveTrace)&&b.descriptor.curveTrace.version===3)||(record(b.descriptor.tip)&&record(b.descriptor.tip.generatorSize)&&b.descriptor.tip.generatorSize.version===1)?0:0.01, 10000)
      || !numberIn(b.sourceDefaults.opacity, 0, 1) || !numberIn(b.sourceDefaults.flow, 0, 1))) return false
    if (b.preview !== undefined && !isBrushPreview(b.preview)) return false
    if (b.strokePreview !== undefined && !isBrushSampleUrl(b.strokePreview)) return false
    const d = b.descriptor
    if(d.cloneSourceOrigin!==undefined){
      const o=d.cloneSourceOrigin,c=d.clone
      if(!record(c)||!record(o)||Object.keys(o).some(k=>!['offsetX','offsetY','reset','composite','sourceLayerPolicy'].includes(k))||!numberIn(o.offsetX,-1e7,1e7)||!numberIn(o.offsetY,-1e7,1e7)||o.reset!==undefined&&(o.reset!==true||c.moveSourcePoint!==true||c.resetSourcePoint!==undefined))return false
      if(o.sourceLayerPolicy!==undefined&&(o.sourceLayerPolicy!=='picked-layer-v1'||maskRoot!==undefined||c.source!==undefined||record(d.behavior)&&d.behavior.dual!==undefined))return false
      if(o.composite!==undefined&&(maskRoot!==undefined||!record(d.behavior)||d.behavior.erase!==undefined||d.behavior.dual!==undefined
        ||o.composite==='normal'||!isExperimentComposite(o.composite)&&!BRUSH_BLEND_MODES.includes(o.composite as BrushBlendMode)))return false
    }
    if(d.version===294&&(maskRoot!==undefined||!record(d.cloneSourceOrigin)||d.cloneSourceOrigin.reset!==undefined
      ||!record(d.clone)||Object.keys(d.clone).length!==2||!record(d.behavior)||d.behavior.erase!==true
      ||!record(d.tip)||['color','material','imageSampling','animation','autoNoise'].some(k=>(d.tip as Record<string,unknown>)[k]!==undefined)))return false
    if(record(d.tip)&&d.tip.generatorRatio!==undefined&&d.version!==277)return false
    if(record(d.tip)&&d.tip.generatorSize!==undefined){
      const g=d.tip.generatorSize
      if(!record(g)||Object.keys(g).some(k=>!['version','authoredDiameter','masterCoefficient','maxDiameter'].includes(k))||g.version!==1||g.authoredDiameter!==0||!['round','procedural'].includes(String(d.tip.kind)))return false
      if((g.masterCoefficient===undefined)!==(g.maxDiameter===undefined))return false
      if(g.masterCoefficient!==undefined&&(maskRoot===undefined||!numberIn(g.masterCoefficient,.01,8)||g.maxDiameter!==3000))return false
    }
    if(record(d.curveTrace)&&d.curveTrace.version===3 && (maskRoot!==undefined
      || !Array.isArray(d.sizeByPressure) || !d.sizeByPressure.every(p=>Array.isArray(p)&&p[1]===1)
      || !record(d.tip) || d.tip.aspect!==1))return false
    if(d.version===262&&(maskRoot!==undefined||!hasImageStampErase262Scope(d)))return false
    if(d.version===260&&!hasIndependentMask190Scope(maskRoot??d))return false
    if(d.markerComposite!==undefined&&d.version!==195&&d.version!==258)return false
    if(d.version===258&&(maskRoot!==undefined||!hasRoundMarker258Scope(d)))return false
    if(d.version===227&&(maskRoot!==undefined||!hasCurveWash227Scope(d)))return false
    if(d.version===226&&(maskRoot!==undefined||!hasBristleErase226Scope(d)))return false
    if(d.version===225&&(maskRoot!==undefined||!hasCurveErase225Scope(d)))return false
    if(d.version===224&&(maskRoot!==undefined||!hasHatchingErase224Scope(d)))return false
    if(d.version===223&&(maskRoot!==undefined||!hasHatchingWash223Scope(d)))return false
    if(d.version===263&&(maskRoot!==undefined||!hasHatchingOpaqueWash263Scope(d)))return false
    if(d.version===266&&(maskRoot!==undefined||!hasHatchingNoisyWash266Candidate(d)))return false
    if(d.version===267&&(maskRoot!==undefined||!hasHatchingTextureWash267Candidate(d)))return false
    const hatching265=maskRoot===undefined&&hasHatchingMaskWash265Candidate(d)
    if(d.version===265&&!hatching265)return false
    if((d.version===222||d.version===275)&&(maskRoot!==undefined||!hasHatchingTexture222Scope(d)))return false
    if((d.version===218||d.version===219||d.version===220||d.version===221)&&(maskRoot!==undefined||!hasCloneTexture218Scope(d)))return false
    if((d.version===216||d.version===217)&&(maskRoot!==undefined||!record(d.tangentNormal)||d.tangentNormal.direction!=='rotation'))return false
    if((d.version===215||hasKritaTilt215Controls(d))&&(maskRoot!==undefined||!hasKritaTilt215Scope(d)&&!hasSketchTilt194Scope(d)&&!hasSmudgeTilt193Scope(d)&&!hasFilterTilt192Scope(d)&&!hasCloneTiltScope(d)&&!hasTangentTiltScope(d)&&!hasStationaryRateTiltScope(d)&&!hasRecordedPen188Scope(d)))return false
    if((d.version===271||d.version===272)&&(maskRoot!==undefined||!hasParticleWideScope(d)))return false
    if(d.version===270&&(maskRoot!==undefined||!hasDeformTimer160Scope(d)))return false
    if(d.version===214&&(maskRoot!==undefined||!hasDeformWide214Scope(d)))return false
    if((d.version===211||record(d.tip)&&record(d.tip.alphaThreshold)&&d.tip.alphaThreshold.alignment!==undefined)&&(maskRoot!==undefined||!hasPixelAlignment211Scope(d)))return false
    if(d.version===213&&(maskRoot!==undefined||!record(d.clone)||d.clone.resetSourcePoint!==true||!isCloneDescriptor(d)))return false
    if((d.version===210||d.version===278||d.dyna!==undefined)&&(maskRoot!==undefined||!hasDyna210Scope(d)))return false
    if(d.version===234&&(maskRoot!==undefined||!hasGihRandom234Scope(d)))return false
    if (d.version === 282 || record(d.behavior) && record(d.behavior.rendering) && isPixelBinaryMode(d.behavior.rendering.blendMode)) {
      if (maskRoot !== undefined || !hasPixelBinaryScope(d)) return false
    }
    if (d.version === 268 || record(d.behavior) && record(d.behavior.rendering) && isPixelModuloMode(d.behavior.rendering.blendMode)) {
      if (maskRoot !== undefined || !hasPixelModuloScope(d)) return false
    }
    if((d.version===254||record(d.behavior)&&record(d.behavior.rendering)&&['hsyTint','hsyLuminize','hsyIncreaseSaturation','hsyDecreaseSaturation','hsyIncreaseLuminosity','hsyDecreaseLuminosity'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!hasPixelHsy254Scope(d)))return false
    if((d.version===253||record(d.behavior)&&record(d.behavior.rendering)&&['hslColor','hslHue','hslSaturation','hslIncreaseSaturation','hslDecreaseSaturation','hslLightness','hslIncreaseLightness','hslDecreaseLightness'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!hasPixelHsl253Scope(d)))return false
    if((d.version===252||record(d.behavior)&&record(d.behavior.rendering)&&['hsiColor','hsiHue','hsiSaturation','hsiIncreaseSaturation','hsiDecreaseSaturation','hsiIntensity','hsiIncreaseIntensity','hsiDecreaseIntensity'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!hasPixelHsi252Scope(d)))return false
    if((d.version===251||record(d.behavior)&&record(d.behavior.rendering)&&['hsvColor','hsvHue','hsvSaturation','hsvIncreaseSaturation','hsvDecreaseSaturation','hsvValue','hsvIncreaseValue','hsvDecreaseValue'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!hasPixelHsv251Scope(d)))return false
    if((d.version===250||record(d.behavior)&&record(d.behavior.rendering)&&['easyDodge','easyBurn'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!hasPixelEasy250Scope(d)))return false
    if((d.version===247||record(d.behavior)&&record(d.behavior.rendering)&&['pNormA','pNormB'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!hasPixelPNorm247Scope(d)))return false
    if((d.version===249||record(d.behavior)&&record(d.behavior.rendering)&&['softLightPhotoshop','softLightIFS','softLightPegtop','shadeIFS','fogDarkenIFS','flatLight','superLight','tintIFS','fogLightenIFS','luminositySAI'].includes(String(d.behavior.rendering.blendMode)))&&!(record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.blendMode==='softLightPhotoshop'&&hasDyna210Scope(d))&&(maskRoot!==undefined||!hasPixelSoftVariants249Scope(d)))return false
    if((d.version===248||record(d.behavior)&&record(d.behavior.rendering)&&['kritaHardMixSofter','lambertLighting','lambertLightingGamma22','pixelGreater','pixelDestinationIn','pixelDestinationAtop','pixelAlphaDarken','pixelMarker','pixelBehind','pixelCopyRed','pixelCopyGreen','pixelCopyBlue','pixelCombineNormal','pixelTangentNormalMap','pixelCopy','hardOverlay','penumbraA','penumbraB','penumbraC','penumbraD'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!(record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.blendMode==='pixelBehind'&&hasDyna210Scope(d)||hasPixelPenumbra248Scope(d))))return false
    if((d.version===246||record(d.behavior)&&record(d.behavior.rendering)&&['interpolation','interpolation2x'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!hasPixelInterpolation246Scope(d)))return false
    if(d.version===244&&(maskRoot!==undefined||!hasMyPaintTilt244Scope(d)))return false
    if(maskRoot!==undefined&&record(d.mypaint)&&d.mypaint.kritaSampling!==undefined)return false
    if(maskRoot!==undefined&&record(d.mypaint)&&d.mypaint.inputPolicy!==undefined)return false
    if((d.version===255||d.version===256||d.version===257)&&(maskRoot!==undefined||!isMyPaintDescriptor(d)))return false
    if((d.version===245||record(d.behavior)&&record(d.behavior.rendering)&&['glow','reflect','heat','freeze','glowHeat','heatGlow','reflectFreeze','freezeReflect','heatGlowFreezeReflectHybrid'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!hasPixelQuadratic245Scope(d)))return false
    if((d.version===243||record(d.behavior)&&record(d.behavior.rendering)&&['gammaDark','gammaLight','gammaIllumination'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!hasPixelGamma243Scope(d)))return false
    if((d.version===242||record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.blendMode==='parallel')&&(maskRoot!==undefined||!(hasDyna210Scope(d)||hasPixelParallel242Scope(d))))return false
    if((d.version===241||record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.blendMode==='geometricMean')&&(maskRoot!==undefined||!hasPixelGeometricMean241Scope(d)))return false
    if((d.version===240||record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.blendMode==='arcTangent')&&(maskRoot!==undefined||!hasPixelArcTangent240Scope(d)))return false
    if((d.version===239||record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.blendMode==='additiveSubtractive')&&(maskRoot!==undefined||!hasPixelAdditiveSubtractive239Scope(d)))return false
    if((d.version===238||record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.blendMode==='negation')&&(maskRoot!==undefined||!hasPixelNegation238Scope(d)))return false
    if((d.version===237||record(d.behavior)&&record(d.behavior.rendering)&&['grainMerge','grainExtract'].includes(String(d.behavior.rendering.blendMode)))&&(maskRoot!==undefined||!(hasDyna210Scope(d)||hasPixelGrain237Scope(d))))return false
    if((d.version===236||record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.blendMode==='allanon')&&(maskRoot!==undefined||!hasPixelAllanon236Scope(d,true)))return false
    if((d.version===233||d.version===277)&&(maskRoot!==undefined||!hasPixelThin233Scope(d)))return false
    if(d.version===293&&(maskRoot!==undefined||!hasParticleWash134Scope(d)))return false
    if(d.version===232&&(maskRoot!==undefined||!hasParticleErase232Scope(d)))return false
    if(d.version===231&&(maskRoot!==undefined||!hasPixelPressureIn231Scope(d)))return false
    if(d.version===230&&(maskRoot!==undefined||!hasPixelDarken230Scope(d)))return false
    if((d.version===290||record(d.behavior)&&d.behavior.colorSource!==undefined)&&(maskRoot!==undefined||!hasPixelColorSource290Scope(d)))return false
    if(d.version===273&&(maskRoot!==undefined||!hasTangentNormalWash136Scope(d)))return false
    if(d.version===295&&(maskRoot!==undefined||!hasTangentTexture295Scope(d)))return false
    if(d.version===209&&(maskRoot!==undefined||!hasTangentNormalWash136Scope(d)))return false
    if(d.version===291&&(maskRoot!==undefined||d.grid===undefined))return false
    if(d.version===208&&(maskRoot!==undefined||!hasGridWash137Scope(d)))return false
    if(d.version===207&&(maskRoot!==undefined||!hasTangentNormalWash136Scope(d)))return false
    if(d.version===206&&(maskRoot!==undefined||!hasTangentNormalWash136Scope(d)))return false
    if(d.version===205&&(maskRoot!==undefined||!hasBristleSoak139Scope(d)||!record(d.behavior)||!record(d.behavior.dynamics)||!record(d.behavior.dynamics.angle)||d.behavior.dynamics.angle.control!=='tiltDirection'))return false
    if(d.version===204&&(maskRoot!==undefined||d.model!=='stamp'||!record(d.hatching)||!record(d.tip)||d.tip.kind!=='procedural'||!record(d.tip.profile)||d.tip.profile.kind!=='standard'||!record(d.tip.autoNoise)||d.tip.autoShape!==undefined||d.tip.alphaThreshold!==undefined||['mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)||!record(d.behavior)||d.behavior.dual!==undefined||d.behavior.timing!==undefined||!record(d.behavior.rendering)||d.behavior.rendering.blendMode!=='normal'||d.behavior.rendering.accumulation!=='directOver'))return false
    if((d.version===203||d.version===281)&&(maskRoot!==undefined||!hasBristleWash135Scope(d)))return false
    const particle212=hasParticleMask212Candidate(d)
    if(d.version===212&&(!particle212||maskRoot!==undefined))return false
    const particle212Child=hasParticleMask212Candidate(maskRoot)&&record(maskRoot)&&record(maskRoot.behavior)&&record(maskRoot.behavior.dual)&&maskRoot.behavior.dual.brush===d
    const native202=d.version===202
    if(native202&&!hasNativePixel202Scope(d))return false
    const dissolve201=d.version===201
    const greater198=d.version===198
    const greaterBehavior=d.behavior,greaterRender=record(greaterBehavior)?greaterBehavior.rendering:undefined
    if(record(greaterRender)&&greaterRender.pixelComposite!==undefined&&!greater198&&!dissolve201)return false
    if(greater198||dissolve201){
      const t=d.tip
      if(maskRoot!==undefined||d.model!=='stamp'||d.paperInteraction!==0||!record(t)||!record(greaterBehavior)||!record(greaterRender)
        ||greaterRender.pixelComposite!==(dissolve201?'dissolve':'greater')||greaterRender.blendMode!=='normal'
        ||(greaterRender.accumulation!=='alphaDarken'&&!(dissolve201&&greaterRender.accumulation==='directOver'))
        ||['color','material','animation','imageSampling'].some(k=>t[k]!==undefined)
        ||['dual','timing','wetMix','erase','colorAdjustment','colorMix'].some(k=>greaterBehavior[k]!==undefined)
        ||['wet','texture','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined))return false
    }
    const mix197=d.version===197
    if(record(d.behavior)&&d.behavior.colorMix!==undefined&&!mix197)return false
    if(mix197){
      const b197=d.behavior,t197=d.tip
      if(maskRoot!==undefined||d.model!=='stamp'||d.paperInteraction!==0||!record(t197)||!record(b197)||!record(b197.colorMix)||!record(b197.rendering)
        ||b197.rendering.blendMode!=='normal'||b197.rendering.accumulation!=='alphaDarken'&&b197.rendering.accumulation!=='directOver'
        ||['color','material','animation','imageSampling'].some(k=>t197[k]!==undefined)
        ||['dual','timing','wetMix','erase'].some(k=>b197[k]!==undefined)
        ||['wet','texture','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined))return false
    }
    const cloneRadialAA200=d.version===200
    if(cloneRadialAA200){
      const behavior200=d.behavior
      if(maskRoot!==undefined||d.model!=='stamp'||d.paperInteraction!==0||!record(d.clone)||d.clone.healing!==undefined||!record(d.tip)||!record(d.tip.profile)||d.tip.profile.kind!=='radialCurve'||d.tip.profile.antialias!==true||d.tip.autoShape!==undefined
        ||['wet','texture','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','mypaint','tangentNormal'].some(k=>d[k]!==undefined)
        ||!record(behavior200)||['dual','timing','wetMix','erase','softness'].some(k=>behavior200[k]!==undefined)||!record(behavior200.rendering)||behavior200.rendering.blendMode!=='normal'||behavior200.rendering.accumulation!=='directOver')return false
    }
    const radialAA297=d.version===297
    if(radialAA297){
      const tip=d.tip, behavior=d.behavior
      if(maskRoot!==undefined||d.model!=='stamp'||d.paperInteraction!==0||!record(tip)||!record(tip.profile)||tip.profile.antialias!==true
        ||!(tip.profile.kind==='radialCurveSoftness'||tip.profile.kind==='radialCurve'&&record(tip.autoShape)&&record(tip.autoNoise))
        ||['wet','texture','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)
        ||!record(behavior)||['dual','timing','wetMix','colorMix'].some(k=>behavior[k]!==undefined)
        ||!record(behavior.rendering)||behavior.rendering.blendMode!=='normal'||!['directOver','alphaDarken'].includes(String(behavior.rendering.accumulation)))return false
    }
    const radialAA199=d.version===199
    if(radialAA199){
      const behavior199=d.behavior
      if(maskRoot!==undefined||d.model!=='stamp'||d.paperInteraction!==0||!record(d.tip)||!record(d.tip.profile)||d.tip.profile.kind!=='radialCurve'||d.tip.profile.antialias!==true||d.tip.autoShape!==undefined
        ||['wet','texture','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)
        ||!record(behavior199)||['dual','timing','wetMix','softness'].some(k=>behavior199[k]!==undefined)||!record(behavior199.rendering)||behavior199.rendering.blendMode!=='normal'||!['directOver','alphaDarken'].includes(String(behavior199.rendering.accumulation)))return false
    }
    const radialAA196=d.version===196
    if(radialAA196){
      const behavior196=d.behavior
      if(maskRoot!==undefined||d.model!=='stamp'||d.paperInteraction!==0||!record(d.tip)||!record(d.tip.profile)||d.tip.profile.kind!=='radialCurve'||d.tip.profile.antialias!==true||!record(d.tip.autoShape)
        ||['wet','texture','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)
        ||!record(behavior196)||['dual','timing','wetMix','erase','softness'].some(k=>behavior196[k]!==undefined)||!record(behavior196.rendering)||behavior196.rendering.blendMode!=='normal'||behavior196.rendering.accumulation!=='directOver')return false
    }
    const stationaryRole=maskRoot===undefined?resolveStationary195Role(d):null
    const stationary195=stationaryRole!==null
    if(d.version===195&&!stationary195)return false
    if(record(d.behavior)&&record(d.behavior.timing)&&d.behavior.timing.version===2&&!stationary195&&!hatching265&&!particle212)return false
    const stationaryPixel=stationaryRole?.family==='pixel'
    const stationaryComponent=isStationary195Component(maskRoot,d)
    const sketch194=hasSketch194Scope(d)||stationaryRole?.family==='sketch',spray194=hasSpray194Scope(d)||stationaryRole?.family==='spray',native194=sketch194||spray194
    if(d.version===194&&(!native194||maskRoot!==undefined))return false
    if(!native194&&(record(d.sketch)&&d.sketch.composite!==undefined||record(d.spray)&&d.spray.composite!==undefined))return false
    const smudge193=hasColorSmudge193Scope(d)||stationaryRole?.family==='smudge'
    if(d.version===193&&!smudge193)return false
    if(record(d.tip)&&d.tip.sourceGeometry!==undefined){
      const g=d.tip.sourceGeometry,side=assetSizes.get(String(d.tip.mask)),bounds=d.tip.maskBounds
      if(!smudge193&&!native194||!record(g)||Object.keys(g).some(k=>!['version','width','height'].includes(k))||g.version!==1||d.tip.kind!=='bitmap'||d.tip.animation!==undefined||!side||!numberIn(g.width,1,side)||!Number.isInteger(g.width)||!numberIn(g.height,1,side)||!Number.isInteger(g.height)||!record(bounds))return false
      const w=Number(g.width),h=Number(g.height),longest=Math.max(w,h),expected={x:(Math.floor((side-w)/2)+(w-longest)/2)/side,y:(Math.floor((side-h)/2)+(h-longest)/2)/side,width:longest/side,height:longest/side}
      if(expected.x<0||expected.y<0||(['x','y','width','height']as const).some(k=>!Object.is(bounds[k],expected[k])))return false
    }
    const filter192=hasFilterMask192Scope(d)||stationaryRole?.family==='filter'
    if(d.version===192&&!filter192)return false
    const texture191=stationaryPixel||stationaryComponent&&d.version===191||isTextureCombinations191Scope(d)||isTextureCombinations191Component(maskRoot,d)||filter192||smudge193
    if(d.version===191&&!texture191)return false
    const hatching265Child=hasHatchingMaskWash265Candidate(maskRoot)&&record(maskRoot)&&record(maskRoot.behavior)&&record(maskRoot.behavior.dual)&&maskRoot.behavior.dual.brush===d
    const mask190=particle212||particle212Child||hatching265||hatching265Child||native202||stationaryComponent||hasIndependentMask190Scope(d)||isIndependentMask190Component(maskRoot,d)||isSketchSpray194Component(maskRoot,d)||texture191||native194
    const orderedPixel = maskRoot === undefined && record(d.behavior) && record(d.behavior.sequentialRandom) && d.behavior.sequentialRandom.policy === 'opacityFlow'
    if((d.version===190||d.version===260)&&!mask190||usesNativeMask190Controls(d.behavior)&&!mask190&&!stationary195&&d.version!==258&&!hasPixelPressureIn231Scope(d)&&!orderedPixel&&!(maskRoot===undefined&&(hasAdapterSensor872Scope(d)||hasRecordedPen188Scope(d)))||record(d.behavior)&&record(d.behavior.dual)&&d.behavior.dual.sizePolicy!==undefined&&!mask190)return false
    if(!mask190&&!stationary195&&d.version!==273&&d.version!==258&&(d.version===188||usesRecordedPen188Controls(d.behavior)&&!(maskRoot===undefined&&hasAdapterSensor872Scope(d)))&&!hasRecordedPen188Scope(d))return false
    if(d.version===187&&!hasIndependentChildAbsoluteSize187Scope(d))return false
    if(d.version===189&&!hasLockedChildAbsoluteSize189Scope(d))return false
    if(d.version===184||d.version===185){
      if(!hasAnimatedAlphaChild184Scope(d))return false
      const child=(d.behavior as {dual:{brush:{tip:{animation:{frames:string[]}}}}}).dual.brush
      const sides=child.tip.animation.frames.map(id=>assetSizes.get(id))
      if(sides.some(side=>side===undefined||side<2||side>512)||sides.some(side=>side!==sides[0]))return false
    }
    if(record(d.behavior)&&record(d.behavior.dual)&&d.behavior.dual.blendMode==='hardMixPhotoshopAlpha'&&!hasPixelAlphaDual170Scope(d)&&!mask190)return false
    if(record(d.behavior)&&record(d.behavior.dual)&&d.behavior.dual.blendMode==='hardMixSofterPhotoshop'&&!hasPixelAlphaDual168Scope(d)&&!mask190)return false
    const descriptorKeys = ['id','version','model','category','tip','paperInteraction','spacing','flow','flowPer','flowSpan','sizeByPressure','flowByPressure','opacityByPressure','pressureSmoothingPx','opacity','scatter','texture','wet','behavior','mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','dyna','deform','filter','clone','cloneSourceOrigin','mypaint','tangentNormal']
    if (Object.keys(d).some(key => !descriptorKeys.includes(key))) return false
    if (typeof d.id !== 'string' || !/^imported-[a-f0-9]{16,64}$/.test(d.id) || !numberIn(d.version, 1, 10000)
      || !Number.isInteger(d.version) || !['stamp','mixer'].includes(String(d.model)) || !['line','paint','wet','soft','texture','scatter'].includes(String(d.category))
      || !record(d.tip) || !['round','bitmap','procedural'].includes(String(d.tip.kind))
      || ((d.tip.kind === 'bitmap' || d.tip.mask !== undefined) && !ref(d.tip.mask))
      || !numberIn(d.tip.hardness, 0, 1) || !numberIn(d.tip.aspect, 1, 100) || !numberIn(d.tip.angle, -Math.PI * 2, Math.PI * 2)
      || !['fixed','path','travel'].includes(String(d.tip.rotation))
      || !numberIn(d.paperInteraction, 0, 1) || !numberIn(d.spacing, 0.000001, 2) || !numberIn(d.flow, 0, 1)
      || !['pass','stamp'].includes(String(d.flowPer)) || !numberIn(d.opacity, 0, 1)
      || !numberIn(d.pressureSmoothingPx, 0, 100) || !curve(d.sizeByPressure, 8) || !curve(d.flowByPressure) || !curve(d.opacityByPressure)) return false
    if(!stationary195&&!particle212&&!filter192&&!native194&&brushDynamicInputs(d as unknown as BrushDescriptor).some(control=>control.randomSource?.kind==='grafettoSourceTime-v1')&&(Number(d.version)<81||(d.model!=='stamp'&&!texture191&&!hasLegacySmudgeTiming129Scope(d))||['spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)))return false
    if(!stationary195&&d.model==='mixer'&&Number(d.version)>=129&&record(d.behavior)&&d.behavior.timing!==undefined&&!texture191&&!hasLegacySmudgeTiming129Scope(d)&&!hasDeformTimer160Scope(d))return false
    if(d.tip.autoNoise!==undefined){
      const noise=d.tip.autoNoise
      if(!record(noise)||Object.keys(noise).length!==3||Object.keys(noise).some(k=>!['version','density','randomness'].includes(k))||noise.version!==1||!numberIn(noise.density,0,1)||!numberIn(noise.randomness,0,1)||Number(d.version)<74||!filter192&&!smudge193&&!native194&&d.model!=='stamp'||d.tip.kind!=='procedural'||!record(d.tip.profile)||!['standard','gaussian','radialCurve','radialCurveSoftness','gaussian2D','curveRectangle','curveRectangleSoftness'].includes(String(d.tip.profile.kind))||['sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined&&!(filter192&&k==='filter'||sketch194&&k==='sketch'||(d.version===204||d.version===266||d.version===267||hatching265)&&k==='hatching')))return false
      if(!spray194&&d.spray!==undefined&&(Number(d.version)<96||!record(d.spray)||!record(d.spray.particle)||d.spray.particle.shape!=='tip'||d.spray.particle.image===true||!record(d.spray.color)||['sampleInput','mixBackground','fillBackground'].some(k=>(d.spray as {color:Record<string,unknown>}).color[k]===true)||!record(d.behavior)||d.behavior.dual!==undefined))return false
    }
    if(d.tip.autoShape!==undefined&&(!record(d.tip.autoShape)||Object.keys(d.tip.autoShape).some(k=>!['version','spikes'].includes(k))||d.tip.autoShape.version!==1||!numberIn(d.tip.autoShape.spikes,3,20)||!Number.isInteger(d.tip.autoShape.spikes)||!filter192&&!smudge193&&!native194&&d.model!=='stamp'||d.tip.kind!=='procedural'||!record(d.tip.profile)||!['standard','gaussian','radialCurve','radialCurveSoftness','gaussian2D','curveRectangle','curveRectangleSoftness'].includes(String(d.tip.profile.kind))))return false
    if(record(d.behavior)&&d.behavior.mirror!==undefined&&(['sketch','bristle','curveTrace','particle','grid','experiment','deform','mypaint'].some(k=>d[k]!==undefined)||d.hatching!==undefined&&Number(d.version)<94))return false
    // New canonical source policies require their complete root scope. Schema
    // validators alone cannot establish an operation-owned BEGIN capability.
    if(record(d.clone)&&(d.clone.source!==undefined||d.clone.sourcePolicy!==undefined||d.clone.healing!==undefined)&&!hasCloneProjection149Scope(d,stationary195?STATIONARY195_STRUCTURE:undefined)&&!hasCloneHealing152Scope(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    if(record(d.spray)&&record(d.spray.color)&&d.spray.color.sourcePolicy!==undefined&&!spray194&&!hasSpraySource146Scope(d))return false
    if(record(d.deform)&&d.deform.sourcePolicy!==undefined&&!hasDeformOldData145Scope(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    if(d.version===186&&!hasFilterHostInitial186Scope(d))return false
    if(record(d.filter)&&(d.filter.smudgeMode!==undefined||d.filter.sourcePolicy!==undefined)&&!hasFilterSmudge147Scope(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    if(record(d.experiment)&&(d.experiment.fill!==undefined||d.experiment.patternPolicy!==undefined)&&!hasExperimentCurrentPattern158Scope(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    if(!isTangentNormalDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined)||!isMyPaintDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined)||!isCloneDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined)||!isFilterDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined)||!isDeformDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined)||!isGridDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined)||!particle212&&!isParticleDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined)||!isExperimentDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    if (record(d.behavior)) {
      const softnessModulation = record(d.behavior.modulations) && d.behavior.modulations.softness !== undefined
      const visualSoftness = d.behavior.softness !== undefined || record(d.behavior.dynamics) && d.behavior.dynamics.softness !== undefined
      const softnessProfile = record(d.tip.profile) ? d.tip.profile.kind : undefined
      const orderedGaussian = !visualSoftness && (softnessProfile === 'gaussian' || softnessProfile === 'gaussian2D') &&
        record(d.behavior.sequentialRandom) && d.behavior.sequentialRandom.policy === 'opacityFlow'
      if ((visualSoftness || softnessModulation) && (d.model !== 'stamp' ||
          !['standard', 'radialCurveSoftness', 'curveRectangleSoftness'].includes(String(softnessProfile)) && !orderedGaussian)) return false
    }
    if(!hatching265&&!isHatchingDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    if(!isCurveTraceDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    if(record(d.bristle)&&d.bristle.initialization!==undefined&&!hasBristleResize141Scope(d,stationary195?STATIONARY195_STRUCTURE:undefined)&&!hasBristleSource143Scope(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    if(record(d.bristle)&&record(d.bristle.initialization)&&d.bristle.initialization.resizePolicy==='source-area143-v1'&&(!ref(d.bristle.initialization.sourceMask)||assetSizes.get(String(d.bristle.initialization.sourceMask))!==d.bristle.initialization.sourceSide))return false
    if(record(d.bristle)&&d.bristle.soak!==undefined&&!hasBristleSoak139Scope(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    // Saturation requires an explicitly compiled immutable lookup (revision93).
    if(record(d.behavior)&&((record(d.behavior.dynamics)&&d.behavior.dynamics.lightnessStrength!==undefined)||(record(d.behavior.modulations)&&d.behavior.modulations.lightnessStrength!==undefined))&&!(Number(d.version)>=90&&d.model==='stamp'&&record(d.tip.material)&&d.tip.material.kind==='lightness'&&['spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].every(k=>d[k]===undefined)))return false
    if(record(d.bristle)&&d.bristle.version===2){
      if(Number(d.version)<72||!record(d.bristle.ink))return false
      const ink=d.bristle.ink,lookup=d.bristle.saturationLookup
      if(ink.useSaturation===true){
        if(Number(d.version)<93||!isBristleSaturationLookup(lookup)||!ref(lookup.asset)||!Array.isArray(ink.depletion)||!ink.depletion.every(v=>typeof v==='number'&&v===Math.fround(v)))return false
        let side=2;while(side*side<lookup.byteLength)side*=2
        if(assetSizes.get(lookup.asset)!==side)return false
      }else if(ink.useSaturation!==false||lookup!==undefined)return false
    }
    if(d.bristle!==undefined&&record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.accumulation==='alphaDarken'&&!hasBristleWash135Scope(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    if(!isBristleDescriptor(d,stationary195?STATIONARY195_STRUCTURE:undefined))return false
    if(sketch194&&record(d.sketch)&&d.tip.kind==='bitmap'&&d.tip.animation===undefined){
      const dims=d.sketch.maskSize,g=d.tip.sourceGeometry,side=assetSizes.get(String(d.tip.mask)),bounds=d.tip.maskBounds
      if(!Array.isArray(dims)||dims.length!==2||!dims.every(n=>numberIn(n,1,2048)&&Number.isInteger(n))||!side||!record(bounds))return false
      const [w,h]=dims as number[],longest=Math.max(w,h)
      if(w>side||h>side||record(g)&&(g.width!==w||g.height!==h))return false
      const expected={x:(Math.floor((side-w)/2)+(w-longest)/2)/side,y:(Math.floor((side-h)/2)+(h-longest)/2)/side,width:longest/side,height:longest/side}
      if((['x','y','width','height']as const).some(k=>!Object.is(bounds[k],expected[k])))return false
    }
    if(!sketch194&&record(d.sketch)&&d.sketch.maskSignal!==undefined&&!hasSketchImageAlpha162Scope(d)&&!hasSketchProcedural173Scope(d)&&!(hasSketchGih174Scope(d)||hasSketchPressureGih181Scope(d)||hasSketchAngularGih182Scope(d)))return false
    if(!sketch194&&d.sketch!==undefined&&(!isBrushSketch(d.sketch)||d.model!=='stamp'||d.spray!==undefined||d.bristle!==undefined||d.curveTrace!==undefined||d.scatter!==undefined||d.mixer!==undefined||!record(d.behavior)||d.behavior.version!==2||d.behavior.dual!==undefined||(d.behavior.timing!==undefined&&!hasSketchTimer161Scope(d))||d.behavior.wetMix!==undefined||d.behavior.taper!==undefined||d.texture!==undefined||d.wet!==undefined||d.paperInteraction!==0||(d.sketch.mode==='simple'?d.tip.kind!=='round':false)||d.tip.profile!==undefined&&!hasSketchProcedural173Scope(d)||!record(d.behavior.rendering)||d.behavior.rendering.accumulation!=='directOver'||d.behavior.rendering.blendMode!=='normal'))return false
    if(!sketch194&&record(d.sketch)&&d.sketch.mode==='mask'&&!hasSketchProcedural173Scope(d)){
      const sketchTip=d.tip,dims=d.sketch.maskSize,size=assetSizes.get(String(sketchTip.mask)),bounds=sketchTip.maskBounds
      if(Number(d.version)<101||(d.sketch.distanceOpacity===true&&Number(d.version)<114)||sketchTip.kind!=='bitmap'||!Array.isArray(dims)||dims.length!==2||!dims.every(n=>typeof n==='number'&&Number.isInteger(n)&&n>=1&&n<=256)||!size||size>256||sketchTip.aspect!==1||['animation','color','material','imageSampling','autoNoise','autoShape'].some(k=>sketchTip[k]!==undefined&&(k!=='animation'||!(hasSketchGih174Scope(d)||hasSketchPressureGih181Scope(d)||hasSketchAngularGih182Scope(d))))||!record(bounds))return false
      if((hasSketchGih174Scope(d)||hasSketchPressureGih181Scope(d)||hasSketchAngularGih182Scope(d))&&(sketchTip.animation as {frames:string[]}).frames.some(id=>assetSizes.get(id)!==size))return false
      const [w,h]=dims as number[],longest=Math.max(w,h);let side=2**Math.ceil(Math.log2(Math.max(2,longest)));if(longest===side&&((side-w)%2||(side-h)%2))side*=2
      if(size!==side||bounds.x!==(Math.floor((side-w)/2)+(w-longest)/2)/side||bounds.y!==(Math.floor((side-h)/2)+(h-longest)/2)/side||bounds.width!==longest/side||bounds.height!==longest/side)return false
    }
    if(!spray194&&d.spray!==undefined&&record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.accumulation==='alphaDarken'&&!hasSprayWash133Scope(d))return false
    const sprayImage=record(d.spray)&&record(d.spray.particle)&&d.spray.particle.image===true
    const spraySource=record(d.spray)&&record(d.spray.color)&&['sampleInput','mixBackground','fillBackground'].some(k=>(d.spray as {color:Record<string,unknown>}).color[k]===true)
    if(!spray194&&(sprayImage||spraySource)){
      if(Number(d.version)<76||d.model!=='stamp'||d.texture!==undefined||d.wet!==undefined||d.paperInteraction!==0||d.tip.material!==undefined||!record(d.behavior)||d.behavior.dual!==undefined||d.behavior.taper!==undefined||d.behavior.edgeBleed!==undefined||d.behavior.wetMix!==undefined||d.behavior.erase===true||!record(d.behavior.rendering)||d.behavior.rendering.accumulation!=='directOver'||d.behavior.rendering.blendMode!=='normal'||['sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined))return false
      if((d.spray as {particle:{shape:string}}).particle.shape==='tip'&&(d.tip.profile!==undefined||d.tip.imageSampling!==undefined||d.tip.autoShape!==undefined||d.tip.autoNoise!==undefined))return false
      if(sprayImage&&(d.tip.kind!=='bitmap'||!record(d.tip.color)||!Array.isArray(d.tip.color.planes)||'gradient'in d.tip.color))return false
    }
    if(d.spray!==undefined&&Number(d.version)===155&&!hasSprayRectangleNoise155Scope(d))return false
    if(d.spray!==undefined&&(!isBrushSpray(d.spray)||d.model!=='stamp'||d.scatter!==undefined||d.mixer!==undefined||!record(d.behavior)||d.behavior.version!==2))return false
    if (d.tip.kind === 'procedural' && d.tip.profile === undefined) return false
    if (d.tip.profile !== undefined) {
      const profile=d.tip.profile
      if (!record(profile) || !['round','procedural'].includes(String(d.tip.kind))
        || d.tip.mask !== undefined || d.tip.maskBounds !== undefined || d.tip.animation !== undefined || d.tip.material !== undefined
        || !record(d.behavior) || d.behavior.version !== 2 || d.behavior.wetMix !== undefined
        || d.behavior.edgeBleed !== undefined || d.wet !== undefined
        || (record(d.behavior.rendering) && d.behavior.rendering.wetEdges !== undefined && d.behavior.rendering.wetEdges !== 0)
        || typeof profile.antialias !== 'boolean') return false
      const rectangleProfile=['gaussian2D','curveRectangle','curveRectangleSoftness'].includes(String(profile.kind))
      if(!mask190&&rectangleProfile&&(d.model!=='stamp'||d.tip.kind!=='procedural'||d.tip.autoNoise!==undefined&&(Number(d.version)<(d.tip.autoShape!==undefined?296:98))||d.behavior.dual!==undefined||d.spray!==undefined&&!hasSprayRectangleNoise155Scope(d)||['sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)))return false
      if(profile.kind==='gaussian2D'){
        if(Number(d.version)<78||!['ellipse','rectangle'].includes(String(profile.shape))||Object.keys(profile).some(k=>!['kind','shape','horizontalFade','verticalFade','antialias'].includes(k))||!numberIn(profile.horizontalFade,0,1)||!numberIn(profile.verticalFade,0,1))return false
      }else if(profile.kind==='curveRectangle'||profile.kind==='curveRectangleSoftness'){
        const dynamic=profile.kind==='curveRectangleSoftness',allowed=dynamic?['kind','lookup','resolution','encoding','minimum','span','antialias']:['kind','lookup','resolution','encoding','antialias']
        if(Number(d.version)<(dynamic?80:79)||Object.keys(profile).some(k=>!allowed.includes(k))||!ref(profile.lookup)||!numberIn(profile.resolution,1,40000)||!Number.isInteger(profile.resolution)||profile.encoding!==(dynamic?'softness-affine-unorm32be-v1':'unorm32be')||(assetSizes.get(String(profile.lookup))??0)<4||(assetSizes.get(String(profile.lookup))??0)**2<(dynamic?8:4)*(profile.resolution+2)||d.tip.imageSampling!==undefined||d.tip.alphaThreshold!==undefined||dynamic&&(!numberIn(profile.minimum,-65536,65536)||!numberIn(profile.span,1,131072)))return false
      }else if (profile.kind === 'gaussian') {
        if (!filter192&&!smudge193&&!native194&&d.model !== 'stamp' || (!native194&&d.tip.aspect !== 1&&d.tip.autoShape===undefined)
          || Object.keys(profile).some(key=>!['kind','fade','antialias'].includes(key))
          || !numberIn(profile.fade,0.000001,0.999999)) return false
      } else if (profile.kind === 'standard') {
        if (d.tip.kind !== 'procedural' || !['ellipse','rectangle'].includes(String(profile.shape))
          || Object.keys(profile).some(key=>!['kind','shape','horizontalFade','verticalFade','antialias'].includes(key))
          || !numberIn(profile.horizontalFade,0,1) || !numberIn(profile.verticalFade,0,1)) return false
      } else if (profile.kind === 'radialCurve') {
        if (d.tip.kind !== 'procedural' || !filter192&&!smudge193&&!native194&&!radialAA196&&!radialAA199&&!radialAA297&&!cloneRadialAA200&&!(mask190&&d.version===190)&&profile.antialias!==false || profile.encoding!=='unorm32be'
          || Object.keys(profile).some(key=>!['kind','lookup','resolution','encoding','antialias'].includes(key))
          || !ref(profile.lookup) || !numberIn(profile.resolution,1,40000) || !Number.isInteger(profile.resolution)
          || (assetSizes.get(profile.lookup as string) ?? 0)<4
          || ((assetSizes.get(profile.lookup as string) ?? 0)**2)<4*(profile.resolution+2)
          || d.tip.imageSampling!==undefined || d.tip.alphaThreshold!==undefined) return false
      } else if(profile.kind==='radialCurveSoftness') {
        if(d.model!=='stamp'||d.tip.kind!=='procedural'||(!radialAA297&&profile.antialias!==false)||profile.encoding!=='softness-affine-unorm32be-v1'
          ||Object.keys(profile).some(key=>!['kind','lookup','resolution','encoding','minimum','span','antialias'].includes(key))
          ||!ref(profile.lookup)||!numberIn(profile.resolution,1,40000)||!Number.isInteger(profile.resolution)
          ||!numberIn(profile.minimum,-65536,65536)||!numberIn(profile.span,1,131072)
          ||(assetSizes.get(profile.lookup as string)??0)<4||((assetSizes.get(profile.lookup as string)??0)**2)<8*(profile.resolution+2)
          ||d.tip.imageSampling!==undefined||d.tip.alphaThreshold!==undefined)return false
      } else if (profile.kind === 'circleBand') {
        if (d.tip.kind !== 'procedural' || profile.antialias!==true || Object.keys(profile).some(key=>!['kind','antialias','sizeDynamics'].includes(key)) || profile.sizeDynamics!==undefined&&(!(d.version===258||d.version===195)||!markerControls(profile.sizeDynamics))) return false
      } else return false
    }
    // Initial max-alpha primitive has a circular, untextured source. Its
    // entire premultiplied pigment pixel changes only on strictly higher alpha.
    const circleBand=record(d.tip.profile) && d.tip.profile.kind==='circleBand'
    const maximumAlpha=record(d.behavior) && record(d.behavior.rendering) && d.behavior.rendering.accumulation==='maxAlpha'
    if (circleBand || maximumAlpha) {
      if (!circleBand || !maximumAlpha || d.model!=='stamp' || d.tip.aspect!==1 || d.paperInteraction!==0
        || d.tip.mask!==undefined || d.tip.material!==undefined || d.tip.imageSampling!==undefined
        || d.tip.animation!==undefined || d.tip.alphaThreshold!==undefined
        || d.flow!==1 || d.flowPer!=='stamp' || d.flowSpan!==undefined
        || !Array.isArray(d.flowByPressure) || d.flowByPressure.some(point=>!Array.isArray(point)||point[1]!==1)
        || !Array.isArray(d.opacityByPressure) || d.opacityByPressure.some(point=>!Array.isArray(point)||point[1]!==1)
        || (record(d.behavior) && ((record(d.behavior.dynamics) && (d.behavior.dynamics.flow!==undefined || d.behavior.dynamics.opacity!==undefined))
          || (record(d.behavior.modulations) && (d.behavior.modulations.flow!==undefined || d.behavior.modulations.opacity!==undefined))))
        || d.texture!==undefined || d.scatter!==undefined || d.wet!==undefined || d.mixer!==undefined
        || (record(d.behavior) && (d.behavior.dual!==undefined || d.behavior.taper!==undefined
          || (record(d.behavior.rotation) && d.behavior.rotation.projection===true)
          || (record(d.behavior.scatter) && d.behavior.scatter.roundnessJitter!==undefined && d.behavior.scatter.roundnessJitter!==0)
          || (record(d.behavior.dynamics) && d.behavior.dynamics.roundness!==undefined)
          || (record(d.behavior.modulations) && d.behavior.modulations.roundness!==undefined)))) return false
    }
    if (record(d.behavior) && ((record(d.behavior.dynamics) && d.behavior.dynamics.sharpness!==undefined) || (record(d.behavior.modulations) && d.behavior.modulations.sharpness!==undefined)) && d.tip.alphaThreshold===undefined) return false
    if (d.tip.alphaThreshold !== undefined) {
      const threshold=d.tip.alphaThreshold
      if (!record(threshold) || Object.keys(threshold).some(key=>!['value','softness','alignment'].includes(key)) || !numberIn(threshold.value,0,1) || !numberIn(threshold.softness,0,1)) return false
    }
    if (d.tip.packedImage !== undefined) {
      const image = d.tip.packedImage
      if (d.model !== 'stamp' || maskRoot !== undefined || d.tip.kind !== 'bitmap' || d.tip.animation !== undefined ||
          ['spray','sketch','bristle','curveTrace','hatching','grid','particle','deform','filter','clone','mypaint','tangentNormal'].some(key => d[key] !== undefined) ||
          d.tip.maskBounds !== undefined || d.tip.imageSampling !== undefined ||
          d.tip.profile !== undefined || d.tip.autoShape !== undefined || d.tip.sourceGeometry !== undefined || !record(image) ||
          Object.keys(image).some(key => key !== 'width' && key !== 'height') ||
          !numberIn(image.width, 1, 10000) || !Number.isInteger(image.width) ||
          !numberIn(image.height, 1, 10000) || !Number.isInteger(image.height)) return false
      const area = image.width * image.height
      const side = assetSizes.get(String(d.tip.mask))
      if (Math.max(image.width, image.height) < 2048 || side === undefined ||
          area > side * side || area <= (side / 2) ** 2) return false
    }
    if (d.tip.maskBounds !== undefined) {
      const bounds = d.tip.maskBounds
      if (d.tip.kind !== 'bitmap' || !record(bounds)
        || Object.keys(bounds).some(key => !['x','y','width','height'].includes(key))
        || !numberIn(bounds.x,0,1) || !numberIn(bounds.y,0,1)
        || !numberIn(bounds.width,1/2048,1) || !numberIn(bounds.height,1/2048,1)
        || bounds.x + bounds.width > 1 || bounds.y + bounds.height > 1) return false
    }
    if (d.tip.imageSampling !== undefined) {
      const sampling = d.tip.imageSampling
      if (d.tip.kind !== 'bitmap' || d.tip.material !== undefined || !record(sampling)
        || Object.keys(sampling).some(key => !['kind','signal','sourceRect'].includes(key))
        || sampling.kind !== 'integer-pyramid' || (sampling.signal!=='inverse-gray' && sampling.signal!=='inverse-gray-qt')
        || !record(sampling.sourceRect)) return false
      const rect = sampling.sourceRect
      if (Object.keys(rect).some(key => !['x','y','width','height'].includes(key))
        || !numberIn(rect.x,0,2047) || !Number.isInteger(rect.x)
        || !numberIn(rect.y,0,2047) || !Number.isInteger(rect.y)
        || !numberIn(rect.width,1,2048) || !Number.isInteger(rect.width)
        || !numberIn(rect.height,1,2048) || !Number.isInteger(rect.height)) return false
      const animation = record(d.tip.animation) ? d.tip.animation.frames : undefined
      const frames = Array.isArray(animation) ? animation : [d.tip.mask]
      const right = rect.x + rect.width, bottom = rect.y + rect.height
      if (frames.some(id => {
        const size = typeof id === 'string' ? assetSizes.get(id) : undefined
        return size === undefined || right > size || bottom > size
      })) return false
    }
    const originalSensorRgba119=isOriginalRgbaGih119(d)||isEqualOriginalRgbaGih121(d)
    const equalSensorLightness123=isEqualLightnessGih123(d),unequalSensorLightness124=isUnequalLightnessGih124(d)
    const equalSensorGradient125=isEqualGradientGih125(d),unequalSensorGradient126=isUnequalGradientGih126(d)
    const variableChild=record(d.behavior)&&record(d.behavior.dual)&&record(d.behavior.dual.brush)?d.behavior.dual.brush:undefined
    if(!mask190&&record(variableChild)&&record(variableChild.tip)&&record(variableChild.tip.animation)&&variableChild.tip.animation.geometry!==undefined)return false
    if (d.tip.animation !== undefined) {
      const animation = d.tip.animation
      if (d.tip.kind !== 'bitmap' || !record(animation)
        || Object.keys(animation).some(key => !['mode','frames','geometry','rank','cursorPolicy','roundingPolicy','dimensions','randomPolicy','nativePipeCells'].includes(key))
        || !validGihCellCount(animation.nativePipeCells,animation.mode)
        || !['random','incremental','constant','pressure','velocity','angular','xtilt','ytilt','dimensions'].includes(String(animation.mode))
        || (animation.mode==='constant'||animation.mode==='pressure') && Number(d.version)<91
        || animation.mode==='velocity' && Number(d.version)<92
        || animation.mode==='angular' && (Number(d.version)<110||(animation.cursorPolicy!=='first-request-v1'&&animation.cursorPolicy!=='stroke-origin-v1')||!numberIn(animation.rank,2,2147483647)||!Number.isInteger(animation.rank))
        || (animation.mode==='xtilt'||animation.mode==='ytilt') && (Number(d.version)<112||animation.roundingPolicy!=='qt5-half-up-v1'||!numberIn(animation.rank,2,2147483647)||!Number.isInteger(animation.rank))
        || animation.mode!=='dimensions'&&animation.mode!=='xtilt'&&animation.mode!=='ytilt'&&animation.roundingPolicy!==undefined
        || animation.mode!=='dimensions'&&animation.mode!=='angular' && animation.cursorPolicy!==undefined
        || (animation.mode==='dimensions'||animation.mode==='angular'||animation.mode==='xtilt'||animation.mode==='ytilt' ? false : animation.mode==='pressure'||animation.mode==='velocity'||(animation.mode==='random'||animation.mode==='incremental')&&animation.nativePipeCells!==undefined ? !numberIn(animation.rank,1,2147483647)||!Number.isInteger(animation.rank) : animation.rank!==undefined)
        || !Array.isArray(animation.frames) || animation.frames.length < (animation.mode==='dimensions'||animation.mode==='angular'?1:2) || animation.frames.length > (animation.mode==='dimensions'||animation.mode==='random'?1024:256)
        || !animation.frames.every(ref) || animation.frames[0] !== d.tip.mask) return false
      if(animation.mode==='dimensions'){
        const dims=animation.dimensions
        if(Number(d.version)<113||animation.rank!==undefined||animation.geometry!==undefined&&Number(d.version)<118||!Array.isArray(dims)||dims.length<2||(dims.length>5||dims.length===5&&(dims[4]?.mode!=='angular'||dims[4]?.rank!==1||dims.slice(0,4).some(axis=>axis?.mode==='angular')))||!dims.every(v=>record(v)&&Object.keys(v).every(k=>k==='mode'||k==='rank')&&['constant','pressure','velocity','angular','xtilt','ytilt','random','incremental'].includes(String(v.mode))&&numberIn(v.rank,1,2147483647)&&Number.isInteger(v.rank)&&(v.rank!==1||['constant','pressure','incremental','random','angular','xtilt','ytilt','velocity'].includes(String(v.mode)))))return false
        const product=dims.reduce((n,v)=>n*Number(v.rank),1),angular=brushAnimationUsesMode(animation,'angular'),tilt=brushAnimationUsesMode(animation,'xtilt')||brushAnimationUsesMode(animation,'ytilt')
        if(dims.some(v=>v.rank===1)&&animation.frames.length>256&&(d.tip.color!==undefined||d.tip.material!==undefined))return false
        if(animation.nativePipeCells===undefined&&(product>1024||animation.frames.length>Math.min(1024,product+dims[0].rank-1))||dims.every(v=>v.mode==='constant')||(angular?(animation.cursorPolicy!=='first-request-v1'&&animation.cursorPolicy!=='stroke-origin-v1'):animation.cursorPolicy!==undefined)||(tilt?animation.roundingPolicy!=='qt5-half-up-v1':animation.roundingPolicy!==undefined))return false
        const random=brushAnimationUsesMode(animation,'random'),sequence=random||brushAnimationUsesMode(animation,'incremental')
        if(sequence&&Number(d.version)<115||(random?animation.randomPolicy!=='grafetto-dim-stream-v1':animation.randomPolicy!==undefined))return false
      }else if(animation.dimensions!==undefined||animation.randomPolicy!==undefined)return false
      const frameIds = animation.frames
      if(d.version===234&&(animation.geometry!==undefined||d.tip.color!==undefined||d.tip.material!==undefined||d.tip.imageSampling!==undefined))return false
      const sizes = new Set(frameIds.map(id => assetSizes.get(String(id))))
      if (animation.geometry === undefined) { if (sizes.size !== 1) return false }
      else {
        // Revision86 preserves original per-frame geometry; legacy animations retain their equal-size law.
        const geometry=animation.geometry,tip=d.tip
        const incrementalFamily = incrementalAlphaGeometryFamily(d)
        if (incrementalFamily && frameIds.reduce<number>((pixels, id) => pixels + Number(assetSizes.get(String(id))) ** 2, 0) > 1024 ** 2) return false
        const hatchGeometry=record(d.hatching)&&[hasHatchingOpaqueWash263Scope,hasHatchingMaskWash265Candidate,hasHatchingTextureWash267Candidate,hasHatchingTimedWash195Scope].some(f=>f({...d,hatching:{...d.hatching as Record<string,unknown>,opaqueBackground:true}}))
        const sensorGeometry=['angular','xtilt','ytilt','dimensions'].includes(String(animation.mode))
        if(!mask190&&!hatchGeometry&&sensorGeometry&&(Number(d.version)<118||frameIds.length<2||record(d.scatter)&&Number(d.scatter.radius)>0||(tip.color!==undefined&&!originalSensorRgba119&&!unequalSensorGradient126)||['material','imageSampling','profile','autoNoise','autoShape'].some(k=>tip[k]!==undefined&&(k!=='material'||!unequalSensorLightness124))))return false
        if(Number(d.version)<86&&!incrementalFamily||!filter192&&!smudge193&&!native194&&d.model!=='stamp'||['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined&&k!==incrementalFamily&&!(filter192&&(k==='mixer'||k==='filter')||smudge193&&k==='mixer'||native194&&(k==='sketch'||k==='spray')||hatchGeometry&&k==='hatching'||k==='tangentNormal'&&(unequalSensorLightness124||hasTangentNormalWash136Scope(d))))
          ||d.tip.profile!==undefined||d.tip.imageSampling!==undefined||d.tip.material!==undefined&&!unequalSensorLightness124&&!mask190
          ||record(d.behavior)&&(d.behavior.edgeBleed!==undefined||!mask190&&d.behavior.colorAdjustment!==undefined||record(d.behavior.rendering)&&!!d.behavior.rendering.wetEdges||!mask190&&record(d.behavior.dynamics)&&d.behavior.dynamics.sharpness!==undefined||!mask190&&record(d.behavior.modulations)&&d.behavior.modulations.sharpness!==undefined)
          ||!mask190&&!hatchGeometry&&record(d.behavior)&&d.behavior.dual!==undefined||!record(geometry)
          ||Object.keys(geometry).some(k=>!['version','frames'].includes(k))||geometry.version!==1
          ||!Array.isArray(geometry.frames)||geometry.frames.length!==frameIds.length)return false
        for(let i=0;i<frameIds.length;i++){
          const row=geometry.frames[i],side=assetSizes.get(String(frameIds[i]))
          if(!side||!record(row)||Object.keys(row).some(k=>!['sourceWidth','sourceHeight','maskBounds'].includes(k))
            ||!numberIn(row.sourceWidth,1,side)||!Number.isInteger(row.sourceWidth)
            ||!numberIn(row.sourceHeight,1,side)||!Number.isInteger(row.sourceHeight)||!record(row.maskBounds))return false
          const w=Number(row.sourceWidth),h=Number(row.sourceHeight),longest=Math.max(w,h),b=row.maskBounds
          const expected={x:(Math.floor((side-w)/2)+(w-longest)/2)/side,y:(Math.floor((side-h)/2)+(h-longest)/2)/side,width:longest/side,height:longest/side}
          if(expected.x<0||expected.y<0||Object.keys(b).some(k=>!['x','y','width','height'].includes(k))
            ||(['x','y','width','height'] as const).some(k=>!Object.is(b[k],expected[k])))return false
          const referenceBounds=d.tip.maskBounds
          if(i===0&&(!record(referenceBounds)||(['x','y','width','height'] as const).some(k=>!Object.is(referenceBounds[k],expected[k]))))return false
        }
      }
    }
    const pixelGradient=d.model==='stamp'&&d.spray===undefined&&record(d.tip.color)&&record(d.tip.color.gradient)
    if(!mask190&&pixelGradient&&(Number(d.version)<97||d.tip.animation!==undefined&&!equalSensorGradient125&&!unequalSensorGradient126||d.tip.packedImage===undefined&&Number(assetSizes.get(String(d.tip.mask)))>512||!record(d.behavior)||!record(d.behavior.rendering)||(d.behavior.rendering.accumulation!=='directOver'&&!hasPixelGradientWash138Scope(d)&&!hasTangentNormalWash136Scope(d))||d.behavior.rendering.blendMode!=='normal'))return false
    if((equalSensorGradient125||unequalSensorGradient126)&&(d.tip.animation as {frames:string[]}).frames.some(id=>Number(assetSizes.get(id))>512))return false
    const pixelImage=d.model==='stamp'&&d.spray===undefined&&record(d.tip.color)&&(Array.isArray(d.tip.color.planes)||pixelGradient)
    if(hasPixelOriginalDual151Scope(d)){const b=d.behavior;if(!record(b)||!record(b.dual)||!record(b.dual.brush)||!record(b.dual.brush.tip))return false;const childTip=b.dual.brush.tip,main=assetSizes.get(String(d.tip.mask)),secondary=childTip.kind==='bitmap'?assetSizes.get(String(childTip.mask)):undefined;if(!main||main>512||childTip.kind==='bitmap'&&(!secondary||secondary>512))return false}
    if(!mask190&&pixelImage&&(Number(d.version)<84||d.mixer!==undefined||d.tip.profile!==undefined||d.tip.autoNoise!==undefined||d.tip.autoShape!==undefined||d.tip.imageSampling!==undefined||d.tip.material!==undefined||!record(d.behavior)||d.behavior.dual!==undefined&&!hasPixelOriginalDual151Scope(d)||d.behavior.colorAdjustment!==undefined&&!hasPixelOriginalHsv150Scope(d)&&!hasPixelOriginalDual151Scope(d)||d.behavior.edgeBleed!==undefined||['sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined&&!(k==='tangentNormal'&&hasTangentNormalWash136Scope(d)))||['hue','saturation','brightness'].some(k=>record(d.behavior)&&((record(d.behavior.dynamics)&&d.behavior.dynamics[k]!==undefined)||(record(d.behavior.modulations)&&d.behavior.modulations[k]!==undefined)))))return false
    if(d.tip.color !== undefined) {
      if(!mask190&&record(d.tip.color)&&'adjustmentPolicy'in d.tip.color&&!hasPixelOriginalHsv150Scope(d)&&!hasPixelOriginalDual151Scope(d))return false
      const color=d.tip.color,frames=(d.tip.animation as {frames?:unknown[]}|undefined)?.frames ?? [d.tip.mask]
      const tuple=(v:unknown):v is AssetId[]=>Array.isArray(v)&&v.length===3&&v.every(ref)
      if(!(d.model==='mixer'&&(d.mixer as {algorithm?:string}|undefined)?.algorithm==='krita-stamp'||sprayImage||pixelImage||spray194)||d.tip.kind!=='bitmap'||d.tip.material!==undefined||d.tip.imageSampling!==undefined||!record(color))return false
      let planes:unknown[]
      if('gradient' in color){
        const g=color.gradient
        if(sprayImage||pixelImage&&!pixelGradient||Object.keys(color).length!==1||!record(g)||Object.keys(g).some(k=>!['gray','grayFrames','sampling'].includes(k))||!ref(g.gray)
          ||(d.tip.animation ? !Array.isArray(g.grayFrames)||g.grayFrames.length!==frames.length||!g.grayFrames.every(ref)||g.grayFrames[0]!==g.gray : g.grayFrames!==undefined))return false
        if(g.sampling!==undefined&&(!pixelGradient&&!native194||Number(d.version)<100||g.sampling!=='filteredGray-v1'))return false
        planes=Array.isArray(g.grayFrames)?g.grayFrames:[g.gray]
      }else {
        if(Object.keys(color).some(k=>!['planes','frames','adjustmentPolicy'].includes(k))||!tuple(color.planes)
          ||(d.tip.animation ? !Array.isArray(color.frames)||color.frames.length!==frames.length||!color.frames.every(tuple)||JSON.stringify(color.frames[0])!==JSON.stringify(color.planes) : color.frames!==undefined))return false
        planes=((color.frames ?? [color.planes]) as unknown[][]).flat()
      }
      const ids=[...frames,...planes]
      const geometry=record(d.tip.animation)?d.tip.animation.geometry:undefined
      if(geometry===undefined){if(new Set(ids.map(id=>assetSizes.get(String(id)))).size!==1)return false}
      else {
        // New86 only: equal physical planes WITHIN each frame; different frames may use different sides.
        if(!pixelImage&&!smudge193&&!native194||!('planes' in color)&&!unequalSensorGradient126&&!mask190)return false
        const colorFrames=('gradient'in color?((color.gradient as {grayFrames:string[]}).grayFrames.map(id=>[id])):(color.frames??[color.planes])) as unknown[][]
        if(frames.some((id,index)=>colorFrames[index].some(plane=>assetSizes.get(String(plane))!==assetSizes.get(String(id)))))return false
      }
    }
    if (d.tip.material !== undefined) {
      const material = d.tip.material
      if ((d.model !== 'stamp' && !(d.model==='mixer' && record(d.mixer) && d.mixer.algorithm==='krita-mask' && d.mixer.paintThickness)) || d.tip.kind !== 'bitmap' || !record(material)
        || Object.keys(material).some(key => !['kind','gray','grayFrames','strength'].includes(key))
        || material.kind !== 'lightness' || !ref(material.gray) || !ref(d.tip.mask)
        || !numberIn(material.strength,0,1)) return false
      const animation = d.tip.animation as { frames: unknown[] } | undefined
      const alphaFrames = animation?.frames ?? [d.tip.mask]
      if (d.tip.animation ? !Array.isArray(material.grayFrames) || material.grayFrames.length !== alphaFrames.length
        || material.grayFrames[0] !== material.gray || !material.grayFrames.every(ref) : material.grayFrames !== undefined) return false
      const grayFrames = (material.grayFrames ?? [material.gray]) as unknown[]
      const paired = [...alphaFrames,...grayFrames]
      if(unequalSensorLightness124||mask190){if(alphaFrames.some((id,index)=>assetSizes.get(String(id))!==assetSizes.get(String(grayFrames[index]))))return false}
      else if (new Set(paired.map(id=>assetSizes.get(String(id)))).size !== 1) return false
    }
    const wideTip=d.tip as unknown as BrushTip
    if(wideTip.animation?.mode==='random'&&wideTip.animation.frames.length>256){
      const planes=new Set<string>(wideTip.animation.frames)
      const color=wideTip.color
      if(color&&'planes' in color)for(const tuple of color.frames??[color.planes])for(const id of tuple)planes.add(id)
      if(color&&'gradient' in color)for(const id of color.gradient.grayFrames??[color.gradient.gray])planes.add(id)
      if(wideTip.material)for(const id of wideTip.material.grayFrames??[wideTip.material.gray])planes.add(id)
      let pixels=0
      for(const id of planes)pixels+=(assetSizes.get(id)??Infinity)**2
      if(pixels>16*1024*1024)return false
    }
    const key = `${d.id}@${d.version}`
    if (keys.has(key)) return false
    keys.add(key)
    if (d.flowSpan !== undefined && !numberIn(d.flowSpan, 0.01, 1)) return false
    if (d.texture !== undefined) {
      const maskTexture=mask190&&maskRoot!==undefined
      const t = d.texture
      if (!record(t) || !ref(t.id) || !numberIn(t.periodPx, 1, 8192) || !numberIn(t.strength, 0, 1)
        || Object.keys(t).some(key => !['id','eraseId','periodPx','strength','application','patternSize','offset','material'].includes(key))) return false
      if(t.material!==undefined){
        const m=t.material
        if(!record(m)||(m.kind!=='lightness'&&m.kind!=='gradient')||Number(d.version)<(m.kind==='gradient'?111:108)||Object.keys(m).some(k=>!(texture191||maskTexture?['kind','alpha','eraseAlpha']:['kind','alpha']).includes(k))||!ref(m.alpha)||!String(t.id).startsWith('asset:')||assetSizes.get(String(t.id))!==assetSizes.get(String(m.alpha))||!record(t.patternSize)||t.application!==undefined||!texture191&&!maskTexture&&t.eraseId!==undefined||(!texture191&&!maskTexture&&(d.model!=='stamp'||d.tip.kind!=='bitmap'||d.tip.color!==undefined||d.tip.material!==undefined||d.tip.animation!==undefined||d.tip.imageSampling!==undefined||d.tip.profile!==undefined||d.tip.autoNoise!==undefined||d.tip.autoShape!==undefined||d.wet!==undefined||d.paperInteraction!==0||['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)||!record(d.behavior)||!mask190&&d.behavior.dual!==undefined||d.behavior.erase===true||d.behavior.edgeBleed!==undefined||d.behavior.grain!==undefined||d.behavior.wetMix!==undefined||!record(d.behavior.rendering)||d.behavior.rendering.blendMode!=='normal'||(d.behavior.rendering.accumulation!=='directOver'&&!hasTextureLightnessWash171Scope(d)&&!hasTextureGradientWash180Scope(d)&&!mask190))))return false
      }
      if(t.eraseId!==undefined&&(!ref(t.eraseId)||(!texture191&&!maskTexture&&(d.model!=='stamp'&&!hasSmudgeTextureErase131Scope(d)||Number(d.version)<77||t.application===undefined))||assetSizes.get(String(t.eraseId))!==assetSizes.get(String(t.id))))return false
      if(record(t.material)&&t.material.eraseAlpha!==undefined&&(!texture191&&!maskTexture||!ref(t.material.eraseAlpha)||t.eraseId===undefined||assetSizes.get(String(t.material.eraseAlpha))!==assetSizes.get(String(t.id))))return false
      if(!texture191&&d.model==='mixer'&&t.eraseId!==undefined&&((assetSizes.get(String(d.tip.mask))??Infinity)>512||(assetSizes.get(String(t.id))??Infinity)>512))return false
      if(record(t.application)&&['colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop'].includes(String(t.application.mode))){
        const modern=Number(d.version)>=105&&d.model==='mixer'&&record(d.mixer)&&d.mixer.algorithm==='krita-mask'&&d.mixer.source==='previousCanvas'&&d.mixer.colorRateComposite===undefined&&d.mixer.paintThickness===undefined&&d.tip.kind==='bitmap'&&d.tip.animation===undefined&&d.tip.color===undefined&&d.tip.material===undefined&&record(d.behavior)&&d.behavior.dual===undefined&&d.behavior.erase!==true&&record(d.behavior.rendering)&&d.behavior.rendering.blendMode==='normal'&&t.eraseId===undefined
        const pixel=Number(d.version)>=105&&d.model==='stamp'&&['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].every(k=>d[k]===undefined)&&record(d.behavior)&&(d.behavior.dual===undefined||mask190)
        if(!texture191&&!pixel&&!modern&&!hasCloneTexture218Scope(d)&&!hasTangentTexture295Scope(d)&&!hasHatchingTexture222Scope(d)&&!hasHatchingTextureWash267Candidate(d)&&!hatching265)return false
      }
      if(record(t.application)&&['darken','overlay','linearDodge','linearBurn'].includes(String(t.application.mode))){
        const modern=Number(d.version)>=103&&d.model==='mixer'&&record(d.mixer)&&d.mixer.algorithm==='krita-mask'&&d.mixer.source==='previousCanvas'&&d.mixer.colorRateComposite===undefined&&d.mixer.paintThickness===undefined&&d.tip.kind==='bitmap'&&d.tip.animation===undefined&&d.tip.color===undefined&&d.tip.material===undefined&&record(d.behavior)&&d.behavior.dual===undefined&&d.behavior.erase!==true&&record(d.behavior.rendering)&&d.behavior.rendering.blendMode==='normal'
        if(!texture191&&!(d.model==='stamp'&&Number(d.version)>=75)&&!modern)return false
      }
      if (t.application !== undefined && (!record(t.application) || !(texture191||mask190&&maskRoot!==undefined||hasCloneTexture218Scope(d)||hasTangentTexture295Scope(d)?['multiply','subtract','darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop','height','linearHeight','heightPhotoshop','linearHeightPhotoshop']:['multiply','subtract','darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop']).includes(String(t.application.mode))
        || typeof t.application.soft !== 'boolean' || Object.keys(t.application).some(key => !['mode','soft'].includes(key)))) return false
      if(maskTexture&&record(t.material)&&(t.eraseId===undefined)!==(t.material.eraseAlpha===undefined))return false
      if (t.patternSize !== undefined) {
        const p = t.patternSize, asset = value.assets.find(a => a.id === t.id)
        if (!record(p) || !asset || !numberIn(p.width,1,asset.size) || !numberIn(p.height,1,asset.size)
          || !Number.isInteger(p.width) || !Number.isInteger(p.height)
          || Object.keys(p).some(key => !['width','height'].includes(key))) return false
      }
      if (t.offset !== undefined && (!record(t.offset) || !numberIn(t.offset.x,-8192,8192) || !numberIn(t.offset.y,-8192,8192)
        || typeof t.offset.randomX !== 'boolean' || typeof t.offset.randomY !== 'boolean'
        || Object.keys(t.offset).some(key => !['x','y','randomX','randomY'].includes(key)))) return false
    }
    if (d.scatter !== undefined && (!record(d.scatter) || !numberIn(d.scatter.count, 1, 32) || !Number.isInteger(d.scatter.count)
      || !numberIn(d.scatter.radius, 0, 5) || !numberIn(d.scatter.scale, 0.01, 2)
      || !numberIn(d.scatter.sizeJitter, 0, 1) || !numberIn(d.scatter.angleJitter, 0, 1) || !numberIn(d.scatter.flowJitter, 0, 1))) return false
    if (d.wet !== undefined && (!record(d.wet) || !numberIn(d.wet.edge, 0, 1) || !numberIn(d.wet.mottle, 0, 1)
      || !numberIn(d.wet.granulation, 0, 1) || typeof d.wet.glaze !== 'boolean'
      || (d.wet.model !== undefined && d.wet.model !== 1 && d.wet.model !== 2)
      || (d.wet.bloom !== undefined && !numberIn(d.wet.bloom, 0, 1)) || (d.wet.feather !== undefined && !numberIn(d.wet.feather, 0, 1)))) return false
    if (d.behavior !== undefined) {
      const wideDeform = hasDeformWide214Scope(d) || d.version===270 && hasDeformTimer160Scope(d)
        || stationary195 && hasWideStationaryDeformSpacing(d)
      if (!isBrushBehavior(d.behavior,wideDeform,d.version===258||stationaryRole?.variant==='roundMarker')) return false
      const precisionChild = d.behavior.precision !== undefined && record(maskRoot) && maskRoot.model === 'stamp'
        && record(maskRoot.behavior) && record(maskRoot.behavior.dual)
        && maskRoot.behavior.dual.sampling === 'independent' && maskRoot.behavior.dual.brush === d
        && (hatching265Child || isIndependentMask190Component(maskRoot, d)
          || maskRoot.version === 191 && isTextureCombinations191Component(maskRoot, d)
          || stationaryComponent && resolveStationary195Role(maskRoot)?.family === 'pixel')
      if (d.behavior.precision !== undefined && ((maskRoot !== undefined && !precisionChild) || d.model !== (d.filter !== undefined || smudge193 ? 'mixer' : 'stamp')
        || !(d.tangentNormal !== undefined
          ? d.tip.material === undefined ? [56, 136, 148, 195, 206, 207, 209, 216, 217, 273, 295]
            : [56, 91, 92, 124, 148, 216, 273]
          : d.clone !== undefined
            ? [54, 149, 152, 195, 200, 213, 218, 219, 220, 221, 294]
            : d.filter !== undefined
              ? [52, 95, 99, 117, 147, 153, 159, 169, 179, 186, 192, 195]
              : smudge193
                ? [193, 195]
                : d.hatching !== undefined
                ? [47, 67, 94, 195, 215, 222, 223, 224, 263, 265, 267, 275]
                : [27, 28, 29, 30, 31, 32, 33, 34, 57, 59, 60, 61, 62, 63, 64, 68, 71, 74, 75, 77, 78, 79, 80, 84, 86, 90, 91, 92, 98, 100, 105, 108, 110, 111, 112, 113, 115, 118, 119, 121, 123, 124, 125, 126, 138, 148, 150, 188, 190, 191, 195, 196, 197, 198, 199, 201, 202, 211, 215, 234, 236, 237, 238, 239, 240, 241, 242, 243, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 260, 262, 268, 282, 290, 296, 297]).includes(Number(d.version))
        || d.clone !== undefined && (!record(d.cloneSourceOrigin) || record(d.tip.animation) && d.tip.animation.geometry !== undefined)
        || !(d.tip.kind === 'bitmap'
          && ((d.tip.imageSampling !== undefined || d.tip.sourceGeometry !== undefined || record(d.tip.animation) && d.tip.animation.geometry !== undefined)
            !== (d.behavior.precision.bitmapSize !== undefined))
          || d.behavior.precision.bitmapSize === undefined && d.filter !== undefined && d.tip.kind === 'round' && d.tip.profile === undefined
          || d.behavior.precision.bitmapSize === undefined && record(d.tip.profile) && (d.tip.kind === 'round' && d.tip.profile.kind === 'gaussian'
            || d.tip.kind === 'procedural' && ['standard', 'radialCurve', 'radialCurveSoftness',
              'gaussian2D', 'curveRectangle', 'curveRectangleSoftness'].includes(String(d.tip.profile.kind))))
        || ['mixer', 'spray', 'sketch', 'bristle', 'curveTrace', 'hatching', 'grid', 'particle',
          'experiment', 'dyna', 'deform', 'filter', 'mypaint', 'wet'].some(k => d[k] !== undefined
            && !(d.filter !== undefined && (k === 'filter' || k === 'mixer') || d.hatching !== undefined && k === 'hatching' || smudge193 && k === 'mixer'))
        || d.behavior.dual !== undefined
          && !(d.behavior.dual.sampling === 'independent'
            && (hatching265 || stationaryPixel || [190, 191, 260].includes(Number(d.version)) && mask190))
        || ['taper', 'wetMix', 'grain', 'edgeBleed'].some(k => record(d.behavior) && d.behavior[k] !== undefined)
        || d.behavior.mirror !== undefined
          && (d.behavior.rotation?.flipX || d.behavior.rotation?.flipY)
        || ['autoNoise', 'generatorSize'].some(k => record(d.tip) && d.tip[k] !== undefined))) return false
      if(d.behavior.clockRead!==undefined&&!mask190)return false
      if(!mask190&&d.behavior.dual&&(d.behavior.dual.brush.behavior?.clockRead!==undefined||d.behavior.dual.brush.version>=132&&hasTimeControl132(d.behavior.dual.brush.behavior))&&!isIndependentChildClock132Pair(d))return false
      if(!mask190&&d.behavior.rendering?.blendMode==='hardMixPhotoshop'&&(Number(d.version)<102||d.model!=='stamp'||d.behavior.dual!==undefined||d.behavior.wetMix!==undefined||d.behavior.erase===true||['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)))return false
      if(!mask190&&d.behavior.rendering?.blendMode==='kritaHardMix'&&(Number(d.version)<104||d.model!=='stamp'||d.behavior.dual!==undefined||d.behavior.wetMix!==undefined||d.behavior.erase===true||['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)))return false
      if (!mask190&&d.behavior.sequentialRandom?.policy==='scatterAxes') return false
      if (d.behavior.sequentialRandom?.policy === 'opacityFlow') {
        if (mask190 || !isBrushSequentialOpacityFlowCompatible(d as unknown as BrushDescriptor)) return false
      } else if (!mask190 && d.behavior.sequentialRandom && !isBrushSequentialXYCompatible(d as unknown as BrushDescriptor)) return false
      const secondary = d.behavior.dual?.brush
      if(secondary?.version===194)return false
      if(secondary?.behavior?.precision!==undefined)return false
      if(secondary&&mask190){
        const probe={schemaVersion:1,assets:value.assets,brushes:[{name:'secondary',source:b.source,warnings:[],descriptor:secondary}],skipped:[]}
        if(!isBrushLibraryWithMaskContext(probe,limits,maskRoot??d))return false
      }
      if (secondary?.behavior?.sequentialRandom?.policy === 'opacityFlow') return false
      if (secondary&&!mask190) {
        if(secondary.behavior?.dual?.blendMode==='hardMixSofterPhotoshop'||secondary.behavior?.dual?.blendMode==='hardMixPhotoshopAlpha')return false
        if(secondary.curveTrace&&secondary.behavior?.timing)return false
        if(secondary.mixer?.colorRateComposite==='dodge'||secondary.mixer?.colorRateComposite==='burn'||secondary.mixer?.colorRateComposite==='add'||secondary.mixer?.colorRateComposite==='subtract'||secondary.mixer?.colorRateComposite==='overlay'||secondary.mixer?.colorRateComposite==='darken'||secondary.mixer?.colorRateComposite==='lighten')return false
        if(secondary.tip.color&&'adjustmentPolicy'in secondary.tip.color)return false
        if(secondary.clone&&(secondary.clone.source!==undefined||secondary.clone.sourcePolicy!==undefined||secondary.clone.healing!==undefined))return false
        if(secondary.spray?.color.sourcePolicy!==undefined||secondary.deform?.sourcePolicy!==undefined||secondary.filter&&('smudgeMode'in secondary.filter||'sourcePolicy'in secondary.filter))return false
        if(secondary.spray&&secondary.behavior?.rendering?.accumulation==='alphaDarken')return false
        if(secondary.particle&&secondary.behavior?.rendering?.accumulation==='alphaDarken')return false
        if(secondary.bristle?.version===1&&secondary.bristle.initialization!==undefined)return false
        if(secondary.bristle?.version===2&&secondary.bristle.soak!==undefined)return false
        if(secondary.bristle&&secondary.behavior?.rendering?.accumulation==='alphaDarken')return false
        if(brushDynamicInputs(secondary).some(c=>c.combine?.policy==='native-scatter-v1'))return false
        if(secondary.tangentNormal&&secondary.behavior?.rendering?.accumulation==='alphaDarken')return false
        if(secondary.grid&&(secondary.grid.sourcePolicy!==undefined||secondary.version>=137&&secondary.behavior?.rendering?.accumulation==='alphaDarken'))return false
        if(secondary.texture?.material!==undefined)return false
        if(secondary.texture?.application&&['colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop'].includes(String(secondary.texture.application.mode)))return false
        if(secondary.model==='mixer'&&secondary.texture?.application&&['darken','overlay','linearDodge','linearBurn'].includes(secondary.texture.application.mode))return false
        if(secondary.behavior?.rendering?.blendMode==='hardMixPhotoshop'||secondary.behavior?.rendering?.blendMode==='kritaHardMix')return false
        if(secondary.bristle?.version===2&&secondary.bristle.ink.useSaturation)return false
        if(secondary.hatching&&secondary.behavior?.mirror)return false
        if(secondary.sketch?.mode==='mask')return false
        if(secondary.filter?.kind==='invert'||secondary.filter?.kind==='desaturate'||secondary.filter?.kind==='posterize')return false
        if(secondary.experiment?.fill!==undefined||secondary.experiment?.composite!==undefined||secondary.experiment&&secondary.behavior?.rendering?.blendMode!=='normal')return false
        if(secondary.model==='stamp'&&secondary.tip?.color&&'gradient'in secondary.tip.color)return false
        if (d.model !== 'stamp' && (secondary.tip?.profile?.kind === 'gaussian'||secondary.tip?.profile?.kind === 'radialCurveSoftness'||secondary.tip?.autoShape!==undefined)) return false
        if (['gaussian2D','curveRectangle','curveRectangleSoftness'].includes(secondary.tip?.profile?.kind??'')||secondary.tip?.autoNoise!==undefined||(d.model!=='stamp'&&secondary.texture?.eraseId!==undefined))return false
        if(secondary.version===187&&!hasIndependentChildAbsoluteSize187Scope(d))return false
        if(secondary.version===189&&!hasLockedChildAbsoluteSize189Scope(d))return false
        if (secondary.behavior?.dual || secondary.behavior?.sequentialRandom || secondary.behavior?.strokeInput&&!isIndependentDrawingAnglePair(d)&&!hasPixelOriginalDual151Scope(d) || secondary.behavior?.timing || secondary.tip?.profile?.kind === 'circleBand') return false
        if(record(d.tip.material)&&secondary.behavior?.strokeInput){
          const alpha=assetSizes.get(String(d.tip.mask)),gray=assetSizes.get(String(d.tip.material.gray)),mask=assetSizes.get(String(secondary.tip.mask)),rect=secondary.tip.imageSampling?.sourceRect
          if(!isIndependentDrawingAnglePair(d)||!alpha||alpha>512||gray!==alpha||!mask||mask>512||!rect||rect.x+rect.width>mask||rect.y+rect.height>mask)return false
          if(record(d.tip.animation)){const frames=d.tip.animation.frames,grays=d.tip.material.grayFrames,children=secondary.tip.animation?.frames;if(!Array.isArray(frames)||!Array.isArray(grays)||!Array.isArray(children)||frames.some((id,i)=>assetSizes.get(String(id))!==alpha||assetSizes.get(String(grays[i]))!==alpha)||children.some(id=>assetSizes.get(String(id))!==mask))return false}
        }
        const probe = { schemaVersion: 1, assets: value.assets, brushes: [{ name: 'secondary', source: b.source, warnings: [], descriptor: (secondary.version===187&&hasIndependentChildAbsoluteSize187Scope(d)||secondary.version===189&&hasLockedChildAbsoluteSize189Scope(d))?{...secondary,version:120}:secondary.behavior?.clockRead===undefined?secondary:{...secondary,behavior:{...secondary.behavior,clockRead:undefined}} }], skipped: [] }
        if (!isBrushLibrary(probe)) return false
      }
    }
    const pixelFrameWash=Number(d.version)>=138&&(equalSensorLightness123||unequalSensorLightness124||originalSensorRgba119)&&d.tangentNormal===undefined
    const tangentColorWash=d.tangentNormal!==undefined&&hasTangentNormalWash136Scope(d)
    const tangentLightnessGih=d.tangentNormal!==undefined&&(equalSensorLightness123||unequalSensorLightness124)
    const tiltChild=record(d.behavior)&&record(d.behavior.dual)&&record(d.behavior.dual.brush)&&record(d.behavior.dual.brush.tip)?d.behavior.dual.brush.tip.animation:undefined
    if(!mask190&&record(tiltChild)&&(tiltChild.mode==='xtilt'||tiltChild.mode==='ytilt'))return false
    if(!mask190&&!hasHatchingWashGihScope(d)&&record(d.tip.animation)&&(d.tip.animation.mode==='xtilt'||d.tip.animation.mode==='ytilt')){
      const tip=d.tip,b=record(d.behavior)?d.behavior:undefined
      if(d.model!=='stamp'||tip.kind!=='bitmap'||d.tip.animation.geometry!==undefined&&Number(d.version)<118||(tip.color!==undefined&&!originalSensorRgba119&&!equalSensorGradient125&&!unequalSensorGradient126)||['material','imageSampling','profile','autoNoise','autoShape'].some(k=>tip[k]!==undefined&&(k!=='material'||!(equalSensorLightness123||unequalSensorLightness124)))||['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','wet','texture'].some(k=>d[k]!==undefined&&(k!=='tangentNormal'||!(tangentColorWash||tangentLightnessGih)))||!b||b.dual!==undefined||b.erase===true||b.timing!==undefined||b.sequentialRandom!==undefined||record(b.strokeInput)&&b.strokeInput.fanCorners!==undefined||!record(b.rendering)||b.rendering.blendMode!=='normal'||b.rendering.accumulation!=='directOver'&&!tangentColorWash&&!hasPixelGradientWash138Scope(d)&&!(pixelFrameWash&&rendering.accumulation==='alphaDarken')||Number(b.rendering.wetEdges??0)!==0||Number(b.rendering.burntEdges??0)!==0)return false
    }
    const angularChild=record(d.behavior)&&record(d.behavior.dual)&&record(d.behavior.dual.brush)&&record(d.behavior.dual.brush.tip)?d.behavior.dual.brush.tip.animation:undefined
    if(!mask190&&record(angularChild)&&angularChild.mode==='angular')return false
    if(!mask190&&!hasHatchingWashGihScope(d)&&record(d.tip.animation)&&d.tip.animation.mode==='angular'&&!hasSketchAngularGih182Scope(d)){
      const tip=d.tip
      const b=record(d.behavior)?d.behavior:undefined, input=b&&record(b.strokeInput)?b.strokeInput:undefined
      if(d.model!=='stamp'||d.tip.kind!=='bitmap'||d.tip.animation.geometry!==undefined&&Number(d.version)<118||(tip.color!==undefined&&!originalSensorRgba119&&!equalSensorGradient125&&!unequalSensorGradient126)||['material','imageSampling','profile','autoNoise','autoShape'].some(k=>tip[k]!==undefined&&(k!=='material'||!(equalSensorLightness123||unequalSensorLightness124)))||['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','wet','texture'].some(k=>d[k]!==undefined&&(k!=='tangentNormal'||!(tangentColorWash||tangentLightnessGih)))||!b||b.dual!==undefined||b.erase===true||b.timing!==undefined||b.sequentialRandom!==undefined||!record(b.rendering)||b.rendering.blendMode!=='normal'||b.rendering.accumulation!=='directOver'&&!tangentColorWash&&!hasPixelGradientWash138Scope(d)&&!(pixelFrameWash&&rendering.accumulation==='alphaDarken')||Number(b.rendering.wetEdges??0)!==0||Number(b.rendering.burntEdges??0)!==0||!input||input.version!==1||input.initialDirection!=='cursorHistory'||input.fanCorners!==undefined)return false
    }
    const dimensionsChild=record(d.behavior)&&record(d.behavior.dual)&&record(d.behavior.dual.brush)&&record(d.behavior.dual.brush.tip)?d.behavior.dual.brush.tip.animation:undefined
    if(!mask190&&record(dimensionsChild)&&dimensionsChild.mode==='dimensions')return false
    if(!mask190&&!hasHatchingWashGihScope(d)&&record(d.tip.animation)&&d.tip.animation.mode==='dimensions'){
      const tip=d.tip,b=record(d.behavior)?d.behavior:undefined,input=b&&record(b.strokeInput)?b.strokeInput:undefined,angular=brushAnimationUsesMode(tip.animation,'angular')
      if(d.model!=='stamp'||tip.kind!=='bitmap'||(tip.color!==undefined&&!originalSensorRgba119&&!equalSensorGradient125&&!unequalSensorGradient126)||['material','imageSampling','profile','autoNoise','autoShape'].some(k=>tip[k]!==undefined&&(k!=='material'||!(equalSensorLightness123||unequalSensorLightness124)))||['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','wet','texture'].some(k=>d[k]!==undefined&&(k!=='tangentNormal'||!(tangentColorWash||tangentLightnessGih)))||!b||b.dual!==undefined||b.erase===true||b.timing!==undefined||b.sequentialRandom!==undefined||!record(b.rendering)||b.rendering.blendMode!=='normal'||b.rendering.accumulation!=='directOver'&&!tangentColorWash&&!hasPixelGradientWash138Scope(d)&&!(pixelFrameWash&&rendering.accumulation==='alphaDarken')||Number(b.rendering.wetEdges??0)!==0||Number(b.rendering.burntEdges??0)!==0||input?.fanCorners!==undefined||angular&&(!input||input.version!==1||input.initialDirection!=='cursorHistory'))return false
    }
    // The engine captures speed from the ROOT preset, including for independent masks.
    // Child-only speedInput would not capture a channel on the author pipeline.
    const velocityChild=record(d.behavior)&&record(d.behavior.dual)&&record(d.behavior.dual.brush)&&record(d.behavior.dual.brush.tip)?d.behavior.dual.brush.tip.animation:undefined
    if(brushAnimationUsesMode(d.tip.animation,'velocity')||brushAnimationUsesMode(velocityChild,'velocity')){
      const speed=record(maskRoot)&&record(maskRoot.behavior)?maskRoot.behavior.speedInput:record(d.behavior)?d.behavior.speedInput:undefined
      if(Number(d.version)<92||!record(speed)||speed.version!==1||speed.space!=='view'||speed.maximum!==30||speed.estimator!=='grafettoEMA30ms')return false
    }
    if (d.mixer !== undefined && (!record(d.mixer) || !numberIn(d.mixer.load,0,1) || !numberIn(d.mixer.pickup,0,1) || !numberIn(d.mixer.strength,0,1)
      || (d.mixer.initialLoad !== undefined && !numberIn(d.mixer.initialLoad,0,1))
      || (d.mixer.smearAlpha !== undefined && typeof d.mixer.smearAlpha !== 'boolean')
      || (d.mixer.source !== undefined && !isBrushCanvasSource(d.mixer.source))
      || (d.mixer.algorithm !== undefined && (!['krita-mask','krita-stamp'].includes(String(d.mixer.algorithm)) || !isBrushCanvasSource(d.mixer.source)))
      || (d.mixer.colorRateComposite !== undefined && !texture191 && !(d.mixer.colorRateComposite==='alphaDarken'&&isColorSmudge193Wash(d)) && (d.model!=='mixer'||d.behavior?.rendering?.blendMode!=='normal'||(d.mixer.colorRateComposite==='dodge'||d.mixer.colorRateComposite==='burn' ? !hasLegacyColorSmudgeDodgeBurn176Scope(d) : d.mixer.colorRateComposite==='add'||d.mixer.colorRateComposite==='subtract' ? !hasLegacyColorSmudgeArithmetic175Scope(d) : d.mixer.colorRateComposite==='darken'||d.mixer.colorRateComposite==='lighten' ? !hasLegacyColorSmudgeMinMax172Scope(d) : d.mixer.colorRateComposite==='overlay' ? !hasLegacyColorSmudgeOverlay154Scope(d) : d.mixer.colorRateComposite==='erase' ? Number(d.version)<88||d.behavior?.erase!==true||!isBrushCanvasSource(d.mixer.source) : d.mixer.colorRateComposite==='hardMixPhotoshop' ? !['krita-mask','krita-stamp'].includes(String(d.mixer.algorithm)) : ['grainMerge','grainExtract','negation'].includes(String(d.mixer.colorRateComposite)) ? Number(d.version)<82||!['krita-mask','krita-stamp'].includes(String(d.mixer.algorithm)) : ['multiply','screen'].includes(String(d.mixer.colorRateComposite)) ? Number(d.version)<83||d.mixer.algorithm!==undefined||(d.mixer.source!=='previousCanvas'&&!(Number(d.version)>=85&&d.mixer.source==='projectionCanvas')) : true)))
      || (d.mixer.sampling !== undefined && (!record(d.mixer.sampling) || !isBrushCanvasSource(d.mixer.source) || !['uniformMean','adaptiveMean','maskMean'].includes(String(d.mixer.sampling.mode)) || !numberIn(d.mixer.sampling.radius,0,3)))
      || (d.mixer.sampling?.mode === 'maskMean' && !['krita-mask','krita-stamp'].includes(String(d.mixer.algorithm)))
      || (d.mixer.sampling?.radiusDynamics !== undefined && !isBrushBehavior({ version: 2, modulations: { flow: d.mixer.sampling.radiusDynamics } }))
      || (d.mixer.foreground !== undefined && (!isBrushCanvasSource(d.mixer.source) || !isBrushForeground(d.mixer.foreground)))
      || (d.mixer.pickupDynamics !== undefined && !isBrushBehavior({ version: 2, modulations: { flow: d.mixer.pickupDynamics } })))) return false
    // Canvas feedback has no carried reservoir or wet charge. Foreground is
    // opt-in only through its independent pre-transfer composition contract.
    if (isBrushCanvasSource(d.mixer?.source) && (d.mixer.load !== 0 || d.mixer.initialLoad !== 0 || d.behavior?.wetMix !== undefined)) return false
    if(d.tip.color!==undefined&&record(d.mixer?.foreground)&&'gradient' in d.mixer.foreground)return false
    if (d.model === 'mixer' && d.mixer === undefined) return false
    if(d.mixer?.paintThickness!==undefined) {
      const t=d.mixer.paintThickness
      if(d.mixer.algorithm!=='krita-mask'||d.mixer.source!=='previousCanvas'||!d.tip.material||!record(t)||Object.keys(t).some(k=>!['value','mode','dynamics'].includes(k))
        ||!numberIn(t.value,0,1)||!['overlay','overwrite'].includes(String(t.mode))
        ||t.dynamics!==undefined&&!isBrushBehavior({version:2,modulations:{flow:t.dynamics}}))return false
    }
    if (d.model !== 'mixer' && d.mixer !== undefined) return false
    const nativeScatterControls=brushDynamicInputs(d as unknown as BrushDescriptor).filter(c=>c.combine?.policy==='native-scatter-v1')
    if(nativeScatterControls.length){
      const scatter=d.scatter,allowed=record(d.behavior)&&record(d.behavior.modulations)&&Array.isArray(d.behavior.modulations.scatter)?d.behavior.modulations.scatter:[]
      if(nativeScatterControls.length!==1||allowed.length!==1||Number(d.version)<148||!smudge193&&d.model!=='stamp'||!record(scatter)||!numberIn(scatter.radius,0,5)||nativeScatterControls.some(c=>!allowed.includes(c)||c.combine?.constant!==scatter.radius)||['mixer','spray','bristle','sketch','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined&&!(smudge193&&k==='mixer'||k==='tangentNormal'&&record(d.behavior)&&record(d.behavior.rendering)&&d.behavior.rendering.accumulation==='directOver'))||!mask190&&record(d.behavior)&&d.behavior.dual!==undefined)return false
    }
    if(brushDynamicInputs(d as unknown as BrushDescriptor).some(c=>c.combine?.absolute)&&(!record(d.behavior)||!d.behavior.strokeInput))return false
    if (b.compatibility !== undefined && (!Array.isArray(b.compatibility) || b.compatibility.length > 128 || !b.compatibility.every(c => record(c) && typeof c.feature === 'string' && c.feature.length <= 128 && ['supported','approximate','unsupported'].includes(String(c.status)) && typeof c.detail === 'string' && c.detail.length <= 2000))) return false
    if (d.screentonePx !== undefined) return false
  }
  return value.skipped.length <= 1024 && value.skipped.every(s => record(s) && typeof s.name === 'string' && s.name.length <= 256
    && Array.isArray(s.reasons) && s.reasons.length <= 100 && s.reasons.every(r => typeof r === 'string' && r.length <= 2000))
}

/** Rendering resources referenced by an immutable descriptor, including children.
 * Keep transport/preparation retention independent of each renderer's bindings. */
export function brushAssetIds(brush: BrushDescriptor): AssetId[] {
  const ids=new Set<AssetId>(),visited=new Set<BrushDescriptor>()
  const add=(id: string | undefined): void => { if(id?.startsWith('asset:')) ids.add(id as AssetId) }
  const visit=(value: BrushDescriptor): void => {
    if(visited.has(value)) return
    visited.add(value)
    add(value.tip.mask)
    for(const id of value.tip.animation?.frames ?? [])add(id)
    if(value.tip.color&&'gradient' in value.tip.color){add(value.tip.color.gradient.gray);for(const id of value.tip.color.gradient.grayFrames??[])add(id)}
    else {for(const id of value.tip.color?.planes??[])add(id);for(const frame of value.tip.color?.frames??[])for(const id of frame)add(id)}
    add(value.tip.material?.gray)
    add(value.bristle?.saturationLookup?.asset)
    if(value.bristle?.initialization?.resizePolicy==='source-area143-v1')add(value.bristle.initialization.sourceMask)
    for(const id of value.tip.material?.grayFrames ?? [])add(id)
    add(value.texture?.id);add(value.texture?.eraseId);add(value.texture?.material?.alpha);add(value.texture?.material?.eraseAlpha)
    if(value.tip.profile?.kind==='radialCurve'||value.tip.profile?.kind==='radialCurveSoftness'||value.tip.profile?.kind==='curveRectangle'||value.tip.profile?.kind==='curveRectangleSoftness')add(value.tip.profile.lookup)
    if(value.behavior?.dual)visit(value.behavior.dual.brush)
  }
  visit(brush)
  return [...ids]
}

/** Enumerate semantic sensor slots only; labels/compatibility notes are not input. */
function brushDynamicInputs(b: BrushDescriptor): BrushDynamic[] {
  const v=b.behavior, groups=[v?.modulations,v?.wetMix?.dynamics]
  const controls:BrushDynamic[] = [
    ...(b.tip.profile?.kind==='circleBand'?b.tip.profile.sizeDynamics??[]:[]),
    ...Object.values(b.sketch?.dynamics??{}).flat(),
    ...Object.values(b.curveTrace?.dynamics??{}).flat(),
    ...Object.values(b.hatching?.dynamics??{}).flat(),
    ...Object.values(v?.dynamics??{}),...Object.values(v?.colorAdjustment??{}),...(v?.colorMix?.version===2?[v.colorMix.dynamic]:[]),
    ...(v?.mirror?.dynamics??[]),...(v?.spacing?.dynamics??[]),...(v?.timing?.rateDynamics??[]),
    ...(v?.rotation?.composition?.additive??[]),...(v?.rotation?.composition?.scaling??[]),
    ...groups.flatMap(g=>Object.values(g??{}).flat()),
    ...(b.mixer?.sampling?.radiusDynamics??[]),...(brushForegroundRate(b.mixer?.foreground)?.dynamics??[]),...(b.mixer?.foreground && 'gradient' in b.mixer.foreground ? b.mixer.foreground.gradient.positionDynamics??[] : []),...(b.mixer?.pickupDynamics??[]),...(b.mixer?.paintThickness?.dynamics??[]),
  ]
  return controls.flatMap(d=>[d,...(d.combine?[...d.combine.scaling,...d.combine.additive]:[])])
}

const distanceTraits=new WeakMap<BrushDescriptor,boolean>()
/** Geometry-only sensor; does not request a timer or additional wire channels. */
export function brushUsesDistanceControl(brush:BrushDescriptor):boolean {
  const known=distanceTraits.get(brush);if(known!==undefined)return known
  const value=brushDynamicInputs(brush).some(d=>d.control==='distance')
  distanceTraits.set(brush,value);return value
}

/** Time is resolved by the author once, including the clock inherited by a child. */
export function brushRequiresSourceTime(brush: BrushDescriptor): boolean {
  const seen=new Set<BrushDescriptor>()
  const visit=(b: BrushDescriptor):boolean=>{
    if(seen.has(b))return false
    seen.add(b)
    return !!b.mypaint||(b.curveTrace!==undefined&&b.curveTrace.version>=2)||!!b.behavior?.timing||brushDynamicInputs(b).some(d=>d.control==='time'||d.control==='random'&&d.randomSource?.kind==='grafettoSourceTime-v1')||!!(b.behavior?.dual&&visit(b.behavior.dual.brush))
  }
  return visit(brush)
}

/** Whether execution requires an explicit recorded gesture random context.
 * Inspect only sensor-bearing fields; ordinary metadata must not opt in. */
/**120: both native Pixel components have identity/no-fan DrawingAngle.
 * The root captures the existing wire channel; the child owns its resampled cursor.
 */
export function isIndependentDrawingAnglePair(value:unknown):boolean {
  if(hasIndependentMask190Scope(value)||resolveStationary195Role(value)?.family==='pixel')return true
  if(!record(value)||!record(value.behavior)||!record(value.behavior.dual))return false
  const dual=value.behavior.dual
  const child=record(dual.brush)?dual.brush:undefined
  const absolute187=hasIndependentChildAbsoluteSize187Scope(value)
  const absolute189=hasLockedChildAbsoluteSize189Scope(value)
  if((value.version===187||child?.version===187)&&!absolute187)return false
  if((value.version===189||child?.version===189)&&!absolute189)return false
  const images=record(value.tip)&&value.tip.imageSampling!==undefined||child&&record(child.tip)&&child.tip.imageSampling!==undefined
  if(images&&(typeof value.version!=='number'||value.version<122||!child||typeof child.version!=='number'||child.version<122))return false
  //130 is a closed animated sibling: 2..1024 equal Lightness frames and
  // 2..1024 equal native grayscale masks. Full loaded metadata is checked before planning.
  const animated130=!!child&&Number(value.version)>=130&&Number(child.version)>=130&&record(value.tip)&&record(child.tip)&&record(value.tip.animation)&&record(child.tip.animation)
    &&value.tip.animation.mode==='random'&&child.tip.animation.mode==='random'
    &&Object.keys(value.tip.animation).every(k=>['mode','frames'].includes(k))&&Object.keys(child.tip.animation).every(k=>['mode','frames'].includes(k))
    &&Array.isArray(value.tip.animation.frames)&&value.tip.animation.frames.length>=2&&value.tip.animation.frames.length<=1024&&Array.isArray(child.tip.animation.frames)&&child.tip.animation.frames.length>=2&&child.tip.animation.frames.length<=1024
    &&value.tip.mask===value.tip.animation.frames[0]&&child.tip.mask===child.tip.animation.frames[0]
    &&record(value.tip.material)&&Array.isArray(value.tip.material.grayFrames)&&value.tip.material.grayFrames.length===value.tip.animation.frames.length&&value.tip.material.gray===value.tip.material.grayFrames[0]
  //128 only: existing static Lightness/Wash root with independently sampled
  // native inverse-gray image mask. Old120/122 components keep their old law.
  const material=record(value.tip)&&value.tip.material!==undefined
  if(material&&(!child||Number(value.version)<128||Number(child.version)<128||value.paperInteraction!==0||child.paperInteraction!==0||!record(value.tip)||value.tip.kind!=='bitmap'||value.tip.imageSampling!==undefined||value.tip.profile!==undefined||!record(value.tip.material)||Object.keys(value.tip.material).some(k=>!['kind','gray','strength',...(animated130?['grayFrames']:[])].includes(k))||value.tip.material.kind!=='lightness'||typeof value.tip.material.gray!=='string'||!/^asset:[a-f0-9]{64}$/.test(value.tip.material.gray)||!numberIn(value.tip.material.strength,0,1)||!record(child.tip)||!record(child.tip.imageSampling)||!record(child.tip.imageSampling.sourceRect)||child.tip.imageSampling.sourceRect.width!==child.tip.imageSampling.sourceRect.height||!numberIn(child.tip.imageSampling.sourceRect.width,1,512)))return false
  if(material){
    const bounds=record(value.tip)?value.tip.maskBounds:undefined
    if(!record(bounds)||['x','y','width','height'].some(k=>typeof bounds[k]!=='number'||!Number.isFinite(bounds[k]))||Number(bounds.x)<0||Number(bounds.y)<0||Number(bounds.width)<=0||Number(bounds.height)<=0||Number(bounds.x)+Number(bounds.width)>1||Number(bounds.y)+Number(bounds.height)>1)return false
  }
  const component=(d:unknown,root:boolean):boolean=>{
    if(!record(d)||typeof d.version!=='number'||!Number.isInteger(d.version)||d.version<120||d.model!=='stamp'||!record(d.tip)||!record(d.behavior))return false
    const tip=d.tip,b=d.behavior,rotation=b.rotation,input=b.strokeInput,render=b.rendering
    if(b.version!==2||b.spacing!==undefined&&!record(b.spacing))return false
    if(tip.imageSampling!==undefined){
      const sampling=tip.imageSampling
      if(d.version<122||tip.kind!=='bitmap'||tip.profile!==undefined||!record(sampling)||Object.keys(sampling).length!==3||sampling.kind!=='integer-pyramid'||(sampling.signal!=='inverse-gray' && sampling.signal!=='inverse-gray-qt')||!record(sampling.sourceRect))return false
      const rect=sampling.sourceRect
      if(Object.keys(rect).length!==4||!['x','y','width','height'].every(k=>typeof rect[k]==='number'&&Number.isInteger(rect[k]))||Number(rect.x)<0||Number(rect.y)<0||Number(rect.width)<1||Number(rect.height)<1||Number(rect.x)+Number(rect.width)>2048||Number(rect.y)+Number(rect.height)>2048)return false
    }
    if(!['round','bitmap','procedural'].includes(String(tip.kind))||['animation','color','material','autoNoise','autoShape'].some(k=>tip[k]!==undefined&&(k!=='material'||!material||!root)&&(k!=='animation'||!animated130))||tip.profile!==undefined&&(!record(tip.profile)||tip.profile.kind!=='standard'))return false
    if(material&&(tip.kind!=='bitmap'||tip.profile!==undefined||tip.alphaThreshold!==undefined))return false
    if(['mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined&&!(animated130&&root&&['texture','scatter'].includes(k))))return false
    if(animated130&&root&&((d.scatter!==undefined&&(!record(d.scatter)||d.scatter.count!==1))||(d.texture!==undefined&&(!record(d.texture)||!record(d.texture.application)||d.texture.application.mode!=='subtract'||d.texture.material!==undefined||d.texture.eraseId!==undefined))))return false
    if(Object.keys(b).some(k=>!['version','rendering','rotation','strokeInput','speedInput','spacing',...(!root&&(absolute187||absolute189)?['modulations']:[]),...(root?['dual',...(animated130?['modulations','colorAdjustment','scatter']:[])]:[])].includes(k)))return false
    if(!record(rotation)||Object.keys(rotation).length!==2||rotation.follow!==1||rotation.random!=='none'||!record(input)||Object.keys(input).length!==2||input.version!==1||input.initialDirection!=='cursorHistory')return false
    if(record(b.spacing)&&Array.isArray(b.spacing.dynamics)&&b.spacing.dynamics.length)return false
    return record(render)&&render.blendMode==='normal'&&(material?render.accumulation==='alphaDarken':root?render.accumulation==='directOver':['directOver','alphaDarken'].includes(String(render.accumulation)))&&Number(render.wetEdges??0)===0&&Number(render.burntEdges??0)===0
  }
  return dual.sampling==='independent'&&component(value,true)&&component(dual.brush,false)
}

export function brushRequiresRandomContext(brush: BrushDescriptor): boolean {
  const seen = new Set<BrushDescriptor>()
  const native = (d: BrushDynamic | undefined): boolean => d?.control === 'strokeRandom' && (d.randomSource?.kind === 'qt5Taus88' || d.randomSource?.kind === 'qt6Taus88')||d?.control==='random'&&d.randomSource?.kind==='grafettoSourceTime-v1'
  const visit = (b: BrushDescriptor): boolean => {
    if (seen.has(b)) return false
    seen.add(b)
    const v = b.behavior
    if(b.filter?.kind==='fastColorOverlay'&&b.filter.blend==='dissolve')return true
    if(b.filter&&'composite' in b.filter&&b.filter.composite==='dissolve')return true
    if((b.filter?.kind==='randomPick'||b.filter?.kind==='noise'&&b.filter.version===280)&&b.filter.seeds.some(seed=>seed===null))return true
    if(b.mypaint||v?.sequentialRandom||b.tip?.autoNoise||b.tip?.animation?.mode==='dimensions'&&brushAnimationUsesMode(b.tip.animation,'random'))return true
    const controls = brushDynamicInputs(b)
    return (b.tip.profile?.kind==='circleBand'&&controls.some(c=>c.control==='random')) || controls.some(native) || !!(v?.dual && visit(v.dual.brush))
  }
  return visit(brush)
}


/** Static round Pixel requests share a stream across geometry and deposition controls. */
function isBrushSequentialOpacityFlowCompatible(brush: BrushDescriptor): boolean {
  const {tip, behavior} = brush
  const procedural = tip.kind === 'procedural' &&
    (tip.profile?.kind === 'standard' || tip.profile?.kind === 'radialCurveSoftness' || tip.profile?.kind === 'curveRectangleSoftness' ||
      tip.profile?.kind === 'radialCurve' || tip.profile?.kind === 'curveRectangle')
  const gaussian = tip.kind === 'round' && tip.profile?.kind === 'gaussian' ||
    tip.kind === 'procedural' && tip.profile?.kind === 'gaussian2D'
  if (!behavior || brush.version < 33 || brush.model !== 'stamp' || brush.paperInteraction !== 0 ||
      (!procedural && !gaussian) || tip.aspect !== 1 || tip.rotation !== 'fixed') return false
  if (['mixer','wet','texture','spray','sketch','bristle','curveTrace','hatching','grid',
    'particle','experiment','dyna','deform','filter','clone','mypaint','tangentNormal','markerComposite']
    .some(key => brush[key as keyof BrushDescriptor] !== undefined)) return false
  if (['mask','animation','color','material','alphaThreshold','autoNoise','autoShape','generatorSize','imageSampling','sourceGeometry']
    .some(key => tip[key as keyof typeof tip] !== undefined)) return false
  if (Object.keys(behavior).some(key => !['version','rendering','spacing','modulations','precision','sequentialRandom','speedInput','scatter','strokeInput','rotation'].includes(key) && !(procedural && key === 'softness'))) return false
  if (behavior.rendering?.blendMode !== 'normal') return false
  const input = behavior.strokeInput
  if (input && (brush.version < 34 || input.version !== 1 || input.initialDirection !== 'cursorHistory' ||
      input.fanCorners !== undefined)) return false
  const scatter = brush.scatter
  if (scatter || behavior.scatter) {
    const placement = behavior.scatter
    if (!scatter || !placement || scatter.count !== 1 || scatter.scale !== 1 ||
        scatter.sizeJitter !== 0 || scatter.angleJitter !== 0 || scatter.flowJitter !== 0 ||
        !['xyUniform','pathUniform','normalUniform'].includes(placement.placement ?? '') ||
        placement.bothAxes !== (placement.placement === 'xyUniform') ||
        placement.placement !== 'xyUniform' && !input ||
        placement.countJitter !== 0 || (placement.roundnessJitter ?? 0) !== 0) return false
  }
  let draws = 0
  const rotation = behavior.rotation
  if (rotation) {
    const composition = rotation.composition
    if (!composition || rotation.follow !== 0 || rotation.random !== 'none' ||
        rotation.azimuth || rotation.projection || rotation.flipX || rotation.flipY ||
        composition.absolute && !input) return false
    const leaves = [...composition.additive, ...(composition.scaling ?? [])]
    if (leaves.some(leaf => leaf.combine || leaf.jitter !== 0 || leaf.control === 'random' && leaf.randomSource)) return false
    draws = leaves.filter(leaf => leaf.control === 'random').length
    if (draws > 1) return false
  }
  const options = Object.entries(behavior.modulations ?? {})
  if (options.some(([target]) => target === 'spacing')) return false
  if (behavior.spacing?.dynamics?.length) options.push(['spacing', behavior.spacing.dynamics])
  for (const [target, controls] of options) {
    if ((target !== 'spacing' && target !== 'size' && target !== 'roundness' && target !== 'opacity' && target !== 'flow' && target !== 'softness' && !(target === 'scatter' && scatter)) || !controls.length) return false
    const combine = controls[0].combine
    const trailing = controls.slice(1)
    if (combine && (controls[0].jitter !== 0 ||
        trailing.length > 0 && (target !== 'roundness' || trailing.length !== 1 || trailing[0].control !== 'off') ||
        combine.policy && !(target === 'scatter' && combine.policy === 'native-scatter-v1'))) return false
    const leaves = combine ? [...combine.scaling, ...combine.additive, ...trailing] : controls
    if (leaves.some(leaf => leaf.combine || leaf.jitter !== 0 || leaf.control === 'random' && leaf.randomSource)) return false
    const optionDraws = leaves.filter(leaf => leaf.control === 'random').length
    if (optionDraws > 1) return false
    draws += optionDraws
  }
  return draws > 0
}
/** Semantic prerequisites of the versioned single-source XY request policy.
 * This is not a preset-name gate or a claim of input-path parity with another app. */
export function isBrushSequentialXYCompatible(brush: BrushDescriptor): boolean {
  const v=brush.behavior,s=brush.scatter,tip=brush.tip
  if(brush.paperInteraction!==0||v?.mirror||v?.erase||v?.falloff!==undefined||brush.model!=='stamp'||brush.mixer||brush.wet||brush.texture||!v||v.dual||v.wetMix||v.grain||v.colorAdjustment||v.edgeBleed||v.taper)return false
  if(tip.kind!=='round'||tip.profile?.kind!=='gaussian'||tip.profile.antialias||tip.aspect!==1||tip.rotation!=='fixed'||tip.mask||tip.animation||tip.material||tip.alphaThreshold)return false
  if(!s||s.count!==1||s.scale!==1||s.sizeJitter!==0||s.angleJitter!==0||s.flowJitter!==0)return false
  if(v.scatter?.placement!=='xyUniform'||!v.scatter.bothAxes||v.scatter.countJitter!==0||(v.scatter.roundnessJitter??0)!==0)return false
  const r=v.rotation
  if(r && (r.random!=='none'||r.composition||r.flipX||r.flipY||r.azimuth||r.projection))return false
  if(v.rendering && (v.rendering.wetEdges!==0||v.rendering.burntEdges!==0))return false
  const allowed=['scatter','opacity','flow']
  if(Object.keys(v.dynamics??{}).some(k=>!allowed.includes(k))||Object.keys(v.modulations??{}).some(k=>!allowed.includes(k)))return false
  if((v.spacing?.dynamics??[]).some(d=>d.control!=='pressure'&&d.control!=='off'))return false
  const dynamics=[...Object.values(v.dynamics??{}),...Object.values(v.modulations??{}).flat(),...(v.spacing?.dynamics??[])]
  return dynamics.every(d=>!d.combine&&d.control!=='random'&&d.control!=='strokeRandom'&&d.jitter===0)
}

/** Sensor union of an admitted pipe; no state or random draw is consumed here. */
export function brushAnimationUsesMode(animation:unknown,mode:string):boolean {
  return record(animation)&&(animation.mode===mode||animation.mode==='dimensions'&&Array.isArray(animation.dimensions)&&animation.dimensions.some(v=>record(v)&&v.mode===mode))
}
/** Shared fast-path predicate for client and server packet admission. */
export function brushRequiresGeneratorDiameter(brush: BrushDescriptor): boolean {
  return brush.spray?.version === 3 || brush.bristle?.geometryPolicy === 'native-jitter-v1'
    || !!brush.tip.generatorSize || !!brush.behavior?.dual?.brush.tip.generatorSize
}

function recordedPenUsesSpeed(brush: BrushDescriptor): boolean {
  return brush.version === 188 && brushDynamicInputs(brush).some(control => control.control === 'speed')
}

export function brushRequiresSourceInputs(brush:BrushDescriptor):boolean {
 return recordedPenUsesSpeed(brush)||!!brush.hatching?.nativeGeometry||hasHatchingMaskWash265Candidate(brush)||brushRequiresGeneratorDiameter(brush)||brush.version===258||capturesThinPixelGeometry(brush)||hasParticleMask212Candidate(brush)||hasNativePixel202Scope(brush)||hasStationary195Scope(brush)||hasColorSmudge193Scope(brush)||hasFilterMask192Scope(brush)||isTextureCombinations191Scope(brush)||hasIndependentMask190Scope(brush)||hasBristleInitializationScope(brush)||brush.tip.animation?.mode==='dimensions'||brush.tip.animation?.mode==='xtilt'||brush.tip.animation?.mode==='ytilt'||!!brush.behavior?.sequentialRandom||!!brush.behavior?.strokeInput||!!brush.tangentNormal||brushRequiresSourceTime(brush)
  ||brush.tip.animation?.mode==='velocity'||brush.behavior?.dual?.brush.tip.animation?.mode==='velocity'
}

/** Recorded source channels are mandatory for each opted-in logical request.
 * Empty final chunks have no new request to validate; endpoint-only input does. */
export function hasBrushSourceInputs(brush: BrushDescriptor, dabs: readonly import('./stroke.js').Dab[], endpoint?: import('./stroke.js').Dab): boolean {
  const refresh = brush.behavior?.sequentialRandom?.updateSpacingBetweenDabs === true
  if (endpoint?.spacingRandomDraws !== undefined || dabs.some(dab => dab.spacingRandomDraws !== undefined
    && (!refresh || !isDabSpacingRandomDraws(dab.spacingRandomDraws)))) return false
  const generator=brushRequiresGeneratorDiameter(brush)
  if(!generator&&(dabs.some(d=>(d.generatorDiameter!==undefined||d.generatorSourceScale!==undefined))||endpoint?.generatorDiameter!==undefined||endpoint?.generatorSourceScale!==undefined))return false
  const stationaryRole=resolveStationary195Role(brush)
  const stationaryMask=stationaryRole!==null&&['pixel','smudge','filter','sketch','spray'].includes(stationaryRole.family)
  const rateInputs=stationaryRole?stationary195RateInputRequirements(brush):undefined
  if(!stationaryRole&&brush.curveTrace&&brush.behavior?.timing&&!hasCurveHostTimer167Scope(brush))return false
  if(!stationaryRole&&brush.sketch&&brush.behavior?.timing&&!hasSketchTimer161Scope(brush))return false
  if(!stationaryRole&&brush.particle&&brush.behavior?.timing&&!hasParticleTimer157Scope(brush))return false
  if(!stationaryRole&&brush.model==='mixer'&&brush.texture?.eraseId!==undefined&&!hasColorSmudge193Scope(brush)&&!isTextureCombinations191Scope(brush)&&!hasSmudgeTextureErase131Scope(brush))return false
  const mask190=hasHatchingMaskWash265Candidate(brush)||hasParticleMask212Candidate(brush)||hasNativePixel202Scope(brush)||stationaryMask||hasColorSmudge193Scope(brush)||hasFilterMask192Scope(brush)||hasIndependentMask190Scope(brush)||isTextureCombinations191Scope(brush),resize140=hasBristleInitializationScope(brush,stationaryRole?STATIONARY195_STRUCTURE:undefined),allocation=mask190||!!brush.hatching?.nativeGeometry||!!brush.behavior?.sequentialRandom||resize140, direction=mask190||!!brush.behavior?.strokeInput||!!brush.tangentNormal||rateInputs?.sourceAngle===true, time=brushRequiresSourceTime(brush)
  if(!stationaryRole&&brush.model==='mixer'&&brush.version>=129&&time&&!hasColorSmudge193Scope(brush)&&!hasFilterMask192Scope(brush)&&!isTextureCombinations191Scope(brush)&&!hasLegacySmudgeTiming129Scope(brush)&&!hasDeformTimer160Scope(brush))return false
  const animations=[brush.tip.animation,brush.behavior?.dual?.brush.tip.animation].filter((a):a is NonNullable<typeof a>=>a!==undefined)
  const marker=brush.tip.profile?.kind==='circleBand'?brush.tip.profile:undefined
  const markerPen=!!marker&&(usesRecordedPen188Controls(marker.sizeDynamics)||usesRecordedPen188Controls(brush.behavior?.spacing?.dynamics))
  const velocity=recordedPenUsesSpeed(brush)||!!marker&&!!brush.behavior?.speedInput||rateInputs?.normalizedSpeed===true||animations.some(a=>brushAnimationUsesMode(a,'velocity'))
  if(!brushRequiresSourceInputs(brush))return true
  const pressure=animations.some(a=>a.mode==='dimensions'&&brushAnimationUsesMode(a,'pressure'))
  const validTilt=(d:import('./stroke.js').Dab):boolean=>animations.every(animation=>{
    const tilt=animation.mode==='xtilt'?'tiltX':animation.mode==='ytilt'?'tiltY':undefined
    if(tilt)return gihTiltIndex(d[tilt],animation.rank,animation.nativePipeCells===undefined?1:Math.floor(animation.nativePipeCells/animation.rank!))!==undefined
    if(animation.mode!=='dimensions'||!animation.dimensions)return true
    let stride=animation.nativePipeCells??animation.dimensions.reduce((n,v)=>n*v.rank,1)
    for(const dimension of animation.dimensions){
      stride=Math.floor(stride/dimension.rank)
      if((dimension.mode==='xtilt'||dimension.mode==='ytilt')&&gihTiltIndex(d[dimension.mode==='xtilt'?'tiltX':'tiltY'],dimension.rank,stride)===undefined)return false
    }
    return true
  })
  const initializedSize=resize140?(dabs[0]?.sourceSize??endpoint?.sourceSize):undefined
  const valid=(d: import('./stroke.js').Dab):boolean=>!!d
    &&(!generator||typeof d.generatorDiameter==='number'&&Number.isFinite(d.generatorDiameter)&&d.generatorDiameter>=0&&d.generatorDiameter<=100000&&typeof d.generatorSourceScale==='number'&&Number.isFinite(d.generatorSourceScale)&&d.generatorSourceScale>=0&&d.generatorSourceScale<=1&&typeof d.sourceScale==='number'&&Number.isFinite(d.sourceScale)&&d.sourceScale>=0&&d.sourceScale<=1&&Math.fround(d.sourceScale)===d.sourceScale)
    &&(brush.curveTrace?.version!==3||d.size===.5||Number.isInteger(d.size)&&d.size>=1&&d.size<=10000)
    &&(brush.version!==258&&!brush.markerComposite&&!capturesThinPixelGeometry(brush)||typeof d.markerSourceSize==='number'&&Number.isFinite(d.markerSourceSize)&&d.markerSourceSize>0&&d.markerSourceSize<=100000&&typeof d.markerSourceScale==='number'&&Number.isFinite(d.markerSourceScale)&&d.markerSourceScale>=0&&d.markerSourceScale<=1)
    &&(!resize140||d.sourceSize===initializedSize&&d.sourceSize!<=64)
    &&validTilt(d)
    &&(!pressure||(Number.isFinite(d.pressure)&&Math.fround(d.pressure)>=0&&Math.fround(d.pressure)<=1))
    &&(!time||isDabSourceTime(d.sourceTime))
    &&(!velocity||(typeof d.normalizedSpeed==='number'&&Number.isFinite(d.normalizedSpeed)&&d.normalizedSpeed>=0&&d.normalizedSpeed<=1))
    &&(!direction||(typeof d.sourceAngle==='number'&&Number.isFinite(d.sourceAngle)))
    &&(!markerPen&&brush.version!==216&&brush.version!==217&&brush.version!==273||(typeof d.sourceTwist==='number'&&Number.isFinite(d.sourceTwist)&&d.sourceTwist>=0&&d.sourceTwist<360&&Math.fround(d.sourceTwist)===d.sourceTwist&&typeof d.sourceTangentialPressure==='number'&&Number.isFinite(d.sourceTangentialPressure)&&d.sourceTangentialPressure>=0&&d.sourceTangentialPressure<=1&&Math.fround(d.sourceTangentialPressure)===d.sourceTangentialPressure))
    &&(!allocation||((mask190?typeof d.sourceSize==='number'&&Number.isFinite(d.sourceSize)&&d.sourceSize>0&&d.sourceSize<=100000&&Math.fround(d.sourceSize)===d.sourceSize:Number.isInteger(d.sourceSize)&&d.sourceSize!>=1&&d.sourceSize!<=100000)
      &&typeof d.sourceScale==='number'&&Number.isFinite(d.sourceScale)&&d.sourceScale>=0&&d.sourceScale<=1&&(!mask190||Math.fround(d.sourceScale)===d.sourceScale)))
  return dabs.every(valid)&&(!endpoint||valid(endpoint))
}

/** Both feedback sources use the same rate and dab pipeline. */
export function isBrushCanvasSource(value:unknown):value is 'previousCanvas'|'projectionCanvas' {
  return value==='previousCanvas'||value==='projectionCanvas'
}
export function brushSamplesCanvas(brush:BrushDescriptor|undefined):brush is BrushDescriptor & {mixer:NonNullable<BrushDescriptor['mixer']> & {source:'previousCanvas'|'projectionCanvas'}} {return isBrushCanvasSource(brush?.mixer?.source)}
