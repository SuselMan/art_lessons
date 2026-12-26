import { mirrorStamps } from './symmetry'
import { packedTipBounds, type PackedTipImage } from './PackedTipImage'
import type {BristleGeometryStamp} from '../presets/brushBristle'
import {isExperimentCellComposite} from '@grafetto/shared'
import {isEdgeFilter,planEdgeFilter} from './kritaEdgeFilters'
import {smallTilesRepeatRect} from './kritaSmallTiles'
import {noiseRequestSeeds} from './kritaFilterNoise'
import {hasCloneResetBeginScope,hasParticleWideScope,isTimedImageStampErase} from '@grafetto/shared'
import {particleWideRegionBytes} from '../buffers/particleWideBudget'
import {createParticleWideFirstStage} from '../buffers/particleWideFirstStage'
import {RibbonStrokeScratch} from '../buffers/RibbonStrokeScratch'
import {planParticleChunks} from '../presets/brushParticle'
import {particleWidePlacementChunks} from '../presets/particleWidePlacement'
import type { KritaRandomSnapshot } from '../presets/nativeRandom'
import {autoGeneratorBinding} from './autoGeneratorBinding'
import {autoGeneratorDabAdmitted} from './autoGeneratorAdmission'
import {imageStampErase262Binding} from '../presets/imageStampErase262'
import {hasHatchingOpaqueWash263Scope,hasHatchingNoisyWash266Candidate,hasHatchingTextureWash267Candidate} from '@grafetto/shared'
import {prepareLoadedHatchingTextureWash267} from '../presets/hatchingTextureWash267'
import {hasHatchingTimedWash195Scope} from '@grafetto/shared'
import {hatchingWash263Binding} from '../presets/hatchingWash263'
import {prepareLoadedHatchingMask265} from '../presets/hatchingMask265'
import { roundMarker258Admitted } from '../presets/roundMarker258'
import { hasRoundMarker258Scope } from '@grafetto/shared'
const marker258Signature=(brush:BrushDescriptor):string=>JSON.stringify(brush,(_key,value:unknown)=>
  value&&typeof value==='object'&&!Array.isArray(value)
    ?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value)
import {createModuloTexture} from '../raster/kritaModulo'
import {hasPixelBinaryScope, isPixelBinaryMode} from '@grafetto/shared'
import {hasPixelModuloScope, isPixelModuloMode, type PixelModuloMode} from '@grafetto/shared'
import {hasPixelHsy254Scope} from '@grafetto/shared'
import {hasPixelHsl253Scope} from '@grafetto/shared'
import {hasPixelHsi252Scope} from '@grafetto/shared'
import {hasPixelHsv251Scope} from '@grafetto/shared'
import {assertWideRandomMask190} from './wideRandomMask190'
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
import {capturesThinPixelGeometry,hasPixelThin233Scope} from '@grafetto/shared'
import{hasDyna210Scope,hasParticleMask212Candidate,hasPixelAlignment211Scope,hasParticleErase232Scope}from'@grafetto/shared'
import {hasCurveWash227Scope} from '@grafetto/shared'
import{alignPixelMask}from'../presets/pixelAlignment'
import{usesNativePixelMaterials}from'../presets/nativeBrushFeatures'
import {usesNativeCloneErase} from '@grafetto/shared'
import{hasBristleNativePointCoverage,hasBristleSoak139Scope,hasBristleWash135Scope,hasCloneHealing152Scope,hasCloneProjection149Scope,hasExperimentCurrentPattern158Scope,hasFilterBitmapMaskScope,hasFilterGaussian153Scope,hasFilterMask192Scope,hasFilterSmudge147Scope,hasFilterUnsharp159Scope,hasParticleWash134Scope,hasTangentNormalWash136Scope}from'../presets/stationary195Scopes'
import{usesNativeFilterMask,usesNativeSketchSpray}from'../presets/nativeBrushFeatures'
import{NativeTipPlan194}from'../presets/nativeTipPlan194'
import{isRegisteredBrushDescriptor}from'../presets/importedBrushes'

import { mask190RootExecution, mask190ChildExecution, mask190Role, assertMaster260BoundChild, assertHatching265BoundChild } from '../presets/independentMask190'
import{assertRecordedPen188Inputs}from '../presets/recordedPen188'
import{assertAnimatedAlphaChild184Ready}from'../presets/animatedAlphaChild184'
import{assertTextureGradientWash180Scope}from'@grafetto/shared'
import{assertTextureGradientWash180Planes}from'../presets/textureGradientWash180'
import{assertTextureLightnessWash171Scope}from'@grafetto/shared'
import{assertTextureLightnessWash171Planes}from'../presets/textureLightnessWash171'

import{assertPixelAlphaDual168Scope,assertPixelAlphaDual170Scope}from'@grafetto/shared'
import{hasCurveHostTimer167Scope}from'@grafetto/shared'
import{hasSketchImageAlpha162Scope,hasSketchProcedural173Scope,hasSketchGih174Scope,hasSketchPressureGih181Scope,hasSketchAngularGih182Scope}from'@grafetto/shared'
import{hasSketchTimer161Scope}from'@grafetto/shared'
import{type BrushPattern}from'@grafetto/shared'
import{hasParticleTimer157Scope}from'@grafetto/shared'

import{planUnsharp159}from'./filterUnsharp159Plan'
import {isKritaSpatialFilter,planKritaSpatialFilter} from './kritaSpatialFilter'
import {isPaintedBlur,planPaintedBlur} from './kritaPaintedBlur'
import{planGaussian153,planNativeBlur,planSoftBlur}from'./filterGaussian153Plan'
import{hasSprayRectangleNoise155Scope}from'@grafetto/shared'
import{planCloneHealing152}from'./cloneHealing152Math'
import{cloneSourceOffset152,nativeCloneSourceOffset,preciseCloneSourceOffset}from'./cloneHealing152Request'

import{CanonicalBeginBlocked}from'./CanonicalBeginRuntime'
import{CloneHealingPass152}from'./CloneHealingPass152'
import{hasPixelOriginalDual151Scope}from'@grafetto/shared'

import{FilterSmudge147Pass,FilterSmudge147State,FilterSmudge147Blocked,type FilterSmudge147Request}from'./FilterSmudge147'

import {CanonicalBeginSource} from './CanonicalBeginSource'
import {canonicalBeginBindingKey,type CanonicalBeginRuntime,type CanonicalBeginPrepareResult,type CanonicalBeginBinding} from './CanonicalBeginRuntime'
import{hasSpraySource146Scope}from'@grafetto/shared'
import {bristleNativeAA142Bounds} from './bristleNativeAA142'
import {firstBristleLine139} from './CanonicalBeginRuntime'

import{hasPixelGradientWash138Scope}from'@grafetto/shared'
import type{BorrowedGridWash}from'./GridWashRuntime'



import{RequestWashBatch}from'./RequestWashBatch'
import{sprayWashRegions}from'../presets/sprayWash133'
import{hasSprayWash133Scope,isBrushSpray}from'@grafetto/shared'
import{assertUnequalLightnessGih124}from'../presets/gihUnequalLightness124'
import{assertEqualLightnessGih123}from'../presets/gihEqualLightness123'
import{isFilterDescriptor}from'@grafetto/shared'
import {textureMaterialVariant,type TextureMaterialVariant} from '../presets/textureLightness'
import{prepareSketchMask}from'../presets/sketchMask'
import type {PreparedBristleSaturationResource} from './BristleSaturationResource'
import {advancePreparedBristleSaturationInk} from '../presets/brushBristleSaturationTable'
import {prepareVariableGih,usesVariableGih,variableGihStamp} from '../presets/gihFramePreparation'
import {usesPixelOriginalRgba,usesFilteredPixelGradient,assertPixelOriginalRgba,pixelOriginalRgbaFrames,capturePixelOriginalRgbaView,type PixelOriginalRgbaView} from '../presets/pixelOriginalRgba'
import{SprayRequestPainter}from'./SprayRequestPainter'
import{TiledLayerBuffer}from'../buffers/TiledLayerBuffer'
import{SprayImageBatch}from'./SprayImageBatch'
import type{PreparedBrushImageView}from'./PreparedBrushImageView'
import {prepareGaussianRectangle,gaussianRectangleUniforms} from '../raster/autoRectangle'
import {textureEraseId} from '../presets/brushTextureErase'
import {prepareAutoMaskNoise,autoMaskNoiseUniforms,autoMaskNoiseCoordinateBytes,prepareAutoMaskNoiseGrid,autoMaskNoiseGridUniforms,type AutoMaskNoiseGrid} from '../raster/autoMaskNoise'
import {createBristleInkState,type BristleInkSettings} from '../presets/brushBristleInk'
import {advanceBristleInkBulk} from '../presets/brushBristleInkBulk'
import type {BristleInkGeometry} from '../presets/brushBristle'
import {autoSpikeAllocation} from '../raster/autoSpikes'
import {hatchingBackgroundUniform} from '../raster/hatchingBackground'
import {BristleRequestBatch} from './BristleRequestBatch'
import{tangentNormalColor}from'../presets/brushTangentNormal'
import{MyPaintStrokePainter}from'./MyPaintStrokePainter'
import{CloneBrushPass}from'./CloneBrushPass'
import{curveInputRequests,finishCurveInput}from'../presets/curveInput'
import{FilterBrushPass}from'./FilterBrushPass'
import{PolygonFillBatch}from'./PolygonFillBatch'
import{hatchingStampFragment}from'../raster/brushHatchingShader'
import{hatchingNativeBackgroundRect,hatchingPredefinedScale}from'../raster/hatchingNativeGeometry'
import{hatchingPlane}from'../presets/brushHatching'
import {SketchLineBatch} from './SketchLineBatch'
import { SprayShapeBatch } from './SprayShapeBatch'
import { assertBrushSourceInputs, assertBrushExecutionContext, assertSameBrushExecutionContext, type BrushExecutionContext } from '../presets/brushExecutionContext'
import { brushAlphaThresholdValue } from '../presets/brushAlphaThreshold'
import { CIRCLE_BAND_STAMP_FRAG } from '../raster/circleBandShaders'
import { markerCopyRegions, prepareCircleDifference, type CircleDifference } from '../raster/roundCoverage'
import { nativeImageResource, nativeImageDomain, nativeImageDomainUniform, nativeImageUVShift, type NativeImageResource } from './NativeImageBank'
import { proceduralProfileUniforms, standardSoftnessProfile, proceduralSampleCount } from '../raster/brushProcedural'
import { gaussianSampleCount } from '../raster/gaussianTip'
import { brushUsesStampEffects, brushTipSoftnessBasisUniforms, brushTipSamplerId, brushTipProfileUniforms, brushTipResource, brushTextureResourceKey } from './BrushPreparation'
import type { MaterialTextureGroup } from '../presets/brushMaterialPacking'
import { advanceWashOpacity } from '../presets/brushWash'
import { brushTextureApplication, compactStampPatternSide } from './brushTextureApplication'
import { brushFootprintBounds, brushFootprintCopyRect } from './brushFootprint'
import{ rgbBlendCode as blend, markerCompositeProgram, isColorSmudgeRgbTransfer, type BrushBristle, type BrushDescriptor, type BrushTip, type Dab }from'@grafetto/shared'
import type { AccumulationBuffer } from '../buffers/AccumulationBuffer'
import type { ILayerBuffer, PaintTarget } from '../buffers/ILayerBuffer'
import { wetMixStep } from '../presets/wetMix'
import type { PencilPreset } from '../presets/pencilPresets'
import { applyPixelPrecision, pixelPrecisionAllocation, placeMaskPrecision } from './pixelPrecision'
import { beginBrushBehavior, behaviorStampsForDab, secondaryBrushDabs, splitBrushTail, type BehaviorPlaced, type BehaviorStamp, type BrushBehaviorState, type SecondarySamplingState } from '../presets/brushBehavior'
import { digitalBrushCeiling, brushDabRandom, curveAt, type BrushPressureSettings } from '../presets/digitalBrushPresets'
import type { BrushTextureId, TipMaskId } from '../presets/tipMasks'
import { BRUSH_COMPOSITE_FRAG, createBrushCompositeFragment, BRUSH_STAMP_FRAG, createBrushStampFragment, colorSourceStampFragment } from '../raster/brushBehaviorShaders'
import { brushCapturesColorSourcePattern, brushPixelColorSource, colorSourceNoisePixels, colorSourceOrigin, COLOR_SOURCE_NOISE_SIDE } from '../presets/brushColorSource'
import { DAB_VERT } from '../raster/shaders'
import { createProgram, getUniforms } from '../raster/utils'
import type { BrushContext, BrushScratch } from './BrushPainter'
const NOISE_UNIFORMS=['u_gihFrame','u_gihSampleX','u_gihSampleY','u_originalRgbaTip','u_rectangleCoefficients','u_rectangleGeometry','u_autoNoiseConfig','u_autoNoiseKey','u_autoNoiseGridX','u_autoNoiseGridY']
const STAMP_UNIFORMS = [ 'u_autoSpikes','u_autoSpikeAngle','u_dualFlip', 'u_hatchFixedMaskPass','u_hatchBackground', 'u_hatchBackgroundRect','u_hatchBackgroundClipped', 'u_tipSoftnessBasis','u_dualSoftnessBasis','u_tipSoftness','u_dualSoftness', 'u_hatch0','u_hatch1','u_hatch2','u_hatchStyle','u_hatchDabRect','u_hatchInteger','u_hatchClipMask',
  'u_circleClipped', 'u_circleClip0', 'u_circleClip1', 'u_circleClip2', 'u_circleClip3',
  'u_gaussianGeometry', 'u_tipProfile', 'u_dualProfile', 'u_wickPx',
  'u_wickCap', 'u_tipPacking', 'u_dualTipPacking', 'u_lightnessMaterial',
  'u_lightnessStrength', 'u_dualLightnessMaterial', 'u_textureApplication', 'u_textureMapping',
  'u_dualTextureApplication', 'u_dualTextureMapping', 'u_alphaThreshold', 'u_dualAlphaThreshold',
  'u_tipBounds', 'u_dualBounds', 'u_edgeBleed', 'u_ceilingPass',
  'u_uniformCeiling', 'u_washMode', 'u_washFlow', 'u_washAverage',
  'u_ceilingFallback', 'u_previousCeiling', 'u_dabCenter', 'u_dabRadius',
  'u_angle', 'u_aspectRatio', 'u_resolution', 'u_opacity',
  'u_paperHeightMap', 'u_tip', 'u_paperScale', 'u_paperOrigin',
  'u_paperTexSize', 'u_tipKind', 'u_hardness', 'u_aaPx',
  'u_ceiling', 'u_paper', 'u_paperPressure', 'u_texture',
  'u_texStrength', 'u_texPeriod', 'u_texOrigin', 'u_color',
  'u_flip', 'u_grainTransform', 'u_grainTone', 'u_grainBlend',
  'u_dual', 'u_dualKind', 'u_dualBlend', 'u_dualTransform',
  'u_dualHardness', 'u_dualStrength', 'u_dualTexture', 'u_dualTexOrigin',
  'u_dualTexPeriod', 'u_dualTexStrength', 'u_tipProcedural', 'u_dualProcedural',
  'u_tipProceduralGeometry', 'u_dualProceduralGeometry', 'u_dualProceduralAngle',
  'u_tipImageEnabled', 'u_dualImageEnabled', 'u_tipImageUVShift','u_dualImageUVShift','u_tipImageDomain', 'u_dualImageDomain',
]
type BrushTarget = Pick<ILayerBuffer,'resolveForPaint'|'markContentPainted'>&Partial<Pick<ILayerBuffer,'resolveVisible'>>
export interface BehaviorScratch extends BrushScratch {
  stampMirror?: RibbonStrokeScratch['stampMirror']
  stampWatercolor?: RibbonStrokeScratch['stampWatercolor']
  canonicalSource?:CanonicalBeginSource
  filterSmudge147State?:FilterSmudge147State
  brushSecondary(): {scratch:BehaviorScratch;sampling:SecondarySamplingState;tile:(source:AccumulationBuffer)=>AccumulationBuffer}
  brushNative?:{destroy():void}
  brushBehavior?: BrushBehaviorState
  generatorRandom264?: KritaRandomSnapshot
  autoGeneratorSignature?: string
  brushCeiling(tile: AccumulationBuffer): AccumulationBuffer
  brushCeilingCopy(tile: AccumulationBuffer): AccumulationBuffer
  brushPreview(tile: AccumulationBuffer): {
    coverage: AccumulationBuffer
    ceiling: AccumulationBuffer
  }
}
const baseLightenModes = new Set([
  'colorDodge', 'add', 'lighten', 'linearLight', 'screen', 'pinLight',
  'vividLight', 'hardLight', 'softLight', 'lighterColor',
])
const modes = ['lightGlaze', 'uniformGlaze', 'intenseGlaze', 'heavyGlaze', 'uniformBlend', 'intenseBlend', 'buildUp']
const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v))

type Uniforms = Record<string, WebGLUniformLocation | null>
type BrushBounds = { minX: number; minY: number; maxX: number; maxY: number }

function particleUsesDeviceExtent(brush: BrushDescriptor): boolean {
  const mode = brush.particle?.composite
  return mode === 'pixelCopy' || mode === 'pixelDestinationIn' || mode === 'pixelDestinationAtop'
}

function particlePointBounds(points: readonly {x:number;y:number}[]): BrushBounds {
  const box = {minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity}
  for (const {x,y} of points) {
    box.minX = Math.min(box.minX, x-1)
    box.minY = Math.min(box.minY, y-1)
    box.maxX = Math.max(box.maxX, x+1)
    box.maxY = Math.max(box.maxY, y+1)
  }
  return box
}

function particleDeviceExtent(pointBounds: BrushBounds): BrushBounds {
  // Point bounds enclose each sprite centre by one pixel. The centre has a
  // half-pixel shift from the solver position. Krita writes floor(pos) and
  // floor(pos)+1, including transparent pixels, into 64px native tiles.
  const tileSize = 64
  const start = (min: number) => Math.floor((min + 0.5) / tileSize) * tileSize
  const end = (max: number) => (Math.floor((Math.floor(max - 1.5) + 1) / tileSize) + 1) * tileSize
  return {
    minX: start(pointBounds.minX), minY: start(pointBounds.minY),
    maxX: end(pointBounds.maxX), maxY: end(pointBounds.maxY),
  }
}
const unionBounds = (a: BrushBounds | undefined, b: BrushBounds): BrushBounds => a ? ({
  minX: Math.min(a.minX,b.minX), minY: Math.min(a.minY,b.minY),
  maxX: Math.max(a.maxX,b.maxX), maxY: Math.max(a.maxY,b.maxY),
}) : b
/** Bounds in world coordinates -> integer GL copy rectangle. */
const boundsCopyRect = (bounds: BrushBounds, tile: { originX: number; originY: number; buffer: AccumulationBuffer }, halo = 0) => {
  const left = Math.max(0,Math.floor(bounds.minX-tile.originX-halo))
  const right = Math.min(tile.buffer.width,Math.ceil(bounds.maxX-tile.originX+halo))
  const top = Math.max(0,Math.floor(bounds.minY-tile.originY-halo))
  const bottom = Math.min(tile.buffer.height,Math.ceil(bounds.maxY-tile.originY+halo))
  return right>left && bottom>top ? { x:left,y:tile.buffer.height-bottom,width:right-left,height:bottom-top } : null
}
/** Uses the same frozen-original / coverage resources as the other digital brushes.
 * Only v2 descriptors opt into colour coverage and these equations. */
class CurveWashBudgetBusy extends Error {constructor(){super('Curve Wash working-set budget busy')}}
export class BrushBehaviorPainter {
  private polygonBatch?:PolygonFillBatch
  private hatchingStamp?: {program:WebGLProgram;uniforms:Uniforms;position:number}
  private noisyHatchingStamp?: {program:WebGLProgram;uniforms:Uniforms;position:number}
  private sketchBatch?:SketchLineBatch
  private bristleRequests?:BristleRequestBatch
  private lineStaging?:Float32Array<ArrayBuffer>
  private sharedLineStaging():Float32Array<ArrayBuffer>{return this.lineStaging??=new Float32Array(2048*6*10)}
  private requestWash?:RequestWashBatch
  private sprayRequestPainter?:SprayRequestPainter
  private sprayImageBatch?:SprayImageBatch
  private sprayBatch?:SprayShapeBatch
  private circleStamp?: { program: WebGLProgram; uniforms: Uniforms; position: number }
  private previewBounds = new WeakMap<BrushBehaviorState,BrushBounds>()
  /** WIP staging helper: structuredClone changes state identity, while the
   * provisional tail's bounds are owned by this Painter rather than scratch. */
  particle212CopyPreviewBounds(source:BehaviorScratch,staged:BehaviorScratch):void {
    const copy=(from:BrushBehaviorState|undefined,to:BrushBehaviorState|undefined)=>{
      if(!from||!to)return
      const bounds=this.previewBounds.get(from)
      if(bounds)this.previewBounds.set(to,{...bounds});else this.previewBounds.delete(to)
    }
    copy(source.brushBehavior,staged.brushBehavior)
    const a=source as BehaviorScratch&{particle212PeekSecondary?:()=>{scratch:BehaviorScratch}|undefined},b=staged as BehaviorScratch&{particle212PeekSecondary?:()=>{scratch:BehaviorScratch}|undefined}
    copy(a.particle212PeekSecondary?.()?.scratch.brushBehavior,b.particle212PeekSecondary?.()?.scratch.brushBehavior)
  }
  /** WIP staged binding handoff; public finish must still stage its writes. */
  particle212AdoptStageBinding(staged:BehaviorScratch,live:BehaviorScratch,target:BrushTarget):void {
    const binding=this.bindings.get(staged)
    if(!binding||!hasParticleMask212Candidate(binding.brush)||!live.brushBehavior)throw Error('Particle212 staged binding unavailable')
    this.bindings.set(live,{...binding,target})
  }
  particle212PrepareStageBinding(staged:BehaviorScratch,live:BehaviorScratch,target:BrushTarget):()=>void {
    const binding=this.bindings.get(staged)
    if(!binding||!hasParticleMask212Candidate(binding.brush)||!staged.brushBehavior)throw Error('Particle212 staged binding unavailable')
    const next={...binding,target}
    return ()=>{this.bindings.set(live,next)}
  }
  particle212StageFinish(live:BehaviorScratch,target:BrushTarget,staged:BehaviorScratch,endpoint?:Dab & {baseSize:number}):void {
    const binding=this.bindings.get(live)
    if(!binding||!hasParticleMask212Candidate(binding.brush))throw Error('Particle212 live binding unavailable')
    this.particle212CopyPreviewBounds(live,staged)
    this.paint(target,[],binding.preset,binding.brush,binding.pressure,binding.color,staged,true,endpoint,binding.execution,binding.effectiveErase,binding.runtime,undefined,undefined,undefined,true)
  }
  particle212EndBinding(live:BehaviorScratch):void {this.bindings.delete(live)}
  private bindings = new WeakMap<BehaviorScratch, {
    markerSignature?: string
    imageEraseSignature?: string
    execution?: BrushExecutionContext
    effectiveErase:boolean
    runtime?:CanonicalBeginRuntime
    maskResourceRoot190?:BrushDescriptor
    maskTextureErase?:boolean
    target: BrushTarget
    preset: PencilPreset
    brush: BrushDescriptor
    pressure: BrushPressureSettings
    color: [
      number,
      number,
      number
    ]
  }>();
  private minmax: {
    MAX_EXT: number
  } | null = null;
  private stamp!: WebGLProgram
  private materialTipGradientStamps=new Map<string,{program:WebGLProgram;uniforms:Uniforms;position:number}>()
  private textureGradientStamp?:{program:WebGLProgram;uniforms:Uniforms;position:number}
  private lightnessStamp?:{program:WebGLProgram;uniforms:Uniforms;position:number}
  private gradientStamp?:{program:WebGLProgram;uniforms:Uniforms;position:number}
  private readonly colorSourceStamps=new Map<string,{program:WebGLProgram;uniforms:Uniforms;position:number}>()
  private colorSourceNoise?:WebGLTexture
  private effectsStamp?: {program:WebGLProgram;uniforms:Uniforms;position:number}
  private curveStamp?: { program: WebGLProgram; uniforms: Uniforms; position: number }
  private imageStamp?: { program: WebGLProgram; uniforms: Uniforms; position: number }
  private proceduralStamp?: { program: WebGLProgram; uniforms: Uniforms; position: number }
  private nativeComposite194?: {program:WebGLProgram;uniforms:Uniforms;position:number}
  private readonly moduloTextures = new Map<PixelModuloMode, WebGLTexture>()

  preparePixelModulo(mode: unknown): void {
    if (!isPixelModuloMode(mode)) return
    this.prepareCompositeEffects()
    if (!this.moduloTextures.has(mode)) {
      this.moduloTextures.set(mode, createModuloTexture(this.ctx.gl, mode))
    }
  }

  private extendedComposite?: {program:WebGLProgram;uniforms:Uniforms;position:number}
  private greaterComposite198?: {program:WebGLProgram;uniforms:Uniforms;position:number}
  private composite!: WebGLProgram
  private su!: Uniforms
  private cu!: Uniforms
  private sp = -1;
  private cp = -1;
  private readonly saturationResource?:(bristle:BrushBristle)=>PreparedBristleSaturationResource
  private readonly ctx: BrushContext
  private readonly tip: (id: TipMaskId, gray?: string, group?: MaterialTextureGroup, native?: NativeImageResource, lookup32?: true, packedImage?: PackedTipImage) => WebGLTexture
  private readonly grain: (id: BrushTextureId, discrete?: boolean, compactSide?:number) => WebGLTexture
  private readonly protectTextures: (keys: readonly string[]) => void
  private readonly leaseTextures: (brush: BrushDescriptor,effectiveErase?:boolean,gradientLut?:string,pattern?:BrushPattern) => () => void
  private readonly preparedImage:(id:TipMaskId,planes:readonly[string,string,string],bounds?:BrushTip["maskBounds"],gradientLut?:string,sampling?:'filteredGray-v1',packedImage?:PackedTipImage)=>PreparedBrushImageView
  private readonly preparedTextureLightness:(brush:BrushDescriptor,lut?:string,effectiveErase?:boolean,root?:BrushDescriptor)=>PreparedBrushImageView
  private readonly preparedSprayMask:(id:TipMaskId,bounds?:BrushTip["maskBounds"])=>PreparedBrushImageView
  constructor(ctx: BrushContext, tip: (id: TipMaskId, gray?: string, group?: MaterialTextureGroup, native?: NativeImageResource, lookup32?: true, packedImage?: PackedTipImage) => WebGLTexture, grain: (id: BrushTextureId, discrete?: boolean, compactSide?:number) => WebGLTexture, protectTextures: (keys: readonly string[]) => void, leaseTextures: (brush: BrushDescriptor,effectiveErase?:boolean,gradientLut?:string,pattern?:BrushPattern) => () => void,preparedImage:(id:TipMaskId,planes:readonly[string,string,string],bounds?:BrushTip["maskBounds"],gradientLut?:string,sampling?:'filteredGray-v1',packedImage?:PackedTipImage)=>PreparedBrushImageView=()=>{throw Error('Spray RGBA view owner is not installed')},preparedSprayMask:(id:TipMaskId,bounds?:BrushTip["maskBounds"])=>PreparedBrushImageView=()=>{throw Error('Spray mask view owner is not installed')},saturationResource?:(bristle:BrushBristle)=>PreparedBristleSaturationResource,preparedTextureLightness:(brush:BrushDescriptor,lut?:string,effectiveErase?:boolean,root?:BrushDescriptor)=>PreparedBrushImageView=()=>{throw Error('Texture Lightness108 view owner is not installed')}) { this.preparedTextureLightness=preparedTextureLightness;this.saturationResource=saturationResource;this.preparedImage=preparedImage;this.preparedSprayMask=preparedSprayMask;this.ctx = ctx; this.tip = tip; this.grain = grain; this.protectTextures = protectTextures; this.leaseTextures = leaseTextures }
  private tipView(id: TipMaskId, gray?: string, tip?: BrushTip, native?: NativeImageResource): {texture:WebGLTexture; mode:number} {
    if (tip?.imageSampling && !native) throw Error('Native image lookup requires an explicit selected level')
    const resource=brushTipResource(id,gray,tip)
    return {texture:this.tip(resource.id as TipMaskId,gray,resource.materialGroup,native,resource.lookup32,resource.packedImage),mode:resource.materialChannels==='rg' ? 1 : resource.materialChannels==='ba' ? 2 : 0}
  }
  private mypaintPass?:MyPaintStrokePainter
  private healingPass?:CloneHealingPass152
  prepareCloneHealing152():void{(this.healingPass??=new CloneHealingPass152(this.ctx.gl)).prepare();this.prepareClone()}
  private clonePass?:CloneBrushPass
  prepareClone():void{(this.clonePass??=new CloneBrushPass(this.ctx.gl)).prepare()}
  private filterSmudge147?:FilterSmudge147Pass
  prepareFilterSmudge147(brush?:BrushDescriptor):void{if(usesNativeFilterMask(brush)&&!hasFilterMask192Scope(brush))throw Error('Invalid Filter192 preparation scope');if(brush?.filter&&'maskPolicy'in brush.filter&&!(usesNativeFilterMask(brush)?hasFilterMask192Scope(brush):hasFilterBitmapMaskScope(brush)))throw Error('Invalid Filter169 bitmap scope');if(brush&&(brush.version===159||brush.filter&&'spatialPolicy'in brush.filter&&brush.filter.kind==='unsharp')&&!hasFilterUnsharp159Scope(brush))throw Error('Invalid Unsharp159 preparation scope');(this.filterSmudge147??=new FilterSmudge147Pass(this.ctx.gl)).prepare(brush,usesNativeFilterMask(brush))}
  private filterPass?:FilterBrushPass
  prepareFilter():void{(this.filterPass??=new FilterBrushPass(this.ctx.gl)).prepare()}
  initGL(): void {
    this.mypaintPass?.destroy();this.mypaintPass=undefined
    this.healingPass?.forget();this.clonePass?.forget()
    this.filterSmudge147?.forget()
    this.filterPass?.forget()
    this.polygonBatch?.reset()
    this.sketchBatch?.reset()
    this.bristleRequests?.reset()
    this.sprayRequestPainter?.reset()
    this.requestWash?.reset()
    this.sprayImageBatch?.reset()
    this.sprayBatch?.reset()
    this.hatchingStamp=undefined
    this.noisyHatchingStamp=undefined
    this.circleStamp = undefined
    this.proceduralStamp = undefined
    this.curveStamp = undefined
    this.gradientStamp=undefined
    this.lightnessStamp=undefined
    this.textureGradientStamp=undefined
    this.materialTipGradientStamps.clear()
    this.effectsStamp = undefined
    this.imageStamp = undefined
    const gl = this.ctx.gl
    this.minmax = gl.getExtension('EXT_blend_minmax') as {
      MAX_EXT: number
    } | null
    this.stamp = createProgram(gl, DAB_VERT, BRUSH_STAMP_FRAG)
    this.moduloTextures.clear()
    this.extendedComposite=undefined
    this.greaterComposite198=undefined
    this.nativeComposite194=undefined
    this.composite = createProgram(gl, DAB_VERT, BRUSH_COMPOSITE_FRAG)
    this.su = getUniforms(gl, this.stamp, STAMP_UNIFORMS)
    this.cu = getUniforms(gl, this.composite, ['u_wetBrushUnderlay','u_physicalAccumulation','u_dabCenter', 'u_dabRadius', 'u_angle', 'u_aspectRatio', 'u_resolution', 'u_original', 'u_strokeCoverage', 'u_ceiling', 'u_opacity', 'u_blend', 'u_mode', 'u_burntEdge', 'u_burntBlend', 'u_edgePx', 'u_luminance', 'u_gammaCorrect', 'u_secondaryCoverage', 'u_secondaryMode', 'u_secondaryEnabled', 'u_secondaryGrayA', 'u_surfaceCloud', 'u_surfaceGrain', 'u_surface', 'u_surfaceOrigin', 'u_screenOrigin', 'u_screentone', 'u_erase'])
    this.sp = gl.getAttribLocation(this.stamp, 'a_position')
    this.cp = gl.getAttribLocation(this.composite, 'a_position')
  }
  /** Compile the bounded profile capability during explicit brush readiness. */
  prepareCompositeEffects(native194=false):void{if(!native194){if(!this.extendedComposite){const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,createBrushCompositeFragment(true));this.extendedComposite={program,uniforms:getUniforms(gl,program,['u_moduloTable','u_rawAlphaControl','u_hatchCopyMask','u_physicalAccumulation','u_dabCenter', 'u_dabRadius', 'u_angle', 'u_aspectRatio', 'u_resolution', 'u_original', 'u_strokeCoverage', 'u_ceiling', 'u_opacity', 'u_blend', 'u_mode', 'u_burntEdge', 'u_burntBlend', 'u_edgePx', 'u_luminance', 'u_gammaCorrect', 'u_secondaryCoverage', 'u_secondaryMode', 'u_secondaryEnabled', 'u_secondaryGrayA', 'u_surfaceCloud', 'u_surfaceGrain', 'u_surface', 'u_surfaceOrigin', 'u_screenOrigin', 'u_screentone', 'u_erase']),position:gl.getAttribLocation(program,'a_position')}};return;}if(!this.nativeComposite194){const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,createBrushCompositeFragment(true,true));this.nativeComposite194={program,uniforms:getUniforms(gl,program,['u_physicalAccumulation','u_dabCenter', 'u_dabRadius', 'u_angle', 'u_aspectRatio', 'u_resolution', 'u_original', 'u_strokeCoverage', 'u_ceiling', 'u_opacity', 'u_blend', 'u_mode', 'u_burntEdge', 'u_burntBlend', 'u_edgePx', 'u_luminance', 'u_gammaCorrect', 'u_secondaryCoverage', 'u_secondaryMode', 'u_secondaryEnabled', 'u_secondaryGrayA', 'u_surfaceCloud', 'u_surfaceGrain', 'u_surface', 'u_surfaceOrigin', 'u_screenOrigin', 'u_screentone', 'u_erase']),position:gl.getAttribLocation(program,'a_position')}}}
  prepareGreaterComposite198():void {
    if(this.greaterComposite198)return
    const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,createBrushCompositeFragment(false,false,true))
    this.greaterComposite198={program,uniforms:getUniforms(gl,program,['u_physicalAccumulation','u_dabCenter','u_dabRadius','u_angle','u_aspectRatio','u_resolution','u_original','u_strokeCoverage','u_ceiling','u_opacity','u_blend','u_mode','u_burntEdge','u_burntBlend','u_edgePx','u_luminance','u_gammaCorrect','u_secondaryCoverage','u_secondaryMode','u_secondaryEnabled','u_secondaryGrayA','u_surfaceCloud','u_surfaceGrain','u_surface','u_surfaceOrigin','u_screenOrigin','u_screentone','u_erase','u_dissolveOrigin','u_dissolveSeed']),position:gl.getAttribLocation(program,'a_position')}
  }
  prepareExperimentPattern():void{(this.sketchBatch??=new SketchLineBatch(this.ctx.gl,this.sharedLineStaging())).preparePattern();this.preparePolygon()}
  preparePolygon():void{(this.polygonBatch??=new PolygonFillBatch(this.ctx.gl)).prepare()}
  prepareHatching(noisy=false):void{this.hatchingProgram(noisy)}
  private hatchingProgram(noisy=false):{program:WebGLProgram;uniforms:Uniforms;position:number}{
    if(noisy){if(!this.noisyHatchingStamp){const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,hatchingStampFragment(createBrushStampFragment(true,true,true,true)));this.noisyHatchingStamp={program,uniforms:getUniforms(gl,program,[...STAMP_UNIFORMS,...NOISE_UNIFORMS]),position:gl.getAttribLocation(program,'a_position')}}return this.noisyHatchingStamp}
    if(!this.hatchingStamp){const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,hatchingStampFragment(createBrushStampFragment(true,true,true)));this.hatchingStamp={program,uniforms:getUniforms(gl,program,STAMP_UNIFORMS),position:gl.getAttribLocation(program,'a_position')}}
    return this.hatchingStamp
  }
  prepareProcedural(): void { this.stampFor(true) }

  prepareBristleInk(settings:BristleInkSettings,antialias:boolean,compositing:boolean,bristle?:BrushBristle):void{
    const batch=this.bristleRequests??=new BristleRequestBatch(this.ctx.gl,this.sharedLineStaging())
    if(settings.useSaturation){
      if(!bristle||bristle.version!==2||bristle.ink!==settings||!this.saturationResource)throw Error('Compiled Bristle saturation owner is not installed')
      if(bristle.version===2&&bristle.soak)batch.prepareCompiledSaturation(settings,this.saturationResource(bristle),!antialias&&!compositing,true)
      else batch.prepareCompiledSaturation(settings,this.saturationResource(bristle),!antialias&&!compositing)
    }else if(bristle?.version===2&&bristle.soak)batch.prepareInkProfile(settings,!antialias&&!compositing,true)
    else batch.prepareInkProfile(settings,!antialias&&!compositing)
  }
  releaseBristleSaturation():void{this.bristleRequests?.releaseSaturationResource()}
  prepareBristleNativeAA142():void{(this.bristleRequests??=new BristleRequestBatch(this.ctx.gl,this.sharedLineStaging())).prepareNativeAA142()}
  prepareBristleRequests():void{(this.bristleRequests??=new BristleRequestBatch(this.ctx.gl,this.sharedLineStaging())).preparePrograms()}
  prepareTangentWashLines():void{(this.sketchBatch??=new SketchLineBatch(this.ctx.gl,this.sharedLineStaging())).prepareTangentWashLines()}
  prepareSketchLines():void{(this.sketchBatch??=new SketchLineBatch(this.ctx.gl,this.sharedLineStaging())).prepare()}
  prepareSpraySources(wash=false,native194=false):void{
    this.sprayRequestPainter??=new SprayRequestPainter(this.ctx,(w,h)=>{if(!this.ctx.acquireSprayScratch)throw Error('Spray scratch owner is unavailable');return this.ctx.acquireSprayScratch(w,h)},(stamp,brush,plan)=>{const id=stamp.mask??brush.tip.mask,planes=stamp.colorPlanes;if(!id||!planes)throw Error('Spray original image is unavailable');return this.preparedImage(id,planes,plan?.frames?.[stamp.frameIndex??0]?.maskBounds??brush.tip.maskBounds)},(stamp,brush,plan)=>{if(brush.spray?.particle.shape!=='tip')return undefined;if(plan?.lookup){const id=plan.lookup,side=plan.lookupSide!,texture=this.tip(id,undefined,undefined,undefined,true);return{texture,width:side,height:side,crop:{x:0,y:0,width:side,height:side},assertCurrent:()=>{if(this.tip(id,undefined,undefined,undefined,true)!==texture)throw Error('Spray194 lookup generation changed')}}}const id=stamp.mask??brush.tip.mask,bounds=plan?.frames?.[stamp.frameIndex??0]?.maskBounds??brush.tip.maskBounds;if(plan?.application==='gradient'){const planes=stamp.colorPlanes;if(!id||!planes)throw Error('Spray194 gradient source missing');return this.preparedImage(id,planes,bounds,plan.gradient,'filteredGray-v1')}if(plan?.application==='lightness'){const gray=stamp.gray??brush.tip.material?.gray;if(!id||!gray)throw Error('Spray194 Lightness source missing');return this.preparedImage(id,[gray,gray,gray],bounds)}return id?this.preparedSprayMask(id,bounds):undefined})
    this.sprayRequestPainter.prepare(wash,wash?this.prepareRequestWash():undefined,native194)
  }
  prepareSprayImages():void{(this.sprayImageBatch??=new SprayImageBatch(this.ctx.gl)).prepare()}
  private prepareRequestWash():RequestWashBatch{const batch=this.requestWash??=new RequestWashBatch(this.ctx.gl);batch.prepare();return batch}
  prepareGridWash():void{this.prepareRequestWash()}
  assertGridWashPrepared():void{if(!this.requestWash||!this.composite)throw Error('Grid Wash was not prepared');this.requestWash.assertPrepared()}
  borrowGridWash():Omit<BorrowedGridWash,'release'>{
    const kernel=this.requestWash
    if(!kernel||!this.composite)throw Error('Grid Wash pipeline was not prepared')
    kernel.assertPrepared();const current=kernel.captureCurrent()
    return{kernel,present:(tile,bounds,entry,brush,opacity,seed)=>{current();if(!entry.inkLoad)throw Error('Grid Wash ceiling missing');this.presentStrokeTile(tile,bounds,entry.inkLoad,entry.coverage,entry.inkLoad,brush,opacity,0,undefined,undefined,undefined,seed)}}
  }
  prepareParticleWash():void{this.prepareRequestWash();this.prepareSprayShapes()}
  prepareBristleWash():void{this.prepareRequestWash();this.prepareSketchLines()}
  prepareSprayShapes():void{(this.sprayBatch??=new SprayShapeBatch(this.ctx.gl)).prepare()}

  prepareCircleBand(): void { this.circleProgram() }

  private circleProgram(): { program: WebGLProgram; uniforms: Uniforms; position: number } {
    if (!this.circleStamp) {
      const gl = this.ctx.gl, program = createProgram(gl, DAB_VERT, CIRCLE_BAND_STAMP_FRAG)
      this.circleStamp = { program, uniforms: getUniforms(gl, program, STAMP_UNIFORMS), position: gl.getAttribLocation(program, 'a_position') }
    }
    return this.circleStamp
  }

  private colorSourceStamp(procedural:boolean,integerImages:boolean,radialCurves:boolean,autoNoise:boolean,tipMaterial?: 'gradient' | 'lightness'):{program:WebGLProgram;uniforms:Uniforms;position:number}{
    const key=[procedural,integerImages,radialCurves,autoNoise,tipMaterial].join()
    let binding=this.colorSourceStamps.get(key)
    if(!binding){
      const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,colorSourceStampFragment(createBrushStampFragment(procedural,integerImages,radialCurves,autoNoise),tipMaterial))
      binding={program,uniforms:getUniforms(gl,program,[...STAMP_UNIFORMS,...(autoNoise?NOISE_UNIFORMS:[]),'u_colorSource','u_colorSourceRect','u_colorSourceOrigin']),position:gl.getAttribLocation(program,'a_position')}
      this.colorSourceStamps.set(key,binding)
    }
    return binding
  }
  private colorSourceNoiseTexture():WebGLTexture{
    if(this.colorSourceNoise)return this.colorSourceNoise
    const gl=this.ctx.gl,texture=gl.createTexture()
    if(!texture)throw Error('Colour source noise texture allocation failed')
    const previous=gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture|null
    gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,COLOR_SOURCE_NOISE_SIDE,COLOR_SOURCE_NOISE_SIDE,0,gl.RGBA,gl.UNSIGNED_BYTE,colorSourceNoisePixels())
    for(const [name,value] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,name,value)
    gl.bindTexture(gl.TEXTURE_2D,previous)
    return this.colorSourceNoise=texture
  }
  prepareStampEffects(filteredGradient=false,textureLightness:TextureMaterialVariant=false):void{this.stampFor(true,true,true,true,filteredGradient,textureLightness)}
  prepareAutoNoise():void{this.prepareStampEffects()}
  prepareRadialCurves(): void { this.stampFor(true,true,true) }
  prepareIntegerImages(): void { this.stampFor(true, true) }

  private stampFor(procedural: boolean, integerImages = false, radialCurves = false,autoNoise=false,filteredGradient=false,textureLightness:TextureMaterialVariant=false): { program: WebGLProgram; uniforms: Uniforms; position: number } {
    if(filteredGradient&&textureLightness){
      const key=textureLightness===true?'lightness':'gradient';let binding=this.materialTipGradientStamps.get(key)
      if(!binding){const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,createBrushStampFragment(true,true,true,true,true,textureLightness===true,textureLightness==='gradient',true));binding={program,uniforms:getUniforms(gl,program,[...STAMP_UNIFORMS,...NOISE_UNIFORMS,'u_textureMaterial','u_gradientPalette']),position:gl.getAttribLocation(program,'a_position')};this.materialTipGradientStamps.set(key,binding)}
      return binding
    }
    if(textureLightness==='gradient'){
      if(!this.textureGradientStamp){const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,createBrushStampFragment(true,true,true,true,false,false,true));this.textureGradientStamp={program,uniforms:getUniforms(gl,program,[...STAMP_UNIFORMS,...NOISE_UNIFORMS,'u_textureMaterial','u_gradientPalette']),position:gl.getAttribLocation(program,'a_position')}}
      return this.textureGradientStamp
    }
    if(textureLightness){
      if(!this.lightnessStamp){const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,createBrushStampFragment(true,true,true,true,false,true));this.lightnessStamp={program,uniforms:getUniforms(gl,program,[...STAMP_UNIFORMS,...NOISE_UNIFORMS,'u_textureMaterial']),position:gl.getAttribLocation(program,'a_position')}}
      return this.lightnessStamp
    }
    if(filteredGradient){
      if(!this.gradientStamp){const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,createBrushStampFragment(true,true,true,true,true));this.gradientStamp={program,uniforms:getUniforms(gl,program,[...STAMP_UNIFORMS,...NOISE_UNIFORMS,'u_gradientPalette']),position:gl.getAttribLocation(program,'a_position')}}
      return this.gradientStamp
    }
    if(autoNoise){
      if(!this.effectsStamp){
        const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,createBrushStampFragment(true,true,true,true))
        this.effectsStamp={program,uniforms:getUniforms(gl,program,[...STAMP_UNIFORMS,...NOISE_UNIFORMS]),position:gl.getAttribLocation(program,'a_position')}
      }
      return this.effectsStamp
    }
    if (radialCurves) {
      if (!this.curveStamp) {
        const gl=this.ctx.gl,program=createProgram(gl,DAB_VERT,createBrushStampFragment(true,true,true))
        this.curveStamp={program,uniforms:getUniforms(gl,program,STAMP_UNIFORMS),position:gl.getAttribLocation(program,'a_position')}
      }
      return this.curveStamp
    }
    if (integerImages) {
      if (!this.imageStamp) {
        const gl = this.ctx.gl, program = createProgram(gl, DAB_VERT, createBrushStampFragment(true, true))
        this.imageStamp = { program, uniforms: getUniforms(gl, program, STAMP_UNIFORMS), position: gl.getAttribLocation(program, 'a_position') }
      }
      return this.imageStamp
    }
    if (!procedural) return { program: this.stamp, uniforms: this.su, position: this.sp }
    if (!this.proceduralStamp) {
      const gl = this.ctx.gl
      const program = createProgram(gl, DAB_VERT, createBrushStampFragment(true))
      this.proceduralStamp = { program, uniforms: getUniforms(gl, program, STAMP_UNIFORMS), position: gl.getAttribLocation(program, 'a_position') }
    }
    return this.proceduralStamp
  }
  sprayBeginBinding(scratch:BehaviorScratch):CanonicalBeginBinding|undefined{return scratch.canonicalSource?.capability==='spray146'?scratch.canonicalSource.binding:undefined}
  invalidateSprayBegin(scratch:BehaviorScratch):void{if(scratch.canonicalSource?.capability==='spray146'){const owner=scratch.canonicalSource;scratch.canonicalSource=undefined;scratch.brushBehavior=undefined;owner.release()}}
  prepareSprayBeginGesture(target:ILayerBuffer,first:Dab,userId:string,strokeId:string,paint:{brush:BrushDescriptor;pressure:BrushPressureSettings},execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime,scratch:BehaviorScratch):CanonicalBeginPrepareResult{
    const brush=paint.brush,binding=runtime.binding
    execution=mask190RootExecution(brush,execution)
    if(!(usesNativeSketchSpray(brush)||hasSpraySource146Scope(brush))||runtime.capability!=='spray146'||userId!==binding.userId||strokeId!==binding.strokeId||!Number.isFinite(first.size)||first.size<=0)throw Error('Invalid Spray146 BEGIN identity')
    assertBrushSourceInputs(brush,[first]);assertBrushExecutionContext(brush,execution)
    if(scratch.brushBehavior)assertSameBrushExecutionContext(scratch.brushBehavior.execution,execution)
    const existing=scratch.canonicalSource
    if(existing){existing.assertCurrent();return existing.target===target&&existing.capability==='spray146'&&canonicalBeginBindingKey(existing.binding)===canonicalBeginBindingKey(binding)?{kind:'ready'}:{kind:'notReady',reason:'prefix',retryKey:binding.prefixKey+':spray146'}}
    if(scratch.brushBehavior?.dabSequence)throw Error('Spray146 capture after accepted request is forbidden')
    if(!this.ctx.openCanonicalBegin||!this.ctx.acquireSprayScratch||!this.ctx.reserveCanonicalBeginSource)throw Error('Spray146 canonical source owner is unavailable')
    if(!this.sprayRequestPainter)throw Error('Spray146 source pipeline is not prepared');this.sprayRequestPainter.assertSourcePrepared()
    const prior=scratch.brushBehavior,opened=this.ctx.openCanonicalBegin(target,binding,'spray146')
    if(opened.kind==='notReady')return opened
    const captured=CanonicalBeginSource.capture(target,binding,opened.view,(w,h)=>this.ctx.acquireSprayScratch!(w,h),bytes=>this.ctx.reserveCanonicalBeginSource!(binding,bytes),()=>this.ctx.canonicalResourcesReleased?.(),'spray146')
    if(captured.kind==='notReady')return captured
    if(scratch.brushBehavior!==prior||scratch.canonicalSource){captured.owner.release();throw Error('Spray146 owner changed during capture')}
    scratch.canonicalSource=captured.owner
    return{kind:'ready'}
  }
  filterBeginBinding(scratch:BehaviorScratch):CanonicalBeginBinding|undefined{return scratch.canonicalSource?.capability==='filterSmudge147'?scratch.canonicalSource.binding:undefined}
  invalidateFilterBegin(scratch:BehaviorScratch):void{if(scratch.canonicalSource?.capability!=='filterSmudge147')return;const state=scratch.filterSmudge147State,source=scratch.canonicalSource;scratch.filterSmudge147State=undefined;scratch.canonicalSource=undefined;scratch.brushBehavior=undefined;let failed=false,error:unknown;try{state?.release()}catch(e){failed=true;error=e}try{source.release()}catch(e){if(!failed){failed=true;error=e}}if(failed)throw error}
  prepareFilterBeginGesture(target:ILayerBuffer,first:Dab,userId:string,strokeId:string,paint:{brush:BrushDescriptor;pressure:BrushPressureSettings},execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime,scratch:BehaviorScratch):CanonicalBeginPrepareResult{
    const brush=paint.brush,binding=runtime.binding
    execution=mask190RootExecution(brush,execution)
    if(!hasFilterSmudge147Scope(brush)||runtime.capability!=='filterSmudge147'||userId!==binding.userId||strokeId!==binding.strokeId||!Number.isFinite(first.size)||first.size<=0)throw Error('Invalid Filter147 BEGIN identity')
    assertBrushSourceInputs(brush,[first],undefined,execution);assertBrushExecutionContext(brush,execution);if(scratch.brushBehavior)assertSameBrushExecutionContext(scratch.brushBehavior.execution,execution)
    const existing=scratch.canonicalSource;if(existing){existing.assertCurrent();return existing.target===target&&existing.capability==='filterSmudge147'&&canonicalBeginBindingKey(existing.binding)===canonicalBeginBindingKey(binding)?{kind:'ready'}:{kind:'notReady',reason:'prefix',retryKey:binding.prefixKey+':filter147'}}
    if(scratch.brushBehavior?.dabSequence)throw Error('Filter147 capture after accepted request forbidden')
    if(!this.ctx.openCanonicalBegin||!this.ctx.acquireSprayScratch||!this.ctx.reserveCanonicalBeginSource||!this.filterSmudge147)throw Error('Filter147 canonical source/prewarm unavailable')
    this.filterSmudge147.assertPrepared(brush,usesNativeFilterMask(brush));const prior=scratch.brushBehavior,opened=this.ctx.openCanonicalBegin(target,binding,'filterSmudge147');if(opened.kind==='notReady')return opened
    const captured=CanonicalBeginSource.capture(target,binding,opened.view,(w,h)=>this.ctx.acquireSprayScratch!(w,h),bytes=>this.ctx.reserveCanonicalBeginSource!(binding,bytes),()=>this.ctx.canonicalResourcesReleased?.(),'filterSmudge147');if(captured.kind==='notReady')return captured
    if(scratch.brushBehavior!==prior||scratch.canonicalSource){captured.owner.release();throw Error('Filter147 owner changed during capture')}scratch.canonicalSource=captured.owner;return{kind:'ready'}
  }
  private paintFilter147Requests(target:BrushTarget,dabs:readonly Dab[],preset:PencilPreset,brush:BrushDescriptor,pressure:BrushPressureSettings,color:[number,number,number],scratch:BehaviorScratch,finish:boolean,endpoint:(Dab&{baseSize:number})|undefined,execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime):void{
    assertBrushSourceInputs(brush,dabs,endpoint,execution);assertBrushExecutionContext(brush,execution);if(scratch.brushBehavior)assertSameBrushExecutionContext(scratch.brushBehavior.execution,execution)
    if(!this.ctx.acquireSprayScratch||!this.ctx.reserveCanonicalBeginSource)throw Error('Filter147 resource owner unavailable')
    const filterFrames=usesNativeFilterMask(brush)&&usesVariableGih(brush.tip)?prepareVariableGih(brush,true):undefined
    let accepted=0
    for(const dab of dabs){
      const prior=scratch.brushBehavior,base=prior?structuredClone(prior):beginBrushBehavior(dab,execution),probe=structuredClone(base),stamps=behaviorStampsForDab(brush,dab,probe,color)
      let bounds:BrushBounds|undefined
      const precision = brush.behavior?.precision
      for(const stamp of stamps){const radius=stamp.size*preset.sizeMultiplier*.5;if(usesNativeFilterMask(brush)?radius<.005:radius<.25)continue
        const placed = {...stamp, radius}
        const frame = filterFrames ? variableGihStamp(brush, filterFrames, placed) : undefined
        if (precision) {
          const placement = placeMaskPrecision(placed, precision, brush.tip.aspect, probe.pixelPrecisionDab, {
            frame, spikes: brush.tip.autoShape?.spikes,
            sourceRect: brush.tip.imageSampling?.sourceRect ?? precision.bitmapSize,
            mirrorX: brush.behavior?.mirror?.horizontal && stamp.flipX < 0,
            mirrorY: brush.behavior?.mirror?.vertical && stamp.flipY < 0,
          })
          probe.pixelPrecisionDab = placement.cache
          bounds = unionBounds(bounds, placement.rect)
          continue
        }
        const allocation=usesNativeFilterMask(brush)&&brush.tip.autoShape?autoSpikeAllocation(radius,stamp.aspect,brush.tip.autoShape.spikes):{radius,aspect:stamp.aspect}
        const footprint=frame?{minX:frame.x,minY:frame.y,maxX:frame.x+frame.width,maxY:frame.y+frame.height}:usesNativeFilterMask(brush)&&brush.tip.imageSampling?nativeImageDomain(brush.tip,stamp.x,stamp.y,radius*stamp.aspect,radius,stamp.angle):brushFootprintBounds(stamp.x,stamp.y,allocation.radius,allocation.aspect,stamp.angle,1);if(footprint)bounds=unionBounds(bounds,footprint)}
      if(!bounds){scratch.brushBehavior=probe;accepted++;continue}
      // Recovery/reentrant replay must finish before any outer request lease.
      const tiles=target.resolveForPaint(bounds)
      const f=brush.filter,native192=usesNativeFilterMask(brush)
      let plan
      if(native192&&isKritaSpatialFilter(f))plan=planKritaSpatialFilter(f,bounds,f.kind==='roundCorners'?this.ctx.fixedSheet?.():undefined)
      else if(native192&&isEdgeFilter(f))plan=planEdgeFilter(f,bounds)
      else if(native192&&isPaintedBlur(f))plan=planPaintedBlur(f,bounds)
      else if(f&&'radiusX' in f){
        if(f.kind==='unsharp'&&(native192||hasFilterUnsharp159Scope(brush)))plan=planUnsharp159(bounds,f.radiusX)
        else if(f.kind==='gaussian'&&(native192||hasFilterGaussian153Scope(brush)))plan=planGaussian153(bounds,f.radiusX,f.radiusY)
        else if(native192&&f.kind==='nativeBlur')plan=planNativeBlur(bounds,f.radiusX,f.radiusY)
        else if(native192&&(f.kind==='softBlur'||f.kind==='hardBlur'))plan=planSoftBlur(bounds,f.radiusX)
      }
      const spatial=plan&&{...plan,destinations:[]as Array<{tile:ReturnType<BrushTarget['resolveForPaint']>[number];mask:AccumulationBuffer}>}
      let temporaryTiles=spatial?target.resolveForPaint(spatial.needed):tiles
      if(spatial && f?.kind==='smallTiles'){
        const repeats=smallTilesRepeatRect(spatial.bounds,f.numberOfTiles)
        if(repeats.maxX && repeats.maxY){
          const unique=new Map(temporaryTiles.map(tile=>[tile.buffer,tile]))
          for(const tile of target.resolveForPaint(repeats)) unique.set(tile.buffer,tile)
          temporaryTiles=[...unique.values()]
        }
      }
      if(scratch.brushBehavior!==prior)throw Error('Filter147 gesture changed during recovery')
      const existing=scratch.filterSmudge147State,state=existing??new FilterSmudge147State(scratch.canonicalSource!.retain(),(w,h)=>this.ctx.acquireSprayScratch!(w,h),bytes=>this.ctx.reserveCanonicalBeginSource!(runtime.binding,bytes))
      let request:FilterSmudge147Request|undefined,published=false,failed=false,failure:unknown
      try{
        const planned=state.prepareRequest(temporaryTiles,spatial);if(planned.kind==='notReady')throw new FilterSmudge147Blocked(planned,accepted);request=planned.request
        let staged=base
        const proxy=new Proxy(scratch,{get:(target,key)=>key==='brushBehavior'?staged:typeof Reflect.get(target,key)==='function'?Reflect.get(target,key).bind(target):Reflect.get(target,key),set:(target,key,value)=>{if(key==='brushBehavior'){staged=value;return true}return Reflect.set(target,key,value)}})
        const configuredSeeds=f?.kind==='randomPick'||f?.kind==='noise'&&f.version===280
          ? f.seeds
          : f?.kind==='fastColorOverlay'&&f.blend==='dissolve' ? [null] : undefined
        const noiseSeeds=configuredSeeds
          ? noiseRequestSeeds(configuredSeeds,execution?.brushRandom,state.acceptedRequests) : undefined
        const dissolveSeed=native192&&f&&'composite' in f&&f.composite==='dissolve'
          ? noiseRequestSeeds([0,0,0,0,null],execution?.brushRandom,state.acceptedRequests)[4] : undefined
        this.paint(target,[dab],preset,brush,pressure,color,proxy,finish&&accepted===dabs.length-1,finish?endpoint:undefined,execution,false,runtime,{state,request,tiles,gihFrames:filterFrames,noiseSeeds,dissolveSeed})
        state.acceptedRequests++
        scratch.brushBehavior=staged;scratch.filterSmudge147State=state;this.bindings.set(scratch,{target,preset,brush,pressure,color,execution,effectiveErase:false,runtime});published=true;accepted++
      }catch(error){failed=true;failure=error}
      finally{for(const release of[()=>request?.release(),()=>{if(!existing&&!published)state.release()}])try{release()}catch(error){if(!failed){failed=true;failure=error}}}
      if(failed)throw failure
    }
  }
cloneBeginBinding(scratch:BehaviorScratch):CanonicalBeginBinding|undefined{return (scratch.canonicalSource?.capability==='cloneProjection149'||scratch.canonicalSource?.capability==='cloneHealing152')?scratch.canonicalSource.binding:undefined}
invalidateCloneBegin(scratch:BehaviorScratch):void{if(scratch.canonicalSource?.capability==='cloneProjection149'||scratch.canonicalSource?.capability==='cloneHealing152'){const owner=scratch.canonicalSource;scratch.canonicalSource=undefined;scratch.brushBehavior=undefined;owner.release()}}
prepareCloneBeginGesture(target:ILayerBuffer,first:Dab,userId:string,strokeId:string,paint:{brush:BrushDescriptor;pressure:BrushPressureSettings},execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime,scratch:BehaviorScratch):CanonicalBeginPrepareResult{
 const brush=paint.brush,binding=runtime.binding,healing=hasCloneHealing152Scope(brush),capability=healing?'cloneHealing152':'cloneProjection149'
 execution=mask190RootExecution(brush,execution)
 if(!(healing||hasCloneProjection149Scope(brush)||hasCloneResetBeginScope(brush)||brush.cloneSourceOrigin?.sourceLayerPolicy)||runtime.capability!==capability||userId!==binding.userId||strokeId!==binding.strokeId||!Number.isFinite(first.size)||first.size<=0)throw Error('Invalid canonical Clone BEGIN identity')
 assertBrushSourceInputs(brush,[first]);assertBrushExecutionContext(brush,execution);if(scratch.brushBehavior)assertSameBrushExecutionContext(scratch.brushBehavior.execution,execution)
 const existing=scratch.canonicalSource;if(existing){existing.assertCurrent();return existing.target===target&&existing.capability===capability&&canonicalBeginBindingKey(existing.binding)===canonicalBeginBindingKey(binding)?{kind:'ready'}:{kind:'notReady',reason:'prefix',retryKey:binding.prefixKey+':clone'}}
 if(scratch.brushBehavior?.dabSequence)throw Error('Clone capture after accepted request forbidden')
 if(!this.clonePass||!this.ctx.acquireSprayScratch||!this.ctx.reserveCanonicalBeginSource)throw Error('Clone source owner unavailable')
 this.clonePass.assertPrepared();if(healing){if(!this.healingPass)throw Error('Healing152 not prepared');this.healingPass.assertPrepared()}
 const prior=scratch.brushBehavior
 const projection=execution?.brushSource?.projection
 const merged=brush.clone?.source==='projectionCanvas'||!!brush.cloneSourceOrigin?.sourceLayerPolicy&&projection!==undefined
 if(merged&&!projection)throw Error('Merged Clone requires captured projection')
 const opened=merged?this.ctx.openLayeredCanonicalBegin?.(target,binding,projection!,capability):this.ctx.openCanonicalBegin?.(target,binding,capability)
 if(!opened)throw Error('Clone canonical source provider unavailable')
 if(opened.kind==='notReady')return opened
 const acquire=(w:number,h:number)=>this.ctx.acquireSprayScratch!(w,h),claim=(bytes:number)=>this.ctx.reserveCanonicalBeginSource!(binding,bytes),released=()=>this.ctx.canonicalResourcesReleased?.()
 // Explicit provider branch preserves its exact view type and never uses currenttarget fallback.
 let captured:ReturnType<typeof CanonicalBeginSource.capture>
 if(merged){if(!('layers'in opened.view)){try{opened.view.release()}catch{}throw Error('Expected layered Clone BEGIN')};captured=this.clonePass.captureMergedSource(target,binding,opened.view,acquire,claim,released,capability)}
 else{if('layers'in opened.view){try{opened.view.release()}catch{}throw Error('Expected local Clone BEGIN')};captured=CanonicalBeginSource.capture(target,binding,opened.view,acquire,claim,released,capability)}
 if(captured.kind==='notReady')return captured
 if(scratch.brushBehavior!==prior||scratch.canonicalSource){captured.owner.release();throw Error('Clone owner changed during capture')}
 scratch.canonicalSource=captured.owner;return{kind:'ready'}
}

  finish(scratch: BehaviorScratch, endpoint?: Dab & {baseSize:number}): void {
    const b = this.bindings.get(scratch); if (!b)return
    if(b.brush.version===212)throw Error('Particle212 finish requires staged orchestration')
    this.paint(b.target, [], b.preset, b.brush, b.pressure, b.color, scratch, true, endpoint, b.execution,b.effectiveErase,b.runtime,undefined,undefined,b.maskResourceRoot190,false,undefined,b.maskTextureErase)
    if(b.runtime?.capability==='filterSmudge147'||b.runtime?.capability==='spray146'||b.runtime?.capability==='cloneProjection149'||b.runtime?.capability==='cloneHealing152'){
      // END closes this source lifetime; duplicate END has no binding to dispatch.
      this.bindings.delete(scratch)
      const state=scratch.filterSmudge147State,source=scratch.canonicalSource
      scratch.filterSmudge147State=undefined;scratch.canonicalSource=undefined
      let failed=false,error:unknown
      for(const release of[()=>state?.release(),()=>source?.release()])try{release()}catch(e){if(!failed){failed=true;error=e}}
      if(failed)throw error
    }
  }
  destroy(): void {
    this.mypaintPass?.destroy();this.mypaintPass=undefined
    this.healingPass?.destroy();this.clonePass?.destroy()
    this.filterSmudge147?.destroy()
    this.filterPass?.destroy()
    if(this.hatchingStamp)this.ctx.gl.deleteProgram(this.hatchingStamp.program)
    if(this.noisyHatchingStamp)this.ctx.gl.deleteProgram(this.noisyHatchingStamp.program)
    this.polygonBatch?.destroy()
    this.sketchBatch?.destroy()
    this.bristleRequests?.destroy()
    this.sprayRequestPainter?.destroy()
    this.requestWash?.destroy()
    this.sprayImageBatch?.destroy()
    this.sprayBatch?.destroy()
    const gl = this.ctx.gl
    if (this.circleStamp) gl.deleteProgram(this.circleStamp.program)
    this.hatchingStamp=undefined
    this.noisyHatchingStamp=undefined
    this.circleStamp = undefined
    gl.deleteProgram(this.stamp)
    if(this.nativeComposite194)gl.deleteProgram(this.nativeComposite194.program)
    this.nativeComposite194=undefined
    for (const texture of this.moduloTextures.values()) gl.deleteTexture(texture)
    this.moduloTextures.clear()
    if(this.extendedComposite)gl.deleteProgram(this.extendedComposite.program)
    this.extendedComposite=undefined
    if(this.greaterComposite198)gl.deleteProgram(this.greaterComposite198.program)
    this.greaterComposite198=undefined
    gl.deleteProgram(this.composite)
    if (this.proceduralStamp) gl.deleteProgram(this.proceduralStamp.program)
    this.proceduralStamp = undefined
    for(const binding of this.materialTipGradientStamps.values())gl.deleteProgram(binding.program)
    this.materialTipGradientStamps.clear()
    if(this.textureGradientStamp)gl.deleteProgram(this.textureGradientStamp.program)
    if(this.lightnessStamp)gl.deleteProgram(this.lightnessStamp.program)
    if(this.gradientStamp)gl.deleteProgram(this.gradientStamp.program)
    this.gradientStamp=undefined
    this.lightnessStamp=undefined
    this.textureGradientStamp=undefined
    if(this.effectsStamp)gl.deleteProgram(this.effectsStamp.program)
    this.effectsStamp=undefined
    if (this.curveStamp) gl.deleteProgram(this.curveStamp.program)
    this.curveStamp=undefined
    if (this.imageStamp) gl.deleteProgram(this.imageStamp.program)
    this.imageStamp = undefined
  }
  /** One independent secondary mask owner: the child paints its own tile and
   * the primary composite reads it back as the secondary coverage. The same
   * owner serves the ordinary Pixel path and the Sketch/Spray194 Wash path. */
  private paintIndependentSecondary(target:BrushTarget,brush:BrushDescriptor,dabs:readonly Dab[],preset:PencilPreset,pressure:BrushPressureSettings,scratch:BehaviorScratch,finish:boolean,endpoint:(Dab&{baseSize:number})|undefined,execution:BrushExecutionContext|undefined,effectiveErase:boolean,mask190:boolean,maskResourceRoot190:BrushDescriptor|undefined):{secondaryState?:{scratch:BehaviorScratch;sampling:SecondarySamplingState;tile:(source:AccumulationBuffer)=>AccumulationBuffer};secondaryDirty:BrushBounds|undefined}{
    const behavior=brush.behavior!
    const independent=behavior.dual?.sampling==='independent'?behavior.dual.brush:undefined
    if(!independent)return {secondaryDirty:undefined}
    const secondaryState=scratch.brushSecondary()
    let secondaryDirty:BrushBounds|undefined
    const secondaryTarget:BrushTarget={
      resolveForPaint:bounds=>target.resolveForPaint(bounds).map(tile=>({...tile,buffer:secondaryState.tile(tile.buffer)})),
      // Includes the child's old + new provisional tail, even on finish()
      // or when centreline resampling emits no new secondary dab.
      markContentPainted:bounds=>{ secondaryDirty=unionBounds(secondaryDirty,bounds) },
    }
    const sharedGenerator=!!(brush.tip.generatorSize||independent.tip.generatorSize)
    if(sharedGenerator)secondaryState.scratch.generatorRandom264=scratch.generatorRandom264
    const child = independent.behavior || brush.version === 260 || brush.version === 265
      ? independent
      : { ...independent, behavior: { version: 2 as const } }
    this.paint(secondaryTarget, secondaryBrushDabs(brush,child,dabs,secondaryState.sampling,pressure.size,endpoint,mask190ChildExecution(brush,execution)),{...preset,sizeMultiplier:1/Math.max(child.tip.aspect,1)},child,pressure,[1,1,1],secondaryState.scratch,finish,undefined,mask190ChildExecution(brush,execution),mask190?false:effectiveErase,undefined,undefined,undefined,maskResourceRoot190??(mask190&&child.texture?.material?brush:undefined),false,undefined,mask190?effectiveErase:undefined)
    if(sharedGenerator)scratch.generatorRandom264=secondaryState.scratch.generatorRandom264
    return {secondaryState,secondaryDirty}
  }
  /** A changing mask can reveal or hide earlier coverage without a new
   * primary dab. Recompose that region from the frozen original and coverage. */
  private presentSecondaryDirty(target:TiledLayerBuffer,bounds:BrushBounds,brush:BrushDescriptor,state:BrushBehaviorState,scratch:BehaviorScratch,secondaryState:{tile:(source:AccumulationBuffer)=>AccumulationBuffer}):void{
    for(const tile of target.resolveForPaint(bounds)){
      const entry=scratch.getOrCreate(tile.buffer)
      this.presentStrokeTile(tile,bounds,entry.original,entry.coverage,scratch.brushCeiling(tile.buffer),brush,state.opacity,0,secondaryState,undefined,undefined,state.seed)
    }
    target.markContentPainted(bounds)
  }
  /** #872 Color Smudge Wash merge. Only the merge composite of the preset is kept;
   * the scratch already holds the alpha-darkened smudge result (physical ink). */
  presentColorSmudgeWash(tile:{originX:number;originY:number;buffer:AccumulationBuffer},bounds:BrushBounds,original:AccumulationBuffer,coverage:AccumulationBuffer,source:BrushDescriptor,opacity:number):void{
    const blendMode=source.behavior?.rendering?.blendMode??'normal',op=source.mixer?.washComposite
    // Preset ops outside BrushBlendMode merge through the marker composite programs; erase is u_erase.
    const rgbTransfer=isColorSmudgeRgbTransfer(op)?op:undefined
    const marker=op&&op!=='erase'&&!isColorSmudgeRgbTransfer(op)?op:undefined
    const brush:BrushDescriptor={...source,markerComposite:marker,wet:undefined,screentonePx:undefined,tangentNormal:undefined,sketch:undefined,spray:undefined,behavior:{...source.behavior!,dual:undefined,erase:false,rendering:{mode:'buildUp',accumulation:'alphaDarken',blendMode:rgbTransfer??blendMode,wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
    let extended:{program:WebGLProgram;uniforms:Uniforms;position:number}|undefined
    if(marker&&markerCompositeProgram(marker)==='greater198')this.prepareGreaterComposite198()
    else if(marker&&isPixelModuloMode(marker))this.preparePixelModulo(marker)
    else if(marker)this.prepareCompositeEffects(markerCompositeProgram(marker)==='native194')
    else if(rgbTransfer||blendMode==='hardMixPhotoshop'||blendMode==='kritaHardMix'){this.prepareCompositeEffects();extended=this.extendedComposite}
    this.protectTextures(['g:cloud','g:grit'])
    const rawAlpha=op==='pixelCopy'||op==='pixelIn'||op==='pixelOut'||op==='pixelBumpmap'||op==='pixelAlphaDarken'||op==='pixelMarker'
    this.presentStrokeTile(tile,bounds,original,coverage,coverage,brush,opacity,0,undefined,extended,undefined,0,op==='erase',rawAlpha?[opacity,1,opacity]:undefined)
  }
  private presentCloneCells(target:BrushTarget,dirty:BrushBounds,scratch:BehaviorScratch,brush:BrushDescriptor,opacity:number,seed:number):void{
    // Krita merges the temporary device region, including transparency
    // inside its allocated 64px tiles.
    const cells={
      minX:Math.floor(dirty.minX/64)*64,minY:Math.floor(dirty.minY/64)*64,
      maxX:Math.ceil(dirty.maxX/64)*64,maxY:Math.ceil(dirty.maxY/64)*64,
    }
    for(const tile of target.resolveForPaint(cells)){
      const {original}=scratch.getOrCreate(tile.buffer)
      const temporary=scratch.brushCeiling(tile.buffer)
      this.presentStrokeTile(tile,cells,original,temporary,temporary,brush,opacity,0,undefined,undefined,opacity,seed)
    }
    target.markContentPainted(cells)
  }
  presentGridRequest(tile:PaintTarget,bounds:BrushBounds,original:AccumulationBuffer,request:AccumulationBuffer,brush:BrushDescriptor,opacity:number,seed:number):void{
    const rect=boundsCopyRect(bounds,tile)
    if(!rect)return
    tile.buffer.copyRegionInto(original,rect.x,rect.y,rect.x,rect.y,rect.width,rect.height)
    this.presentStrokeTile(tile,bounds,original,request,request,brush,opacity,0,undefined,undefined,opacity,seed)
  }
  /** One final composition owner for ordinary stamps and Spray request Wash.
   * Frozen original and stroke coverage survive chunks/savepoints exactly as before. */
  private presentStrokeTile(tile:{originX:number;originY:number;buffer:AccumulationBuffer},bounds:BrushBounds,original:AccumulationBuffer,coverage:AccumulationBuffer,ceiling:AccumulationBuffer,brush:BrushDescriptor,opacity:number,edge=0,secondaryState?:{tile:(source:AccumulationBuffer)=>AccumulationBuffer},extendedComposite?:{program:WebGLProgram;uniforms:Uniforms;position:number},nativeRequestOpacity?:number,dissolveSeed=0,effectiveErase=!!brush.behavior?.erase,rawAlphaControl?:readonly[number,number,number],hatchCopyMask?:AccumulationBuffer,wetUnderlay?:{solvent:AccumulationBuffer;original:AccumulationBuffer}):void{
    const {gl,paper}=this.ctx,behavior=brush.behavior!,accumulation=behavior.rendering?.accumulation
    const pathComposite=brush.experiment?.composite??brush.curveTrace?.composite??brush.cloneSourceOrigin?.composite??brush.bristle?.composite??brush.hatching?.composite
    if(brush.markerComposite){
      const program=markerCompositeProgram(brush.markerComposite)
      extendedComposite=program==='native194'?this.nativeComposite194:program==='greater198'?this.greaterComposite198:this.extendedComposite
      if(!extendedComposite)throw Error('Round Marker composite not prepared')
    }else if(pathComposite){
      extendedComposite=pathComposite==='dissolve'?this.greaterComposite198:this.extendedComposite
      if(!extendedComposite)throw Error('Path composite not prepared')
    }else if(brush.particle?.composite||brush.grid?.composite){
      const operator=brush.particle?.composite??brush.grid?.composite
      extendedComposite=operator==='dissolve'?this.greaterComposite198:this.extendedComposite
      if(!extendedComposite)throw Error('Brush request composite not prepared')
    }else if(usesNativeSketchSpray(brush)){if(!this.nativeComposite194)throw Error('Native composite not prepared');extendedComposite=this.nativeComposite194}
      tile.buffer.beginReplaceDraw()
      gl.useProgram(extendedComposite?.program??this.composite)
      const c = extendedComposite?.uniforms??this.cu, render = behavior.rendering
      const wetBase = extendedComposite || secondaryState || hatchCopyMask || !accumulation ? undefined : wetUnderlay
      if (c === this.cu) gl.uniform1f(c.u_wetBrushUnderlay, wetBase ? 1 : 0)
      if (extendedComposite && extendedComposite === this.extendedComposite) {
        const mode = brush.markerComposite ?? brush.particle?.composite ?? brush.grid?.composite ?? pathComposite ?? render?.blendMode
        if (isPixelModuloMode(mode)) {
          const table = this.moduloTextures.get(mode)
          if (!table) throw Error('Pixel Modulo table is not prepared')
          gl.activeTexture(gl.TEXTURE7)
          gl.bindTexture(gl.TEXTURE_2D, table)
          gl.uniform1i(c.u_moduloTable, 7)
        } else {
          gl.uniform1i(c.u_moduloTable, 0)
        }
      }
      gl.uniform2f(c.u_resolution, tile.buffer.width, tile.buffer.height)
      for (const [unit, tex, name] of [[0, original.texture, 'u_original'], [1, coverage.texture, 'u_strokeCoverage'], [2, (wetBase?.original ?? ceiling).texture, 'u_ceiling']] as const) {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(gl.TEXTURE_2D, tex)
        gl.uniform1i(c[name], unit)
      }
      gl.uniform1f(c.u_opacity, (nativeRequestOpacity ?? (accumulation === 'directOver' && !brush.particle?.composite ? 1 : opacity)) * (brush.watercolor?.pigment ?? 1))
      gl.uniform1f(c.u_physicalAccumulation,brush.tangentNormal?.alphaDarken?2:accumulation?1:0)
      gl.uniform1f(c.u_mode, render ? modes.indexOf(render.mode) : 6)
      const nativeMode=brush.markerComposite??(usesNativeSketchSpray(brush)?(brush.sketch?.composite??brush.spray?.composite):undefined)
      // The wet film darkens the paint it crosses from the first dab.
      const finalMode=brush.watercolor?'multiply':nativeMode??brush.particle?.composite??brush.grid?.composite??pathComposite??render?.pixelComposite??render?.blendMode
      const code=pathComposite==='behind'?115:pathComposite==='greater'?116:finalMode==='dissolve'?33:finalMode==='greater'||finalMode==='behind'?32:finalMode==='copy'?31:blend(finalMode)
      // Krita 3.1 used a different midpoint and reciprocal rule for these RGB operators.
      const legacyCode = brush.version===278 && brush.dyna ?
        finalMode==='grainMerge'?280:finalMode==='grainExtract'?281:finalMode==='parallel'?282:code : code
      gl.uniform1f(c.u_blend,legacyCode)
      if ((brush.particle||brush.grid||pathComposite) && (finalMode === 'pixelAlphaDarken' || finalMode === 'pixelMarker' || finalMode === 'pixelCopy')) {
        // Final Wash composites use the stroke opacity with full flow.
        // Particle and Grid Build-up also use full flow for each request.
        const sourceOpacity=(brush.hatching ? rawAlphaControl?.[0] : undefined) ?? nativeRequestOpacity ?? opacity
        gl.uniform3f(c.u_rawAlphaControl, sourceOpacity, 1, sourceOpacity)
      } else if (rawAlphaControl) {
        gl.uniform3f(c.u_rawAlphaControl, ...rawAlphaControl)
      }
      if(finalMode==='dissolve'){gl.uniform2f(c.u_dissolveOrigin,tile.originX,tile.originY);gl.uniform1f(c.u_dissolveSeed,((dissolveSeed%4093)+4093)%4093)}
      gl.uniform1f(c.u_burntEdge, render?.burntEdges ?? 0)
      gl.uniform1f(c.u_burntBlend, blend(render?.burntEdgesMode))
      gl.uniform1f(c.u_edgePx, edge)
      gl.uniform1f(c.u_luminance, render?.luminance ? 1 : 0)
      gl.uniform1f(c.u_gammaCorrect, render?.gammaCorrect ? 1 : 0)
      gl.activeTexture(gl.TEXTURE6)
      gl.bindTexture(gl.TEXTURE_2D,wetBase?.solvent.texture ?? hatchCopyMask?.texture ?? secondaryState?.tile(tile.buffer).texture ?? paper.texture)
      gl.uniform1i(c.u_secondaryCoverage,6)
      if (c.u_hatchCopyMask != null) gl.uniform1f(c.u_hatchCopyMask,hatchCopyMask?1:0)
      gl.uniform1f(c.u_secondaryMode,behavior.dual?.blendMode==='hardMixPhotoshopAlpha'?101:behavior.dual?.blendMode==='hardMixSofterPhotoshop'?100:blend(behavior.dual?.blendMode))
      gl.uniform1f(c.u_secondaryEnabled,secondaryState?1:0)
      gl.uniform1f(c.u_secondaryGrayA,secondaryState&&(brush.version===190||brush.version===260||brush.version===265||usesNativePixelMaterials(brush)||brush.version===194||brush.version===195||brush.version===212)?1:0)
      const wet=brush.wet
      const wrapSurface=(v:number,p:number):number=>((v%p)+p)%p
      gl.uniform4f(c.u_surface,wet?.granulation??0,wet?.mottle??0,wet?.bloom??0,wet?.feather??0)
      gl.uniform4f(c.u_surfaceOrigin,wrapSurface(tile.originX,640),wrapSurface(tile.originY,640),wrapSurface(tile.originX,224),wrapSurface(tile.originY,224))
      for(const [unit,id,name] of [[3,'cloud','u_surfaceCloud'],[4,'grit','u_surfaceGrain']] as const){
        gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,this.grain(id));gl.uniform1i(c[name],unit)
      }
      gl.uniform1f(c.u_screentone,brush.screentonePx??0)
      gl.uniform1f(c.u_erase,effectiveErase?1:0)
      const screenPeriod=(brush.screentonePx??0)*2
      gl.uniform2f(c.u_screenOrigin,screenPeriod?wrapSurface(tile.originX,screenPeriod):0,screenPeriod?wrapSurface(tile.originY,screenPeriod):0)


      const cx = (bounds.minX + bounds.maxX) * 0.5, cy = (bounds.minY + bounds.maxY) * 0.5
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ctx.quadBuf())
      const compositePosition=extendedComposite?.position??this.cp
      gl.enableVertexAttribArray(compositePosition)
      gl.vertexAttribPointer(compositePosition, 2, gl.FLOAT, false, 0, 0)
      gl.uniform2f(c.u_dabCenter, cx - tile.originX, cy - tile.originY)
      // Tight axis-aligned quad: partial preview storage is valid only in
      // bounds (+ sampling halo). The former enclosing square wrote outside it.
      const width=bounds.maxX-bounds.minX,height=bounds.maxY-bounds.minY
      gl.uniform1f(c.u_dabRadius, height*0.5)
      gl.uniform1f(c.u_angle, 0)
      gl.uniform1f(c.u_aspectRatio, width/height)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
      tile.buffer.endDraw()
  }
  private readonly activeWideParticle = new WeakSet<RibbonStrokeScratch>()

  private paintWideParticle(target:TiledLayerBuffer,dabs:readonly Dab[],preset:PencilPreset,brush:BrushDescriptor,pressure:BrushPressureSettings,color:[number,number,number],scratch:RibbonStrokeScratch,execution?:BrushExecutionContext):void {
    if(!dabs.length)return
    dabs=dabs.map(dab=>({...dab}))
    brush=structuredClone(brush)
    preset={...preset};pressure={...pressure};color=[...color]
    const particle=brush.particle!,gl=this.ctx.gl,owner=this.ctx.particle212Staging?.()
    if(!owner||this.activeWideParticle.has(scratch))throw Error('Wide Particle stage unavailable')
    this.activeWideParticle.add(scratch)
    try{
      const signed=Math.min(particle.gravity,particle.scaleX,particle.scaleY)<0
      const sheet=signed?this.ctx.fixedSheet?.():undefined
      if(signed&&sheet===undefined)throw Error('Signed Particle requires document bounds')
      const identity=JSON.stringify([brush,preset.sizeMultiplier,pressure,color,execution,sheet])
      const prior=scratch.brushBehavior
      if(prior&&prior.particleWideIdentity!==identity)throw Error('Wide Particle stroke changed')
      const current=scratch.particleWideFinalMappingStamp()
      const start=prior?structuredClone(prior):beginBrushBehavior(dabs[0],execution)
      const initial=start.particle??{values:new Float64Array(),ordinal:0}
      const advance=(state:BrushBehaviorState,dab:Dab,plan:ReturnType<typeof planParticleChunks>)=>{
        const previous=state.previous
        if(previous)state.distance+=Math.hypot(dab.x-previous.x,dab.y-previous.y)/Math.max(.5,(dab.size+previous.size)*.5)
        state.particle=plan.finalState;state.previous={...dab};state.dabSequence=(state.dabSequence??0)+1
      }
      const preview=structuredClone(start)
      const usesExtent=particleUsesDeviceExtent(brush)
      let bounds:BrushBounds|undefined
      for(const dab of dabs){
        const plan=planParticleChunks(particle,dab,preview.particle??initial,color,sheet)
        advance(preview,dab,plan)
        if(plan.bounds)bounds=unionBounds(bounds,usesExtent?particleDeviceExtent(plan.bounds):plan.bounds)
      }
      if(!bounds){
        current()
        preview.particleWideIdentity=identity
        scratch.brushBehavior=preview
        return
      }
      const {w,h}=target.coarseWorldSize(1)
      const tilesWide=Math.ceil(bounds.maxX/w)-Math.floor(bounds.minX/w)
      const tilesHigh=Math.ceil(bounds.maxY/h)-Math.floor(bounds.minY/h)
      const estimatedBytes=particleWideRegionBytes(tilesWide*tilesHigh,w,h,owner.maxBytes)
      const release=owner.reserve(estimatedBytes)
      if(!release)throw RangeError('Wide Particle tile budget exceeded')
      let handedOff=false,transaction:ReturnType<typeof createParticleWideFirstStage>|undefined
      try{
        this.protectTextures(['g:cloud','g:grit'])
        const tiles=target.resolveForPaint(bounds)
        current()
        transaction=createParticleWideFirstStage({...owner,target,tiles,scratch,stableTiles:true,reserve:bytes=>{
          if(bytes!==estimatedBytes)throw Error('Wide Particle tile inventory changed')
          handedOff=true;return release
        }})
        const stage=transaction.stage
        for(const tile of tiles){
          const old=scratch.peek(tile.buffer)
          if(!old)continue
          const staged=stage.target.resolveForPaint({minX:tile.originX,minY:tile.originY,maxX:tile.originX+w,maxY:tile.originY+h})[0]
          const entry=stage.scratch.getOrCreate(staged.buffer)
          old.original.copyTo(entry.original);old.coverage.copyTo(entry.coverage)
          if(old.inkLoad)old.inkLoad.copyTo(stage.scratch.brushCeiling(staged.buffer))
        }
        const wash=brush.behavior?.rendering?.accumulation==='alphaDarken'
        const shapes=this.sprayBatch??=new SprayShapeBatch(gl)
        const state=start
        state.particleWideIdentity=identity
        for(const dab of dabs){
          const plan=planParticleChunks(particle,dab,state.particle??initial,color,sheet)
          const previous=state.previous
          advance(state,dab,plan)
          if(!plan.bounds)continue
          const area=usesExtent?particleDeviceExtent(plan.bounds):plan.bounds
          const ceiling=particle.composite?1:clamp(digitalBrushCeiling(brush,dab.pressure,pressure.opacity)*state.opacity)
          let flow=brush.flow
          if(brush.flowPer==='pass'&&flow<1){
            const diameter=Math.max(dab.size*preset.sizeMultiplier,.5)
            const travel=previous?this.ctx.segmentLength(dab,previous,diameter*.5):diameter*Math.max(brush.spacing,.001)
            flow=1-Math.pow(1-flow,Math.min(travel/(diameter*(brush.flowSpan??1)),1))
          }
          const directComposite = !wash && (particle.composite !== undefined || brush.behavior?.rendering?.blendMode !== 'normal')
          const step=wash&&(particle.weight>0||usesExtent)?advanceWashOpacity(state.washOpacity??={average:0,maximum:0},1):undefined
          for(const tile of stage.target.resolveForPaint(area)){
            const entry=stage.scratch.getOrCreate(tile.buffer),temporary=stage.scratch.brushCeiling(tile.buffer)
            if(wash){
              if(!step)continue
              const kernel=this.requestWash
              const request=this.ctx.acquireSprayScratch?.(Math.min(512,w),Math.min(512,h))
              if(!request||!kernel){request?.release();throw Error('Wide Particle Wash workspace unavailable')}
              try{
                for(const region of sprayWashRegions(area,tile,request.buffer.width,request.buffer.height)){
                  request.assertCurrent();request.buffer.clear();request.buffer.beginDraw()
                  try{
                    gl.blendFunc(gl.ONE,gl.ONE)
                    for(const chunk of particleWidePlacementChunks(plan,1,1,dab.pressure,state.distance,preset.sizeMultiplier))
                      shapes.paint(chunk,'bilinear',region.originX,region.originY,request.buffer.width,request.buffer.height)
                  }finally{request.buffer.endDraw()}
                  const bottom=h-region.y-region.height
                  entry.coverage.copyRegionInto(temporary,region.x,bottom,region.x,bottom,region.width,region.height)
                  kernel.transfer(request.buffer,temporary,entry.coverage,region,1,step.average,color)
                }
              }finally{request.release()}
            }else{
              if (directComposite) entry.coverage.clear()
              const lines=this.sketchBatch??=new SketchLineBatch(gl,this.sharedLineStaging())
              lines.paintParticleGroupChunks(particleWidePlacementChunks(plan,flow,ceiling,dab.pressure,state.distance,preset.sizeMultiplier),entry.coverage,temporary,tile.originX,tile.originY,shapes)
            }
            if (directComposite) {
              const rect = boundsCopyRect(area, tile, 0)
              if (!rect) continue
              tile.buffer.copyRegionInto(temporary, rect.x, rect.y, rect.x, rect.y, rect.width, rect.height)
            }
            const seed=state.seed+(directComposite?(state.dabSequence??0):0)
            this.presentStrokeTile(tile,area,directComposite?temporary:entry.original,entry.coverage,temporary,brush,state.opacity,0,undefined,undefined,undefined,seed)
          }
          stage.target.markContentPainted(area)
        }
        stage.scratch.brushBehavior=state
        current();stage.assertCurrent()
        if(gl.getError()!==gl.NO_ERROR)throw Error('Wide Particle GL submission failed')
        const rollbackErrors:unknown[]=[]
        try{transaction.commit(rollbackErrors)}catch(error){
          if(rollbackErrors.length)transaction.recover()
          throw error
        }
      }finally{
        if(transaction)transaction.dispose()
        else if(!handedOff)release()
      }
    }finally{this.activeWideParticle.delete(scratch)}
  }
  /** One existing Particle solver request, staged before physical tile recovery.
   * The SAME owner/snapshot planes and charged request scratch as Spray133. */
  private paintParticleWash(target:TiledLayerBuffer,dabs:readonly Dab[],brush:BrushDescriptor,state:BrushBehaviorState,color:[number,number,number],scratch:BehaviorScratch,sizeMultiplier:number,wide:boolean,accepted:()=>void,secondaryState?:{tile:(source:AccumulationBuffer)=>AccumulationBuffer}):void{
    const kernel=this.requestWash!,current=kernel.captureCurrent(),batch=this.sprayBatch!
    batch.assertPrepared()
    const dimensions=target.coarseWorldSize(1)
    const particle=brush.particle!
    const signed=wide&&Math.min(particle.gravity,particle.scaleX,particle.scaleY)<0
    const sheet=signed?this.ctx.fixedSheet?.():undefined
    if(signed&&sheet===undefined)throw Error('Signed Particle requires document bounds')
    for(const dab of dabs){
      const entries=Object.entries(state),keys=Object.keys(state),{execution,...plain}=state
      const working:BrushBehaviorState={...structuredClone(plain),...(execution===undefined?{}:{execution})}
      const plan=wide?planParticleChunks(particle,dab,working.particle??{values:new Float64Array(),ordinal:0},color,sheet):undefined
      const stamps=plan?[]:behaviorStampsForDab(brush,dab,working,color)
      if(plan){
        const previous=working.previous
        if(previous)working.distance+=Math.hypot(dab.x-previous.x,dab.y-previous.y)/Math.max(.5,(dab.size+previous.size)*.5)
        working.particle=plan.finalState
        working.previous={...dab}
        working.dabSequence=(working.dabSequence??0)+1
      }
      const commit=()=>{if(Object.keys(state).length!==keys.length||entries.some(([key,value])=>Reflect.get(state,key)!==value))throw Error('Particle request state changed before commit');for(const key of keys)if(!Object.prototype.hasOwnProperty.call(working,key))Reflect.deleteProperty(state,key);Object.assign(state,working);accepted()}
      current()
      const usesExtent=particleUsesDeviceExtent(brush)
      const points=plan?plan.bounds:stamps.length?particlePointBounds(stamps):null
      if(!points||!usesExtent&&particle.weight===0){commit();continue}
      const bounds=usesExtent?particleDeviceExtent(points):points
      if(stamps[0].curvePathBounds){
        // KisPainter expands the Qt path rect by the rounded full pen width
        // plus one pixel. Curve then blits the temporary device's 64px extent.
        bounds.minX=bounds.minY=Infinity
        bounds.maxX=bounds.maxY=-Infinity
        for(const stamp of stamps){
          const path=stamp.curvePathBounds!
          const margin=(stamp.cosmeticPen?0:Math.round(stamp.size*sizeMultiplier))+1
          bounds.minX=Math.min(bounds.minX,Math.floor((Math.floor(path.minX)-margin)/64)*64)
          bounds.minY=Math.min(bounds.minY,Math.floor((Math.floor(path.minY)-margin)/64)*64)
          bounds.maxX=Math.max(bounds.maxX,Math.ceil((Math.ceil(path.maxX)+margin)/64)*64)
          bounds.maxY=Math.max(bounds.maxY,Math.ceil((Math.ceil(path.maxY)+margin)/64)*64)
        }
      }
      // Recovery may reenter this same Painter, but never with our lease held.
      const tiles=target.resolveForPaint(bounds);current();batch.assertPrepared()
      let request:ReturnType<NonNullable<BrushContext['acquireSprayScratch']>>|undefined,failed=false,failure:unknown
      try{
        if(!this.ctx.acquireSprayScratch)throw Error('Particle request scratch owner is unavailable')
        request=this.ctx.acquireSprayScratch(Math.min(512,dimensions.w),Math.min(512,dimensions.h));request.assertCurrent();current()
        if(request.buffer.width>512||request.buffer.height>512)throw Error('Particle Wash lease exceeds512')
        const step=advanceWashOpacity(working.washOpacity??={average:0,maximum:0},1)
        const placed=stamps.map(stamp=>({...stamp,radius:stamp.size*sizeMultiplier*.5,flow:stamp.flowScale,ceiling:1,pressure:dab.pressure}))
        commit()
        for(const tile of tiles){
          const entry=scratch.getOrCreate(tile.buffer),previous=scratch.brushCeiling(tile.buffer)
          for(const region of sprayWashRegions(bounds,tile,request.buffer.width,request.buffer.height)){
            current();request.assertCurrent();batch.assertPrepared();request.buffer.clear();request.buffer.beginDraw()
            try{
              this.ctx.gl.blendFunc(this.ctx.gl.ONE,this.ctx.gl.ONE)
              const chunks=plan?particleWidePlacementChunks(plan,1,1,dab.pressure,working.distance,sizeMultiplier):[placed]
              for(const chunk of chunks)batch.paint(chunk,'bilinear',region.originX,region.originY,request.buffer.width,request.buffer.height)
            }finally{request.buffer.endDraw()}
            const bottom=tile.buffer.height-region.y-region.height
            entry.coverage.copyRegionInto(previous,region.x,bottom,region.x,bottom,region.width,region.height)
            kernel.transfer(request.buffer,previous,entry.coverage,region,1,step.average,brush.sketch?undefined:color)
          }
          this.presentStrokeTile(tile,bounds,entry.original,entry.coverage,previous,brush,state.opacity,0,secondaryState,undefined,undefined,state.seed)
        }
        target.markContentPainted(bounds)
      }catch(error){failed=true;failure=error}
      finally{try{request?.release()}catch(error){if(!failed){failed=true;failure=error}}}
      if(failed)throw failure
    }
  }
  /** Same shared request owner; one existing no-ink AA line, not one Wash per hair. */
  private bristleInkMapper(brush:BrushDescriptor,state:BrushBehaviorState){
    const bristleInkProfile=brush.bristle?.version===2?this.bristleRequests!.preparedInkProfile(brush.bristle.ink):undefined
    const saturationTable=brush.bristle?.version===2&&brush.bristle.ink.useSaturation?this.bristleRequests!.preparedSaturationTable(brush.bristle.ink):undefined
    return (st:BehaviorStamp)=>{
      if(brush.bristle?.version!==2)return st
      const geometry=(st as typeof st&{bristleInk?:BristleInkGeometry}).bristleInk
      if(!geometry)throw Error('Missing Bristle ink geometry')
      const ink=state.bristle!.ink??=createBristleInkState(state.bristle!.initialization?.hairs.length??brush.bristle.hairs.length)
      const span=saturationTable?advancePreparedBristleSaturationInk(saturationTable,bristleInkProfile!,ink,geometry.hair,geometry.start,geometry.end,geometry.length,geometry.pressure,brush.bristle.antialias):advanceBristleInkBulk(bristleInkProfile!,ink,geometry.hair,geometry.start,geometry.end,geometry.length,geometry.pressure,brush.bristle.antialias)
      return {...st,flowScale:1,bristleInkSpan:geometry.sampleAlpha===undefined?span:{...span,sampleAlpha:geometry.sampleAlpha}}
    }
  }
  private paintBristleWash(target:TiledLayerBuffer,dabs:readonly Dab[],brush:BrushDescriptor,state:BrushBehaviorState,color:[number,number,number],scratch:BehaviorScratch,sizeMultiplier:number,pressure:BrushPressureSettings,accepted:()=>void,sketchMask?:ReturnType<typeof prepareSketchMask>,secondaryState?:{tile:(source:AccumulationBuffer)=>AccumulationBuffer}):void{
    const direct194=usesNativeSketchSpray(brush)&&brush.behavior?.rendering?.accumulation==='directOver',directCurve=!!brush.curveTrace&&brush.behavior?.rendering?.accumulation==='directOver',directBristle=!!brush.bristle?.composite&&brush.behavior?.rendering?.accumulation==='directOver',directRequest=direct194||directCurve||directBristle,kernel=directRequest?undefined:this.requestWash!,program194=this.nativeComposite194,current=kernel?kernel.captureCurrent():()=>{if(direct194&&(!program194||program194!==this.nativeComposite194))throw Error('Sketch194 composite generation changed')},batch=this.sketchBatch!
    batch.assertPrepared()
    const dimensions=target.coarseWorldSize(1)
    for(const dab of dabs){
      const entries=Object.entries(state),keys=Object.keys(state),{execution,curveWashPending,...plain}=state
      const working:BrushBehaviorState={...structuredClone(plain),...(curveWashPending?{curveWashPending}:{}),...(execution===undefined?{}:{execution})}
      const generated=behaviorStampsForDab(brush,dab,working,color,sketchMask?{sketchMask}:undefined)
      const hairs=brush.bristle
      const ink=hairs?.version===2
      const nativePoints=directBristle&&hasBristleNativePointCoverage(brush)
      const nativeRequest=nativePoints||ink||!!hairs&&!hairs.antialias&&!hairs.compositing
      const stamps=ink?generated.map(this.bristleInkMapper(brush,working)):generated
      if(stamps.length>(brush.sketch?4097:hairs&&!ink?8192:4096))throw RangeError('Line Wash request exceeds bounded points')
      const commit=()=>{if(Object.keys(state).length!==keys.length||entries.some(([key,value])=>Reflect.get(state,key)!==value))throw Error('Bristle request state changed before commit');for(const key of keys)if(!Object.prototype.hasOwnProperty.call(working,key))Reflect.deleteProperty(state,key);Object.assign(state,working);accepted()}
      current()
      if(!stamps.some(s=>s.flowScale>0)){commit();continue}
      const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity}
      for(const stamp of stamps){
        const trajectory=(stamp as typeof stamp&{bristleTrajectory142?:BristleGeometryStamp['bristleTrajectory142']}).bristleTrajectory142
        const half=(stamp.segmentLength??0)*.5
        const cosine=Math.abs(Math.cos(stamp.angle)),sine=Math.abs(Math.sin(stamp.angle))
        const capExtent=(stamp.cosmeticPen ? .5 : stamp.size*sizeMultiplier*.5)
          *(stamp.curveStart||stamp.curveEnd ? cosine+sine : 1)+1
        const rx=cosine*half+capExtent,ry=sine*half+capExtent
        const footprint=nativePoints&&trajectory?bristleNativeAA142Bounds(trajectory):{minX:stamp.x-rx,minY:stamp.y-ry,maxX:stamp.x+rx,maxY:stamp.y+ry}
        bounds.minX=Math.min(bounds.minX,footprint.minX);bounds.minY=Math.min(bounds.minY,footprint.minY)
        bounds.maxX=Math.max(bounds.maxX,footprint.maxX);bounds.maxY=Math.max(bounds.maxY,footprint.maxY)
      }
      if(isExperimentCellComposite(hairs?.composite)){
        // Krita transfers the extent of the allocated paint-device cells.
        bounds.minX=Math.floor(bounds.minX/64)*64;bounds.minY=Math.floor(bounds.minY/64)*64
        bounds.maxX=Math.ceil(bounds.maxX/64)*64;bounds.maxY=Math.ceil(bounds.maxY/64)*64
      }
      // Recovery may reenter this same Painter, but never with our lease held.
      const tiles=target.resolveForPaint(bounds);current();batch.assertPrepared()
      let request:ReturnType<NonNullable<BrushContext['acquireSprayScratch']>>|undefined,curveRequest:typeof request,curvePath:typeof request,failed=false,drawing=false,failure:unknown
      const backups:{target:AccumulationBuffer;coverage:AccumulationBuffer;targetCopy:NonNullable<typeof request>;coverageCopy:NonNullable<typeof request>}[]=[]
      const backupLeases:NonNullable<typeof request>[]=[]
      let releaseBudget:(()=>void)|undefined
      try{
        if(!this.ctx.acquireSprayScratch)throw Error('Bristle request scratch owner is unavailable')
        if(brush.curveTrace){
          const bytes=tiles.reduce((total,tile)=>total+tile.buffer.width*tile.buffer.height*8,0)
          if(!Number.isSafeInteger(bytes)||bytes>12*1024*1024)throw RangeError('Curve Wash rollback exceeds12MiB')
          const transient=3*Math.min(512,dimensions.w)*Math.min(512,dimensions.h)*4+bytes
          if(!this.ctx.reserveBrushWorkingSet)throw Error('Curve Wash working-set budget unavailable')
          releaseBudget=this.ctx.reserveBrushWorkingSet(transient)
          if(!releaseBudget)throw new CurveWashBudgetBusy()
        }
        request=this.ctx.acquireSprayScratch(Math.min(512,dimensions.w),Math.min(512,dimensions.h));request.assertCurrent();current()
        if(request.buffer.width>512||request.buffer.height>512)throw Error('Bristle Wash lease exceeds512')
        if(nativeRequest){
          curveRequest=this.ctx.acquireSprayScratch(request.buffer.width,request.buffer.height)
          curveRequest.assertCurrent()
          this.bristleRequests!.prepareDimensions(request.buffer.width,request.buffer.height,nativePoints)
        }
        if(brush.curveTrace){curveRequest=this.ctx.acquireSprayScratch(request.buffer.width,request.buffer.height);curvePath=this.ctx.acquireSprayScratch(request.buffer.width,request.buffer.height);curveRequest.assertCurrent();curvePath.assertCurrent()}
        if(brush.curveTrace){
          for(const tile of tiles){
            const entry=scratch.getOrCreate(tile.buffer),w=tile.buffer.width,h=tile.buffer.height
            const targetCopy=this.ctx.acquireSprayScratch(w,h);backupLeases.push(targetCopy)
            const coverageCopy=this.ctx.acquireSprayScratch(w,h);backupLeases.push(coverageCopy)
            targetCopy.assertCurrent();coverageCopy.assertCurrent()
            tile.buffer.copyRegionInto(targetCopy.buffer,0,0,0,0,w,h)
            entry.coverage.copyRegionInto(coverageCopy.buffer,0,0,0,0,w,h)
            backups.push({target:tile.buffer,coverage:entry.coverage,targetCopy,coverageCopy})
          }
        }
        const opacity=clamp(digitalBrushCeiling(brush,dab.pressure,pressure.opacity)*(stamps[0].opacityScale??1))
        const step=directRequest?undefined:advanceWashOpacity(working.washOpacity??={average:0,maximum:0},opacity)
        const placed=stamps.map(stamp=>({...stamp,radius:stamp.cosmeticPen ? .5 : stamp.size*sizeMultiplier*.5,flow:stamp.flowScale,ceiling:1,pressure:dab.pressure}))
        if(!brush.curveTrace)commit()
        for(const tile of tiles){
          const entry=scratch.getOrCreate(tile.buffer),previous=scratch.brushCeiling(tile.buffer)
          for(const region of sprayWashRegions(bounds,tile,request.buffer.width,request.buffer.height)){
            current();request.assertCurrent();batch.assertPrepared();if(brush.curveTrace){drawing=true;curveRequest!.assertCurrent();curvePath!.assertCurrent();request.buffer.clear();batch.paintCurves(placed,request.buffer,curveRequest!.buffer,curvePath!.buffer,region.originX,region.originY,brush.curveTrace.cap==='square')}else if(nativeRequest){
              curveRequest!.assertCurrent()
              request.buffer.clear()
              this.bristleRequests!.paint(placed,request.buffer,curveRequest!.buffer,region.originX,region.originY,ink?{antialias:hairs.antialias,compositing:hairs.compositing}:undefined,nativePoints,brush.version===144)
            }else batch.paintRequest(placed,request.buffer,region.originX,region.originY,brush.sketch?.antialias??hairs?.antialias??true,hairs?!hairs.compositing:false,hairs?8192:4097)
            const bottom=tile.buffer.height-region.y-region.height
            if(directRequest){
              tile.buffer.copyRegionInto(previous,region.x,bottom,region.x,bottom,region.width,region.height)
              request.buffer.copyRegionInto(entry.coverage,0,request.buffer.height-region.height,region.x,bottom,region.width,region.height)
              const patch={minX:region.originX,minY:region.originY,maxX:region.originX+region.width,maxY:region.originY+region.height}
              this.presentStrokeTile(tile,patch,previous,entry.coverage,previous,brush,state.opacity,0,secondaryState,direct194?program194:undefined,opacity*state.opacity,state.seed)
            }else{
              entry.coverage.copyRegionInto(previous,region.x,bottom,region.x,bottom,region.width,region.height)
              kernel!.transfer(request.buffer,previous,entry.coverage,region,opacity,step!.average,brush.sketch||ink||hairs?.hairRgb?undefined:color)
            }
          }
          if(!directRequest)this.presentStrokeTile(tile,bounds,entry.original,entry.coverage,previous,brush,state.opacity,0,secondaryState,undefined,undefined,state.seed)
        }
        target.markContentPainted(bounds)
        if(brush.curveTrace)commit()
      }catch(error){
        if(brush.curveTrace&&drawing){
          try{for(const backup of backups){backup.targetCopy.assertCurrent();backup.coverageCopy.assertCurrent();const w=backup.target.width,h=backup.target.height;backup.targetCopy.buffer.copyRegionInto(backup.target,0,0,0,0,w,h);backup.coverageCopy.buffer.copyRegionInto(backup.coverage,0,0,0,0,w,h)}target.markContentPainted(bounds)}
          catch{if(state.curveWashPending)state.curveWashPending.poisoned=true}
        }
        failed=true;failure=error
      }
      finally{for(const lease of [...backupLeases.reverse(),curvePath,curveRequest,request])try{lease?.release()}catch(error){if(!failed){failed=true;failure=error}};try{if(releaseBudget){releaseBudget();this.ctx.canonicalResourcesReleased?.()}}catch(error){if(!failed){failed=true;failure=error}}}
      if(failed)throw failure
    }
  }
  assertBristleSoakPrepared139(brush:BrushDescriptor):void {
    if(!hasBristleSoak139Scope(brush)||brush.bristle?.version!==2||!this.bristleRequests)throw Error('Bristle Soak scope/prewarm unavailable')
    this.bristleRequests.assertInkPrepared(brush.bristle.ink,!brush.bristle.antialias&&!brush.bristle.compositing,true)
  }

 private placeClonePrecision(brush: BrushDescriptor, stamp: BehaviorStamp & { radius: number }, state: BrushBehaviorState) {
  const { precision, mirror } = brush.behavior!
  if (!precision) return undefined
  const frame = pixelPrecisionAllocation(stamp, {
   sourceRect: brush.tip.imageSampling?.sourceRect ?? precision.bitmapSize,
   spikes: brush.tip.autoShape?.spikes,
   mirrorX: mirror?.horizontal && stamp.flipX < 0,
   mirrorY: mirror?.vertical && stamp.flipY < 0,
  })
  const cache = applyPixelPrecision(stamp, precision, brush.tip.aspect, state.pixelPrecisionDab, { frame })
  state.pixelPrecisionDab = cache
  return {
   rect: { minX: frame.x, minY: frame.y, maxX: frame.x + cache.width, maxY: frame.y + cache.height },
   hotspot: frame.hotspot,
  }
 }

 private paintHealing152Requests(target:BrushTarget,dabs:readonly Dab[],preset:PencilPreset,brush:BrushDescriptor,pressure:BrushPressureSettings,color:[number,number,number],scratch:BehaviorScratch,finish:boolean,endpoint:(Dab&{baseSize:number})|undefined,execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime):void{
  assertBrushSourceInputs(brush,dabs,endpoint,execution);assertBrushExecutionContext(brush,execution);if(scratch.brushBehavior)assertSameBrushExecutionContext(scratch.brushBehavior.execution,execution)
  if(!this.healingPass||!this.ctx.acquireSprayScratch||!this.ctx.reserveCanonicalBeginSource)throw Error('Healing152 resources unavailable')
  let accepted=0
  for(const dab of dabs){
   const prior=scratch.brushBehavior,base=prior?structuredClone(prior):beginBrushBehavior(dab,execution),probe=structuredClone(base),stamps=behaviorStampsForDab(brush,dab,probe,color)
   let full:BrushBounds|undefined
   let precise: ReturnType<BrushBehaviorPainter['placeClonePrecision']> = undefined
   for (const stamp of stamps) {
    const radius = stamp.size * preset.sizeMultiplier * .5
    if (radius <= 0) continue
    if (brush.behavior?.precision && radius < .25) continue
    precise = brush.behavior?.precision ? this.placeClonePrecision(brush, { ...stamp, radius }, probe) : undefined
    const box = precise?.rect ?? brushFootprintBounds(stamp.x, stamp.y, radius, stamp.aspect, stamp.angle)
    if (box) full = unionBounds(full, box)
   }
   if(!full){scratch.brushBehavior=probe;accepted++;continue}
   // Full logical mask allocation, NEVER tileclip or alpha nonzero ROI.
   const rect={minX:Math.floor(full.minX),minY:Math.floor(full.minY),maxX:Math.ceil(full.maxX),maxY:Math.ceil(full.maxY)},source=scratch.canonicalSource!
   try{if(!planCloneHealing152(rect)){scratch.brushBehavior=probe;accepted++;continue}}catch(error){if(error instanceof RangeError)throw new CanonicalBeginBlocked({kind:'notReady',reason:'resource',retryKey:source.binding.prefixKey+':healing-geometry',detail:'geometry'},accepted);throw error}
   const cloneSource = execution!.brushSource!.clone!, follows = brush.clone!.moveSourcePoint
   const offset = precise ? preciseCloneSourceOffset(precise.rect, precise.hotspot, cloneSource, follows)
    : brush.cloneSourceOrigin ? nativeCloneSourceOffset(full, cloneSource, follows) : cloneSourceOffset152(rect, dab, cloneSource, follows)
   const tiles=target.resolveForPaint(rect);source.assertCurrent();if(scratch.brushBehavior!==prior)throw Error('Healing gesture changed during recovery')
   let staged=base
   const destinations:Array<{tile:ReturnType<BrushTarget['resolveForPaint']>[number];mask:AccumulationBuffer}>=[]
   const proxy=new Proxy(scratch,{get:(target,key)=>key==='brushBehavior'?staged:typeof Reflect.get(target,key)==='function'?Reflect.get(target,key).bind(target):Reflect.get(target,key),set:(target,key,value)=>{if(key==='brushBehavior'){staged=value;return true}return Reflect.set(target,key,value)}})
   const erase=usesNativeCloneErase(brush)
   const result=this.healingPass.withHealedPatch(source,rect,offset,(w,h)=>this.ctx.acquireSprayScratch!(w,h),bytes=>this.ctx.reserveCanonicalBeginSource!(runtime.binding,bytes),(patch)=>{
    this.paint(target,[dab],preset,brush,pressure,color,proxy,finish&&accepted===dabs.length-1,finish?endpoint:undefined,execution,erase,runtime,undefined,{tiles,destinations})
    if(brush.cloneSourceOrigin){
     const mergeCells=isExperimentCellComposite(brush.cloneSourceOrigin.composite)
     for(const {tile,mask} of destinations){
      source.assertCurrent()
      const original=scratch.getOrCreate(tile.buffer).original
      const temporary=scratch.brushCeiling(tile.buffer)
      const previous=scratch.brushCeilingCopy(tile.buffer)
      this.clonePass!.paintPreparedCopy(tile,rect,mask,patch,{x:rect.minX-tile.originX,y:rect.minY-tile.originY},
       {original,temporary,previous,present:mergeCells ? false : brush.cloneSourceOrigin.composite
         ? bounds=>this.presentStrokeTile(tile,bounds,original,temporary,temporary,brush,staged.opacity,0,undefined,undefined,staged.opacity,staged.seed)
         : undefined},staged.opacity,erase)
     }
     if(mergeCells&&destinations.length)this.presentCloneCells(target,rect,scratch,brush,staged.opacity,staged.seed)
    }else{
     this.healingPass!.compositePreparedPatch(source,patch,rect,destinations,1)
    }
   },new Set(tiles.map(t=>t.buffer.texture)))
   if(result.kind==='notReady')throw new CanonicalBeginBlocked(result,accepted)
   scratch.brushBehavior=staged;this.bindings.set(scratch,{target,preset,brush,pressure,color,execution,effectiveErase:erase,runtime});target.markContentPainted(rect);accepted++
  }
 }
  paint(target: BrushTarget, dabs: Dab[], preset: PencilPreset, brush: BrushDescriptor, pressure: BrushPressureSettings, color: [
    number,
    number,
    number
  ], scratch: BehaviorScratch, finish = false, endpoint?:Dab & {baseSize:number}, execution?:BrushExecutionContext,effectiveErase = !!brush.behavior?.erase,runtime?:CanonicalBeginRuntime,filterRequest?:{noiseSeeds?:number[];dissolveSeed?:number;state:FilterSmudge147State;request:FilterSmudge147Request;tiles:ReturnType<BrushTarget['resolveForPaint']>;gihFrames?:ReturnType<typeof prepareVariableGih>},healingRequest?:{tiles:ReturnType<BrushTarget['resolveForPaint']>;destinations:Array<{tile:ReturnType<BrushTarget['resolveForPaint']>[number];mask:AccumulationBuffer}>},maskResourceRoot190?:BrushDescriptor,privateParticle212Stage=false, generatorSecondaryInput264?:readonly Dab[],maskTextureErase?:boolean): void {
    const textureWash171=!usesNativePixelMaterials(brush)&&assertTextureLightnessWash171Scope(brush)
    if(textureWash171&&effectiveErase)throw Error('Texture Lightness Wash171 erase is outside scope')
    const wideParticle=brush.version===272||!!brush.particle&&(brush.particle.count*brush.particle.iterations>16384||Math.min(brush.particle.gravity,brush.particle.scaleX,brush.particle.scaleY)<0)
    if(wideParticle&&!privateParticle212Stage){
      if(!hasParticleWideScope(brush)||!(target instanceof TiledLayerBuffer)||!(scratch instanceof RibbonStrokeScratch)||effectiveErase!==!!brush.behavior?.erase||execution?.maskRole190&&execution.maskRole190.stationary195?.family!=='particle')throw Error('Invalid wide Particle scope')
      assertBrushSourceInputs(brush,dabs,endpoint,execution);assertBrushExecutionContext(brush,execution)
      this.paintWideParticle(target,dabs,preset,brush,pressure,color,scratch,execution)
      return
    }
    if(generatorSecondaryInput264 && !brush.tip.generatorSize && !brush.behavior?.dual?.brush.tip.generatorSize)throw Error('Generator secondary input requires generator scope')
    if(brush.version===260&&effectiveErase)throw Error('Master mask260 erase override is not supported')
    if((brush.version===258||brush.markerComposite)&&(!hasRoundMarker258Scope(brush,brush.version===195)||effectiveErase!==!!brush.behavior?.erase||execution?.maskRole190))throw Error('Invalid Round Marker258 scope')
    if(brush.version===267)prepareLoadedHatchingTextureWash267(brush)
    if(brush.version===265)prepareLoadedHatchingMask265(brush,effectiveErase)
    if(capturesThinPixelGeometry(brush))assertBrushSourceInputs(brush,dabs,endpoint,execution)
    if ((brush.version === 282 || isPixelBinaryMode(brush.behavior?.rendering?.blendMode)) &&
        (!hasPixelBinaryScope(brush) || effectiveErase)) throw Error('Invalid Pixel Binary scope')
    if ((brush.version === 268 || isPixelModuloMode(brush.behavior?.rendering?.blendMode)) &&
        (!hasPixelModuloScope(brush) || effectiveErase)) throw Error('Invalid Pixel Modulo scope')
    if((brush.version===254||['hsyTint','hsyLuminize','hsyIncreaseSaturation','hsyDecreaseSaturation','hsyIncreaseLuminosity','hsyDecreaseLuminosity'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelHsy254Scope(brush)||effectiveErase))throw Error('Invalid PixelHsy254 scope')
    if((brush.version===253||['hslColor','hslHue','hslSaturation','hslIncreaseSaturation','hslDecreaseSaturation','hslLightness','hslIncreaseLightness','hslDecreaseLightness'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelHsl253Scope(brush)||effectiveErase))throw Error('Invalid PixelHsl253 scope')
    if((brush.version===252||['hsiColor','hsiHue','hsiSaturation','hsiIncreaseSaturation','hsiDecreaseSaturation','hsiIntensity','hsiIncreaseIntensity','hsiDecreaseIntensity'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelHsi252Scope(brush)||effectiveErase))throw Error('Invalid PixelHsi252 scope')
    if((brush.version===251||['hsvColor','hsvHue','hsvSaturation','hsvIncreaseSaturation','hsvDecreaseSaturation','hsvValue','hsvIncreaseValue','hsvDecreaseValue'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelHsv251Scope(brush)||effectiveErase))throw Error('Invalid PixelHsv251 scope')
    if((brush.version===250||['easyDodge','easyBurn'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelEasy250Scope(brush)||effectiveErase))throw Error('Invalid PixelEasy250 scope')
    if((brush.version===247||['pNormA','pNormB'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelPNorm247Scope(brush)||effectiveErase))throw Error('Invalid PixelPNorm247 scope')
    if((brush.version===249||['softLightPhotoshop','softLightIFS','softLightPegtop','shadeIFS','fogDarkenIFS','flatLight','superLight','tintIFS','fogLightenIFS','luminositySAI'].includes(brush.behavior?.rendering?.blendMode??''))&&!(brush.behavior?.rendering?.blendMode==='softLightPhotoshop'&&hasDyna210Scope(brush))&&(!hasPixelSoftVariants249Scope(brush)||effectiveErase))throw Error('Invalid PixelSoftVariants249 scope')
    if((brush.version===248||['kritaHardMixSofter','lambertLighting','lambertLightingGamma22','pixelGreater','pixelDestinationIn','pixelDestinationAtop','pixelIn','pixelOut','pixelBumpmap','pixelAlphaDarken','pixelMarker','pixelBehind','pixelCopyRed','pixelCopyGreen','pixelCopyBlue','pixelCombineNormal','pixelTangentNormalMap','pixelCopy','hardOverlay','penumbraA','penumbraB','penumbraC','penumbraD'].includes(brush.behavior?.rendering?.blendMode??''))&&(effectiveErase||!(brush.behavior?.rendering?.blendMode==='pixelBehind'&&hasDyna210Scope(brush)||hasPixelPenumbra248Scope(brush))))throw Error('Invalid PixelPenumbra248 scope')
    if((brush.version===246||['interpolation','interpolation2x'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelInterpolation246Scope(brush)||effectiveErase))throw Error('Invalid PixelInterpolation246 scope')
    if((brush.version===245||['glow','reflect','heat','freeze','glowHeat','heatGlow','reflectFreeze','freezeReflect','heatGlowFreezeReflectHybrid'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelQuadratic245Scope(brush)||effectiveErase))throw Error('Invalid PixelQuadratic245 scope')
    if((brush.version===243||['gammaDark','gammaLight','gammaIllumination'].includes(brush.behavior?.rendering?.blendMode??''))&&(!hasPixelGamma243Scope(brush)||effectiveErase))throw Error('Invalid PixelGamma243 scope')
    if((brush.version===242||brush.behavior?.rendering?.blendMode==='parallel')&&(effectiveErase||!(hasDyna210Scope(brush)||hasPixelParallel242Scope(brush))))throw Error('Invalid PixelParallel242 scope')
    if((brush.version===241||brush.behavior?.rendering?.blendMode==='geometricMean')&&(!hasPixelGeometricMean241Scope(brush)||effectiveErase))throw Error('Invalid PixelGeometricMean241 scope')
    if((brush.version===240||brush.behavior?.rendering?.blendMode==='arcTangent')&&(!hasPixelArcTangent240Scope(brush)||effectiveErase))throw Error('Invalid PixelArcTangent240 scope')
    if((brush.version===239||brush.behavior?.rendering?.blendMode==='additiveSubtractive')&&(!hasPixelAdditiveSubtractive239Scope(brush)||effectiveErase))throw Error('Invalid PixelAdditiveSubtractive239 scope')
    if((brush.version===238||brush.behavior?.rendering?.blendMode==='negation')&&(!hasPixelNegation238Scope(brush)||effectiveErase))throw Error('Invalid PixelNegation238 scope')
    if((brush.version===237||['grainMerge','grainExtract'].includes(brush.behavior?.rendering?.blendMode??''))&&(effectiveErase||!(hasDyna210Scope(brush)||hasPixelGrain237Scope(brush))))throw Error('Invalid PixelGrain237 scope')
    if((brush.version===236||brush.behavior?.rendering?.blendMode==='allanon')&&(!hasPixelAllanon236Scope(brush,true)||effectiveErase))throw Error('Invalid PixelAllanon236 scope')
    if((brush.version===233||brush.version===277)&&(!hasPixelThin233Scope(brush)||effectiveErase))throw Error('Invalid Pixel233 scope')
    if((brush.version===210||brush.dyna)&&!hasDyna210Scope(brush))throw Error('Invalid DynaDraw210 scope')
    if(execution?.maskRole190?.hatching265Snapshot&&execution.maskRole190.role==='child'){
      if(!maskResourceRoot190)throw Error('Missing Hatching mask265 owner')
      assertHatching265BoundChild(maskResourceRoot190,brush,execution)
    }
    if(brush.version===260&&execution?.maskRole190?.role==='child'){
      if(!maskResourceRoot190)throw Error('Missing master mask260 owner')
      assertMaster260BoundChild(maskResourceRoot190,brush,execution)
    }
    execution=mask190RootExecution(brush,execution)
    const mask190=mask190Role(brush,execution)!==undefined
    if ((brush.version === 211 || brush.tip.alphaThreshold?.alignment)
      && !(brush.version === 190 && mask190)
      && !hasPixelAlignment211Scope(brush)) throw Error('Invalid Pixel outline alignment scope')
    if(mask190){if(execution!.maskRole190!.role==='primary')maskResourceRoot190=brush;else if(!maskResourceRoot190||maskResourceRoot190.id!==execution!.maskRole190!.rootId||maskResourceRoot190.behavior?.dual?.brush.id!==brush.id)throw Error('Missing validated whole Mask190 resource owner')}
    if(mask190&&brush.version===190&&maskResourceRoot190)assertWideRandomMask190(maskResourceRoot190)
    assertRecordedPen188Inputs(brush,dabs,endpoint,mask190)
    if(brush.version===232&&(!hasParticleErase232Scope(brush)||!effectiveErase))throw Error('Invalid Particle Erase232 scope')
    if(!mask190)assertAnimatedAlphaChild184Ready(brush,effectiveErase)
    const textureWash180=!usesNativePixelMaterials(brush)&&assertTextureGradientWash180Scope(brush)
    if(textureWash180&&effectiveErase)throw Error('Texture Gradient Wash180 erase is outside scope')
    if(textureWash180){assertBrushExecutionContext(brush,execution);assertTextureGradientWash180Planes(brush)}
    if(textureWash171)assertTextureLightnessWash171Planes(brush)
    if(brush.curveTrace&&brush.behavior?.timing){if(!(mask190&&execution!.maskRole190!.stationary195?.family==='curve')&&!(brush.version===195&&brush.behavior.timing.version===2)&&!hasCurveHostTimer167Scope(brush)&&!hasCurveWash227Scope(brush)||effectiveErase&&!hasCurveWash227Scope(brush)&&!(brush.version===195&&brush.behavior.erase===true&&brush.behavior.rendering?.accumulation==='directOver'))throw Error('Invalid Curve host timer167 scope');assertBrushSourceInputs(brush,dabs,endpoint,execution);assertBrushExecutionContext(brush,execution)}
    if(!mask190&&assertPixelAlphaDual170Scope(brush)&&effectiveErase)throw Error('Pixel alpha dual170 erase is outside scope')
    if(!mask190&&assertPixelAlphaDual168Scope(brush)&&effectiveErase)throw Error('Pixel alpha dual168 erase is outside scope')
    const canvasPattern=brush.experiment?.fill!==undefined
    if(canvasPattern&&(!hasExperimentCurrentPattern158Scope(brush)||effectiveErase&&((brush.version!==292&&brush.version!==195)||brush.behavior?.erase!==true)))throw Error('Invalid Experiment Pattern158 scope')
    if(!usesNativeSketchSpray(brush)&&brush.sketch?.maskSignal!==undefined&&((!hasSketchImageAlpha162Scope(brush)&&!hasSketchProcedural173Scope(brush)&&!hasSketchGih174Scope(brush)&&!hasSketchPressureGih181Scope(brush)&&!hasSketchAngularGih182Scope(brush))||effectiveErase))throw Error('Invalid Sketch162 alpha selector scope')
    if(brush.sketch && brush.behavior?.timing){
      const nativeTimedSketch = mask190 && execution?.maskRole190?.stationary195?.family === 'sketch'
      if(!nativeTimedSketch && (!hasSketchTimer161Scope(brush) || effectiveErase))throw Error('Invalid Sketch timer161 scope')
      assertBrushSourceInputs(brush,dabs,endpoint,execution)
      assertBrushExecutionContext(brush,execution)
    }
    if(brush.particle&&brush.behavior?.timing){
      const nativeClock=mask190&&execution?.maskRole190?.stationary195?.family==='particle'
      if(!nativeClock&&!hasParticleTimer157Scope(brush)||effectiveErase&&(!nativeClock||brush.behavior.erase!==true))throw Error('Invalid Particle timer157 scope')
      assertBrushSourceInputs(brush,dabs,endpoint,execution)
      assertBrushExecutionContext(brush,execution)
    }
    if(brush.deform&&brush.behavior?.timing)throw Error('Deform timer160 requires the ordinary SmudgePainter path')
    const gradientWash=!brush.tangentNormal&&!usesNativeSketchSpray(brush)&&usesPixelOriginalRgba(brush)&&!!brush.tip.color&&'gradient'in brush.tip.color&&brush.behavior?.rendering?.accumulation==='alphaDarken'
    if(gradientWash&&!mask190&&(!hasPixelGradientWash138Scope(brush)||effectiveErase))throw Error('Invalid Pixel Gradient Wash138 scope')
    if(brush.bristle?.version===2&&brush.bristle.soak&&effectiveErase)throw Error('Bristle Soak139 erase override is not supported')
    const spray146=brush.spray?.color.sourcePolicy!==undefined
    if(spray146){
      const source=scratch.canonicalSource
      if(!(usesNativeSketchSpray(brush)||hasSpraySource146Scope(brush))||!usesNativeSketchSpray(brush)&&effectiveErase||runtime?.capability!=='spray146'||!source||source.capability!=='spray146'||source.target!==target||canonicalBeginBindingKey(source.binding)!==canonicalBeginBindingKey(runtime.binding))throw Error('Spray146 requires its prepared canonical BEGIN source')
      source.assertCurrent();if(!this.sprayRequestPainter)throw Error('Spray146 source pipeline is not prepared');this.sprayRequestPainter.assertSourcePrepared()
    }
    const filter147=!!brush.filter&&'smudgeMode'in brush.filter
    const filterSource=filter147?scratch.canonicalSource:undefined
    if(filter147&&((!(usesNativeFilterMask(brush)&&mask190)&&!hasFilterSmudge147Scope(brush))||effectiveErase||runtime?.capability!=='filterSmudge147'||!filterSource||filterSource.capability!=='filterSmudge147'||filterSource.target!==target||canonicalBeginBindingKey(filterSource.binding)!==canonicalBeginBindingKey(runtime.binding)))throw Error('Filter147 requires its prepared canonical BEGIN source')
    if(hasSketchAngularGih182Scope(brush))assertBrushSourceInputs(brush,dabs,endpoint,execution)
    if(scratch.brushBehavior?.particleWideIdentity!==undefined)throw Error('Invalid wide Particle scope')
    const savedGeneratorSignature=scratch.autoGeneratorSignature ?? scratch.brushBehavior?.autoGeneratorSignature
    if(scratch.autoGeneratorSignature!==undefined && scratch.brushBehavior?.autoGeneratorSignature!==undefined && scratch.autoGeneratorSignature!==scratch.brushBehavior.autoGeneratorSignature)throw Error('Auto-generator stroke binding mismatch')
    const autoGeneratorSignature=autoGeneratorBinding(brush,savedGeneratorSignature,!!scratch.brushBehavior || savedGeneratorSignature!==undefined)
    const savedHatchingSignature=scratch.brushBehavior?.hatchingWash263Signature
    let hatchingSignature:string|undefined
    if(brush.version===265||brush.version===263||brush.version===266||brush.version===267||brush.version===195&&brush.hatching&&brush.behavior?.rendering?.accumulation==='alphaDarken'||savedHatchingSignature!==undefined){
      const timed=hasHatchingTimedWash195Scope(brush)
      if(!(brush.version===265||hasHatchingOpaqueWash263Scope(brush)||hasHatchingNoisyWash266Candidate(brush)||hasHatchingTextureWash267Candidate(brush)||timed)||(brush.version===195?effectiveErase:brush.version!==267&&effectiveErase!==!!brush.behavior?.erase)||execution?.maskRole190&&(brush.version===265?mask190Role(brush,execution)!=='primary':!timed||mask190Role(brush,execution)!=='primary'||execution.maskRole190.childId!==''))throw Error('Invalid Hatching opaque Wash263 scope')
      if(scratch.brushBehavior&&!savedHatchingSignature)throw Error('Hatching opaque Wash263 stroke identity changed')
      hatchingSignature=hatchingWash263Binding(brush,effectiveErase,savedHatchingSignature)
    }
    const imageEraseBinding=this.bindings.get(scratch)
    const savedImageEraseSignature=scratch.brushBehavior?.imageErase262Signature
    let imageEraseSignature:string|undefined
    if(brush.version===262||isTimedImageStampErase(brush)||savedImageEraseSignature!==undefined||imageEraseBinding?.imageEraseSignature!==undefined){
      if(scratch.brushBehavior&&!savedImageEraseSignature)throw Error('IMAGESTAMP erase262 stroke identity changed')
      if(scratch.brushBehavior&&imageEraseBinding?.imageEraseSignature!==undefined&&imageEraseBinding.imageEraseSignature!==savedImageEraseSignature)throw Error('IMAGESTAMP erase262 binding mismatch')
      imageEraseSignature=imageStampErase262Binding(brush,effectiveErase,savedImageEraseSignature)
    }
    const markerBinding=this.bindings.get(scratch)
    if((brush.version===258||brush.markerComposite||markerBinding?.markerSignature!==undefined)&&scratch.brushBehavior&&(!markerBinding||markerBinding.markerSignature!==marker258Signature(brush)))throw Error('Round Marker258 stroke identity changed')
    const healing=brush.clone?.healing!==undefined
    const indirectClone=!!brush.cloneSourceOrigin
    const cloneMergeCells=isExperimentCellComposite(brush.cloneSourceOrigin?.composite)
    const cloneErase=effectiveErase&&usesNativeCloneErase(brush)
    if(brush.version===294&&!cloneErase)throw Error('Invalid Clone erase scope')
    if(healing){const source=scratch.canonicalSource;if(!hasCloneHealing152Scope(brush)||effectiveErase&&!cloneErase||runtime?.capability!=='cloneHealing152'||!source||source.capability!=='cloneHealing152'||source.target!==target||canonicalBeginBindingKey(source.binding)!==canonicalBeginBindingKey(runtime.binding))throw Error('Healing152 requires prepared canonical BEGIN');source.assertCurrent();if(!this.healingPass)throw Error('Healing152 not prepared');this.healingPass.assertPrepared();if(!healingRequest){this.paintHealing152Requests(target,dabs,preset,brush,pressure,color,scratch,finish,endpoint,execution,runtime);return}}
    const sprayRectangleNoise155=hasSprayRectangleNoise155Scope(brush)
    if(brush.spray&&brush.version===155&&(!sprayRectangleNoise155||effectiveErase))throw Error('Invalid Spray rectangle noise155 scope')
    const clone149=!healing&&!!brush.clone&&(brush.clone.source!==undefined||brush.clone.sourcePolicy!==undefined||brush.clone.localSourcePolicy!==undefined||brush.cloneSourceOrigin?.sourceLayerPolicy!==undefined)
    if(clone149){
      const source=scratch.canonicalSource
      if(!(hasCloneProjection149Scope(brush)||hasCloneResetBeginScope(brush)||brush.cloneSourceOrigin?.sourceLayerPolicy)||effectiveErase&&!cloneErase||runtime?.capability!=='cloneProjection149'||!source||source.capability!=='cloneProjection149'||source.target!==target||canonicalBeginBindingKey(source.binding)!==canonicalBeginBindingKey(runtime.binding))throw Error('Merged Clone149 requires its prepared canonical BEGIN source')
      source.assertCurrent();if(!this.clonePass)throw Error('Merged Clone149 program is not prepared');this.clonePass.assertPrepared()
    }

    if(filterSource&&runtime?.capability==='filterSmudge147'){
      filterSource.assertCurrent();this.filterSmudge147?.assertPrepared(brush,usesNativeFilterMask(brush)&&mask190);if(!this.filterSmudge147)throw Error('Filter147 programs not prepared')
      if(!filterRequest){this.paintFilter147Requests(target,dabs,preset,brush,pressure,color,scratch,finish,endpoint,execution,runtime);return}
    }
    if(brush.bristle?.version===2&&brush.bristle.soak){this.assertBristleSoakPrepared139(brush);if(firstBristleLine139(dabs,scratch.brushBehavior?.previous)&&!scratch.brushBehavior?.bristle?.soak)throw Error('Bristle Soak source was not prepared')}
    if(gradientWash&&!brush.texture?.material&&!this.gradientStamp)throw Error('Pixel Gradient Wash138 program was not prepared')
    const tangentWash=!!brush.tangentNormal&&brush.behavior?.rendering?.accumulation==='alphaDarken'
    if(tangentWash&&(!hasTangentNormalWash136Scope(brush)||effectiveErase!==!!brush.behavior?.erase))throw Error('Invalid Tangent Wash136 scope')
    if(tangentWash&&(brush.tip.kind==='bitmap'?!!brush.tip.imageSampling&&!this.imageStamp:!this.proceduralStamp))throw Error('Tangent Wash mask program was not prepared')
    const sketch194=usesNativeSketchSpray(brush)&&!!brush.sketch,sketchWash=sketch194&&brush.behavior?.rendering?.accumulation==='alphaDarken'
    const bristleWash=!!brush.bristle&&brush.behavior?.rendering?.accumulation==='alphaDarken'
    if(bristleWash&&(!hasBristleWash135Scope(brush)||effectiveErase!==!!brush.behavior?.erase))throw Error('Invalid Bristle Wash135 scope')
    const curveWash=!!brush.curveTrace&&brush.behavior?.rendering?.accumulation==='alphaDarken'
    const curveRequestComposite=!!brush.curveTrace&&(!!brush.curveTrace.composite||brush.behavior?.rendering?.blendMode!=='normal')
    const curveRequestPipeline=curveWash||curveRequestComposite
    if(curveWash&&(!hasCurveWash227Scope(brush)||effectiveErase!==!!brush.behavior?.erase))throw Error('Invalid Curve Wash227 scope')
    if(bristleWash||brush.bristle?.composite||sketchWash||curveRequestPipeline){if(!this.requestWash||!this.sketchBatch)throw Error('Bristle Wash pipeline was not prepared');this.requestWash.assertPrepared();this.sketchBatch.assertPrepared()}
    const particleWash=!!brush.particle&&brush.behavior?.rendering?.accumulation==='alphaDarken'
    if(particleWash&&(!(hasParticleWash134Scope(brush)||privateParticle212Stage&&hasParticleMask212Candidate(brush))||effectiveErase!==!!brush.behavior?.erase))throw Error('Invalid Particle Wash134 scope')
    if(particleWash){if(!this.requestWash||!this.sprayBatch)throw Error('Particle Wash pipeline was not prepared');this.requestWash.assertPrepared();this.sprayBatch.assertPrepared()}
    const sprayWash=!!brush.spray&&brush.behavior?.rendering?.accumulation==='alphaDarken'
    if(sprayWash&&(!usesNativeSketchSpray(brush)&&!hasSprayWash133Scope(brush)||!isBrushSpray(brush.spray)||!usesNativeSketchSpray(brush)&&effectiveErase))throw Error('Invalid Spray Wash133 scope')
    if(sprayWash){if(!this.sprayRequestPainter)throw Error('Spray Wash pipeline was not prepared');this.sprayRequestPainter.assertWashPrepared()}
    if((brush.filter?.kind==='gaussian'||brush.filter?.kind==='unsharp')&&(brush.filter.radiusX>16||brush.filter.radiusY>16)&&(effectiveErase||!(mask190&&execution?.maskRole190?.stationary195?.family==='filter')&&!isFilterDescriptor(brush as unknown as Record<string,unknown>)))throw Error('Invalid wide spatial Filter brush scope')
    if(brush.filter?.kind==='posterize'&&!isFilterDescriptor(brush as unknown as Record<string,unknown>))throw Error('Invalid Posterize117 brush scope')
    assertEqualLightnessGih123(brush,mask190)
    assertUnequalLightnessGih124(brush,mask190)
    const extendedComposite=(brush.behavior?.rendering?.pixelComposite==='greater'||brush.behavior?.rendering?.pixelComposite==='dissolve')?this.greaterComposite198:(brush.behavior?.rendering?.blendMode==='hardMixPhotoshop'||brush.behavior?.rendering?.blendMode==='kritaHardMix'||brush.behavior?.rendering?.blendMode==='allanon'||brush.behavior?.rendering?.blendMode==='grainMerge'||brush.behavior?.rendering?.blendMode==='grainExtract'||brush.behavior?.rendering?.blendMode==='negation'||brush.behavior?.rendering?.blendMode==='additiveSubtractive'||brush.behavior?.rendering?.blendMode==='arcTangent'||brush.behavior?.rendering?.blendMode==='geometricMean'||brush.behavior?.rendering?.blendMode==='parallel'||brush.behavior?.rendering?.blendMode==='gammaDark'||brush.behavior?.rendering?.blendMode==='gammaLight'||brush.behavior?.rendering?.blendMode==='gammaIllumination'||brush.behavior?.rendering?.blendMode==='glow'||brush.behavior?.rendering?.blendMode==='reflect'||brush.behavior?.rendering?.blendMode==='heat'||brush.behavior?.rendering?.blendMode==='freeze'||brush.behavior?.rendering?.blendMode==='glowHeat'||brush.behavior?.rendering?.blendMode==='heatGlow'||brush.behavior?.rendering?.blendMode==='reflectFreeze'||brush.behavior?.rendering?.blendMode==='freezeReflect'||brush.behavior?.rendering?.blendMode==='heatGlowFreezeReflectHybrid'||brush.behavior?.rendering?.blendMode==='interpolation'||brush.behavior?.rendering?.blendMode==='interpolation2x'||brush.behavior?.rendering?.blendMode==='kritaHardMixSofter'||brush.behavior?.rendering?.blendMode==='lambertLighting'||brush.behavior?.rendering?.blendMode==='lambertLightingGamma22'||brush.behavior?.rendering?.blendMode==='pixelGreater'||brush.behavior?.rendering?.blendMode==='pixelDestinationIn'||brush.behavior?.rendering?.blendMode==='pixelDestinationAtop'||brush.behavior?.rendering?.blendMode==='pixelIn'||brush.behavior?.rendering?.blendMode==='pixelOut'||brush.behavior?.rendering?.blendMode==='pixelBumpmap'||brush.behavior?.rendering?.blendMode==='pixelAlphaDarken'||brush.behavior?.rendering?.blendMode==='pixelMarker'||brush.behavior?.rendering?.blendMode==='pixelBehind'||brush.behavior?.rendering?.blendMode==='pixelCopyRed'||brush.behavior?.rendering?.blendMode==='pixelCopyGreen'||brush.behavior?.rendering?.blendMode==='pixelCopyBlue'||brush.behavior?.rendering?.blendMode==='pixelCombineNormal'||brush.behavior?.rendering?.blendMode==='pixelTangentNormalMap'||brush.behavior?.rendering?.blendMode==='pixelCopy'||brush.behavior?.rendering?.blendMode==='hardOverlay'||brush.behavior?.rendering?.blendMode==='penumbraA'||brush.behavior?.rendering?.blendMode==='penumbraB'||brush.behavior?.rendering?.blendMode==='penumbraC'||brush.behavior?.rendering?.blendMode==='penumbraD'||brush.behavior?.rendering?.blendMode==='softLightPhotoshop'||brush.behavior?.rendering?.blendMode==='softLightIFS'||brush.behavior?.rendering?.blendMode==='softLightPegtop'||brush.behavior?.rendering?.blendMode==='shadeIFS'||brush.behavior?.rendering?.blendMode==='fogDarkenIFS'||brush.behavior?.rendering?.blendMode==='flatLight'||brush.behavior?.rendering?.blendMode==='superLight'||brush.behavior?.rendering?.blendMode==='tintIFS'||brush.behavior?.rendering?.blendMode==='fogLightenIFS'||brush.behavior?.rendering?.blendMode==='luminositySAI'||brush.behavior?.rendering?.blendMode==='pNormA'||brush.behavior?.rendering?.blendMode==='pNormB'||brush.behavior?.rendering?.blendMode==='easyDodge'||brush.behavior?.rendering?.blendMode==='easyBurn'||brush.behavior?.rendering?.blendMode==='hsiColor'||brush.behavior?.rendering?.blendMode==='hsiHue'||brush.behavior?.rendering?.blendMode==='hsiSaturation'||brush.behavior?.rendering?.blendMode==='hsiIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsiDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsiIntensity'||brush.behavior?.rendering?.blendMode==='hsiIncreaseIntensity'||brush.behavior?.rendering?.blendMode==='hsiDecreaseIntensity'||isPixelModuloMode(brush.behavior?.rendering?.blendMode)||isPixelBinaryMode(brush.behavior?.rendering?.blendMode)||brush.behavior?.rendering?.blendMode==='hsyTint'||brush.behavior?.rendering?.blendMode==='hsyLuminize'||brush.behavior?.rendering?.blendMode==='hsyIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsyDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsyIncreaseLuminosity'||brush.behavior?.rendering?.blendMode==='hsyDecreaseLuminosity'||brush.behavior?.rendering?.blendMode==='hslColor'||brush.behavior?.rendering?.blendMode==='hslHue'||brush.behavior?.rendering?.blendMode==='hslSaturation'||brush.behavior?.rendering?.blendMode==='hslIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hslDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hslLightness'||brush.behavior?.rendering?.blendMode==='hslIncreaseLightness'||brush.behavior?.rendering?.blendMode==='hslDecreaseLightness'||brush.behavior?.rendering?.blendMode==='hsvColor'||brush.behavior?.rendering?.blendMode==='hsvHue'||brush.behavior?.rendering?.blendMode==='hsvSaturation'||brush.behavior?.rendering?.blendMode==='hsvIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsvDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsvValue'||brush.behavior?.rendering?.blendMode==='hsvIncreaseValue'||brush.behavior?.rendering?.blendMode==='hsvDecreaseValue')?this.extendedComposite:undefined
    if((brush.behavior?.rendering?.pixelComposite==='greater'||brush.behavior?.rendering?.pixelComposite==='dissolve')&&!extendedComposite)throw Error('Greater198 composite is not prepared')
    if((brush.behavior?.rendering?.blendMode==='hardMixPhotoshop'||brush.behavior?.rendering?.blendMode==='kritaHardMix'||brush.behavior?.rendering?.blendMode==='allanon'||brush.behavior?.rendering?.blendMode==='grainMerge'||brush.behavior?.rendering?.blendMode==='grainExtract'||brush.behavior?.rendering?.blendMode==='negation'||brush.behavior?.rendering?.blendMode==='additiveSubtractive'||brush.behavior?.rendering?.blendMode==='arcTangent'||brush.behavior?.rendering?.blendMode==='geometricMean'||brush.behavior?.rendering?.blendMode==='parallel'||brush.behavior?.rendering?.blendMode==='gammaDark'||brush.behavior?.rendering?.blendMode==='gammaLight'||brush.behavior?.rendering?.blendMode==='gammaIllumination'||brush.behavior?.rendering?.blendMode==='glow'||brush.behavior?.rendering?.blendMode==='reflect'||brush.behavior?.rendering?.blendMode==='heat'||brush.behavior?.rendering?.blendMode==='freeze'||brush.behavior?.rendering?.blendMode==='glowHeat'||brush.behavior?.rendering?.blendMode==='heatGlow'||brush.behavior?.rendering?.blendMode==='reflectFreeze'||brush.behavior?.rendering?.blendMode==='freezeReflect'||brush.behavior?.rendering?.blendMode==='heatGlowFreezeReflectHybrid'||brush.behavior?.rendering?.blendMode==='interpolation'||brush.behavior?.rendering?.blendMode==='interpolation2x'||brush.behavior?.rendering?.blendMode==='kritaHardMixSofter'||brush.behavior?.rendering?.blendMode==='lambertLighting'||brush.behavior?.rendering?.blendMode==='lambertLightingGamma22'||brush.behavior?.rendering?.blendMode==='pixelGreater'||brush.behavior?.rendering?.blendMode==='pixelDestinationIn'||brush.behavior?.rendering?.blendMode==='pixelDestinationAtop'||brush.behavior?.rendering?.blendMode==='pixelIn'||brush.behavior?.rendering?.blendMode==='pixelOut'||brush.behavior?.rendering?.blendMode==='pixelBumpmap'||brush.behavior?.rendering?.blendMode==='pixelAlphaDarken'||brush.behavior?.rendering?.blendMode==='pixelMarker'||brush.behavior?.rendering?.blendMode==='pixelBehind'||brush.behavior?.rendering?.blendMode==='pixelCopyRed'||brush.behavior?.rendering?.blendMode==='pixelCopyGreen'||brush.behavior?.rendering?.blendMode==='pixelCopyBlue'||brush.behavior?.rendering?.blendMode==='pixelCombineNormal'||brush.behavior?.rendering?.blendMode==='pixelTangentNormalMap'||brush.behavior?.rendering?.blendMode==='pixelCopy'||brush.behavior?.rendering?.blendMode==='hardOverlay'||brush.behavior?.rendering?.blendMode==='penumbraA'||brush.behavior?.rendering?.blendMode==='penumbraB'||brush.behavior?.rendering?.blendMode==='penumbraC'||brush.behavior?.rendering?.blendMode==='penumbraD'||brush.behavior?.rendering?.blendMode==='softLightPhotoshop'||brush.behavior?.rendering?.blendMode==='softLightIFS'||brush.behavior?.rendering?.blendMode==='softLightPegtop'||brush.behavior?.rendering?.blendMode==='shadeIFS'||brush.behavior?.rendering?.blendMode==='fogDarkenIFS'||brush.behavior?.rendering?.blendMode==='flatLight'||brush.behavior?.rendering?.blendMode==='superLight'||brush.behavior?.rendering?.blendMode==='tintIFS'||brush.behavior?.rendering?.blendMode==='fogLightenIFS'||brush.behavior?.rendering?.blendMode==='luminositySAI'||brush.behavior?.rendering?.blendMode==='pNormA'||brush.behavior?.rendering?.blendMode==='pNormB'||brush.behavior?.rendering?.blendMode==='easyDodge'||brush.behavior?.rendering?.blendMode==='easyBurn'||brush.behavior?.rendering?.blendMode==='hsiColor'||brush.behavior?.rendering?.blendMode==='hsiHue'||brush.behavior?.rendering?.blendMode==='hsiSaturation'||brush.behavior?.rendering?.blendMode==='hsiIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsiDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsiIntensity'||brush.behavior?.rendering?.blendMode==='hsiIncreaseIntensity'||brush.behavior?.rendering?.blendMode==='hsiDecreaseIntensity'||isPixelModuloMode(brush.behavior?.rendering?.blendMode)||isPixelBinaryMode(brush.behavior?.rendering?.blendMode)||brush.behavior?.rendering?.blendMode==='hsyTint'||brush.behavior?.rendering?.blendMode==='hsyLuminize'||brush.behavior?.rendering?.blendMode==='hsyIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsyDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsyIncreaseLuminosity'||brush.behavior?.rendering?.blendMode==='hsyDecreaseLuminosity'||brush.behavior?.rendering?.blendMode==='hslColor'||brush.behavior?.rendering?.blendMode==='hslHue'||brush.behavior?.rendering?.blendMode==='hslSaturation'||brush.behavior?.rendering?.blendMode==='hslIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hslDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hslLightness'||brush.behavior?.rendering?.blendMode==='hslIncreaseLightness'||brush.behavior?.rendering?.blendMode==='hslDecreaseLightness'||brush.behavior?.rendering?.blendMode==='hsvColor'||brush.behavior?.rendering?.blendMode==='hsvHue'||brush.behavior?.rendering?.blendMode==='hsvSaturation'||brush.behavior?.rendering?.blendMode==='hsvIncreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsvDecreaseSaturation'||brush.behavior?.rendering?.blendMode==='hsvValue'||brush.behavior?.rendering?.blendMode==='hsvIncreaseValue'||brush.behavior?.rendering?.blendMode==='hsvDecreaseValue')&&!extendedComposite)throw Error('Extended composite is not prepared')
    if(!mask190&&brush.behavior?.dual&&usesVariableGih(brush.behavior.dual.brush.tip))throw Error('Variable GIH child is unsupported')
    // Bound expanded populations independently of network/author batch size.
    // Gesture state stays on the same scratch; endpoint/finish belong to the last slice.
    const tangentLine195=(brush.version===195||brush.version===209||brush.version===273)&&!!brush.tangentNormal?.sharpnessChecked
    const directDynaComposite=brush.version===278&&!!brush.dyna&&brush.behavior?.rendering?.accumulation==='directOver'&&brush.behavior.rendering.blendMode!=='normal'
    const requestBatch=directDynaComposite?1:curveRequestPipeline?Infinity:tangentLine195||usesNativeSketchSpray(brush)||brush.particle||brush.clone||brush.experiment?1:4
    if((tangentLine195||brush.clone||brush.filter||brush.spray||brush.sketch||brush.bristle||brush.curveTrace||brush.particle||brush.experiment||brush.dyna) && dabs.length>requestBatch){
      for(let i=0;i<dabs.length;i+=requestBatch){const last=i+requestBatch>=dabs.length;this.paint(target,dabs.slice(i,i+requestBatch),preset,brush,pressure,color,scratch,finish&&last,last?endpoint:undefined,execution,effectiveErase,runtime,undefined,undefined,maskResourceRoot190,privateParticle212Stage,undefined,maskTextureErase)}
      return
    }
    if(brush.bristle?.version===2){if(!this.bristleRequests)throw Error('Bristle ink profile is not prepared');if(brush.bristle.soak)this.bristleRequests.assertInkPrepared(brush.bristle.ink,!brush.bristle.antialias&&!brush.bristle.compositing,true);else this.bristleRequests.assertInkPrepared(brush.bristle.ink,!brush.bristle.antialias&&!brush.bristle.compositing)}
    if(!mask190&&brush.behavior?.dual?.brush.tip.autoNoise)throw Error('Child Auto-mask noise is not supported')
    assertBrushSourceInputs(brush,dabs,endpoint,execution)
    assertBrushExecutionContext(brush,execution)
    // A rejected native marker request must not initialize stroke opacity,
    // random seed or direction from that request. Keep finish processing for
    // an already initialized stroke even when the entire batch is rejected.
    const timedMarker = brush.version===195 && brush.tip.profile?.kind==='circleBand'
    if(timedMarker && brush.tip.profile?.kind==='circleBand' && (brush.markerComposite||brush.tip.profile.sizeDynamics) && dabs.some(dab=>dab.markerSourceSize===undefined))throw Error('Missing authored Round Marker size')
    if(brush.version===258 || timedMarker)dabs=dabs
      .filter(dab=>timedMarker && dab.markerSourceSize===undefined || roundMarker258Admitted(dab.markerSourceSize!,dab.markerSourceScale!))
      .map(dab=>dab.markerSourceSize===undefined?dab:{...dab,size:dab.markerSourceSize*dab.markerSourceScale!})
    // Reject before creating behavior state: the first accepted request owns
    // the seed, opacity and direction, including when batches are split.
    const secondaryInputDabs=generatorSecondaryInput264??dabs
    if(brush.tip.generatorSize)dabs=dabs.filter(autoGeneratorDabAdmitted)
    const filteredGradient=!(usesNativeSketchSpray(brush)&&brush.sketch)&&usesFilteredPixelGradient(brush)
    const maskMaterialRoot=mask190&&execution?.maskRole190?.role==='child'&&brush.texture?.material?maskResourceRoot190:undefined
    const materialVariant=maskMaterialRoot?(brush.texture?.material?.kind==='gradient'?'gradient':true):textureMaterialVariant(brush,usesNativePixelMaterials(brush)&&mask190),textureLightness=materialVariant===true,textureGradient=materialVariant==='gradient'
    if(textureLightness&&!(filteredGradient?this.materialTipGradientStamps.has('lightness'):this.lightnessStamp))throw Error('Texture Lightness108 program was not prepared')
    if(textureGradient&&!(filteredGradient?this.materialTipGradientStamps.has('gradient'):this.textureGradientStamp))throw Error('Texture Gradient111 program was not prepared')
    // Sketch173 line width is already in world pixels; tip aspect only sizes its selector.
    const placedSizeMultiplier=brush.dyna||usesNativeSketchSpray(brush)&&brush.sketch||brush.sketch?.maskSignal==='procedural-standard-v1'?1:preset.sizeMultiplier
    const nativePlan194=usesNativeSketchSpray(brush)?(()=>{const old=scratch.brushNative;if(old instanceof NativeTipPlan194){old.assertCurrent(brush);return old}const plan=new NativeTipPlan194(brush,execution);if(isRegisteredBrushDescriptor(brush))scratch.brushNative=plan;return plan})():undefined
    const gihFrames=filterRequest?.gihFrames??(usesNativeSketchSpray(brush)?nativePlan194?.spray?.frames:usesVariableGih(brush.tip)?prepareVariableGih(brush,mask190):undefined)
    const sketchMask=brush.sketch?.mode==='mask'?(nativePlan194?.sketch??prepareSketchMask(brush,execution)):undefined
    if(brush.sketch?.maskSignal==='procedural-standard-v1'||brush.sketch?.maskSignal==='gih-alpha-v1')for(const dab of dabs)sketchMask!.forDab(dab)
    if(scratch.brushBehavior)assertSameBrushExecutionContext(scratch.brushBehavior.execution,execution)
    const { gl, paper } = this.ctx, behavior = brush.behavior!
    const originalRgba=!(usesNativeSketchSpray(brush)&&brush.sketch)&&usesPixelOriginalRgba(brush)
    if(!mask190&&originalRgba&&brush.behavior?.dual&&(!hasPixelOriginalDual151Scope(brush)||effectiveErase))throw Error('Invalid original RGBA dual151 scope')
    const originalFrames=originalRgba?pixelOriginalRgbaFrames(brush,mask190):undefined
    if(originalRgba)assertPixelOriginalRgba(brush,mask190)
    if(!mask190&&brush.behavior?.dual&&usesPixelOriginalRgba(brush.behavior.dual.brush))throw Error('Pixel original RGBA child is not supported')
    const noise=brush.tip.autoNoise
    if(brush.tip.profile?.kind==='gaussian2D'||brush.tip.profile?.kind==='curveRectangle'||brush.tip.profile?.kind==='curveRectangleSoftness'){
      if(!mask190&&(brush.tip.autoNoise&&(brush.version<(brush.tip.autoShape?296:98)||brush.spray&&!sprayRectangleNoise155)||brush.behavior?.dual||brush.model!=='stamp'))throw Error('New rectangle profiles require an unpaired stamp without noise')
    }
    const noiseSettings=noise&&!(usesNativeSketchSpray(brush)&&brush.sketch)&&(noise.density!==1||noise.randomness!==0)?prepareAutoMaskNoise(noise.density,noise.randomness):undefined
    const noiseConfig=noiseSettings?autoMaskNoiseUniforms(noiseSettings):undefined

    if (!dabs.length && !scratch.brushBehavior && !scratch.brushNative && !(brush.behavior?.dual?.sampling==='independent' && secondaryInputDabs.length))
      return
    const gradientLut=textureGradient||originalRgba&&brush.tip.color&&'gradient' in brush.tip.color?execution?.brushSource?.gradient:undefined
    if(originalRgba&&brush.tip.color&&'gradient' in brush.tip.color&&!gradientLut)throw Error('Pixel gradient map requires a captured palette')
    // Texture material maps the coloured dab, never the ordinary RGBA source.
    const tipGradientLut=originalRgba&&brush.tip.color&&'gradient' in brush.tip.color?gradientLut:undefined
    const imageResource=(id:TipMaskId,planes:readonly[string,string,string]|undefined)=>({id,grain:false,colorPlanes:planes,packedImage:brush.tip.packedImage,...(filteredGradient?{gradientSource:true as const}:tipGradientLut?{gradientMap:true as const,gradientLut:tipGradientLut}:{})})
    const sourcePattern=brushCapturesColorSourcePattern(brush)
    if(sourcePattern)assertBrushExecutionContext(brush,execution)
    const pattern=canvasPattern||sourcePattern?execution?.brushSource?.pattern:undefined
    const pixelSource=brushPixelColorSource(brush,pattern)
    const maskColorRole=mask190Role(brush,execution)
    const independentColorSource=brush.version===190&&(maskColorRole==='primary'||maskColorRole==='child'&&pixelSource==='totalRandom')
    if(pixelSource&&(brush.hatching||mask190&&!independentColorSource))throw Error('Pixel colour source is outside its closed scope')
    if(canvasPattern){assertBrushExecutionContext(brush,execution);this.sketchBatch?.assertPatternPrepared();if(!this.sketchBatch)throw Error('Pattern programs are not prepared')}
    const leaseGradientLut=mask190&&execution?.maskRole190?.needGradient?execution.brushSource?.gradient:gradientLut
    // Krita's white GrayA painter still reads the outer canvas erase state
    // when it selects a texture variant.
    const releaseTextures = this.leaseTextures(maskResourceRoot190??brush,maskTextureErase??effectiveErase,leaseGradientLut,pattern)
    try {
    const canvasPatternView=pattern?.kind==='rgba'?this.preparedImage(pattern.alpha,pattern.planes):undefined
    canvasPatternView?.assertCurrent()
    const materialPattern=materialVariant?this.preparedTextureLightness(brush,gradientLut,maskTextureErase??effectiveErase,maskMaterialRoot):undefined
    materialPattern?.assertCurrent()
    // The common prepared callback/lease is installed by Spray V2. No lazy
    // RGB upload, alternate cache or foreground fallback is permitted here.
    const originalViews=originalFrames?new Map<string,PixelOriginalRgbaView>():undefined
    if(originalFrames&&originalViews)for(const [frameIndex,frame] of originalFrames.entries()){
      const key=(gihFrames?frameIndex+':':'')+brushTextureResourceKey(imageResource(frame.id,frame.planes))
      if(!originalViews.has(key))originalViews.set(key,capturePixelOriginalRgbaView(this.preparedImage(frame.id,frame.planes,gihFrames?.[frameIndex].maskBounds??brush.tip.maskBounds,tipGradientLut,filteredGradient?'filteredGray-v1':undefined,brush.tip.packedImage),brush.tip.packedImage))
    }
    if(filteredGradient)for(const image of originalViews?.values()??[]){if(!image.palette)throw Error('Filtered gradient palette view is missing');image.palette.assertCurrent()}
    const originalView=(id:TipMaskId|undefined,planes:readonly[string,string,string]|undefined,frameIndex?:number):PixelOriginalRgbaView=>{
      if(!id||!planes)throw Error('Pixel original RGBA frame identity is missing')
      const view=originalViews?.get((gihFrames?frameIndex+':':'')+brushTextureResourceKey(imageResource(id,planes)))
      if(!view)throw Error('Pixel original RGBA frame was not prepared')
      view.assertCurrent();return view
    }
    if(!filter147&&!sprayWash&&!particleWash&&!bristleWash)this.bindings.set(scratch, { target, preset, brush, pressure, color, execution, effectiveErase, runtime, maskResourceRoot190, maskTextureErase, ...(brush.version===258||brush.markerComposite?{markerSignature:marker258Signature(brush)}:{}),...(imageEraseSignature?{imageEraseSignature}:{}) })
    if(brush.mypaint){(this.mypaintPass??=new MyPaintStrokePainter()).paint(target,dabs,brush,color,pressure,scratch,execution,finish,endpoint);return}
    if(!dabs.length&&!scratch.brushBehavior&&brush.tip.generatorSize){
      if(autoGeneratorSignature!==undefined)scratch.autoGeneratorSignature=autoGeneratorSignature
      this.paintIndependentSecondary(target,brush,secondaryInputDabs,preset,pressure,scratch,finish,endpoint,execution,effectiveErase,mask190,maskResourceRoot190)
      return
    }
    const state = scratch.brushBehavior ?? beginBrushBehavior(dabs[0],execution)
    if(brush.version===278&&brush.dyna)state.dynaCanvas=execution!.brushSource!.dynaCanvas!
    if(scratch.generatorRandom264)state.sequentialRandom=scratch.generatorRandom264
    if(imageEraseSignature!==undefined)state.imageErase262Signature=imageEraseSignature
    if(autoGeneratorSignature!==undefined){state.autoGeneratorSignature=autoGeneratorSignature;scratch.autoGeneratorSignature=autoGeneratorSignature}
    if(hatchingSignature!==undefined)state.hatchingWash263Signature=hatchingSignature
    if(bristleWash||brush.bristle?.composite||sketch194){
      if(!(target instanceof TiledLayerBuffer))throw Error('Bristle Wash requires its tiled stroke target')
      // A Sketch/Spray194 Wash root owns an independent secondary mask. The
      // child paints its own tile and the primary composite reads it back.
      const secondary=usesNativeSketchSpray(brush)?this.paintIndependentSecondary(target,brush,secondaryInputDabs,preset,pressure,scratch,finish,endpoint,execution,effectiveErase,mask190,maskResourceRoot190):{secondaryDirty:undefined}
      this.paintBristleWash(target,dabs,brush,state,color,scratch,sketch194?1:preset.sizeMultiplier,pressure,()=>{scratch.brushBehavior=state;this.bindings.set(scratch,{target,preset,brush,pressure,color,execution,effectiveErase,runtime})},sketchMask,secondary.secondaryState)
      if(secondary.secondaryDirty&&secondary.secondaryState)this.presentSecondaryDirty(target,secondary.secondaryDirty,brush,state,scratch,secondary.secondaryState)
      return
    }
    if(particleWash){
      if(!(target instanceof TiledLayerBuffer))throw Error('Particle Wash requires its tiled stroke target')
      const secondary=privateParticle212Stage?this.paintIndependentSecondary(target,brush,secondaryInputDabs,preset,pressure,scratch,finish,endpoint,execution,effectiveErase,mask190,maskResourceRoot190):{secondaryDirty:undefined}
      this.paintParticleWash(target,dabs,brush,state,color,scratch,preset.sizeMultiplier,wideParticle,()=>{scratch.brushBehavior=state;this.bindings.set(scratch,{target,preset,brush,pressure,color,execution,effectiveErase,runtime})},secondary.secondaryState)
      if(secondary.secondaryDirty&&secondary.secondaryState)this.presentSecondaryDirty(target,secondary.secondaryDirty,brush,state,scratch,secondary.secondaryState)
      return
    }
    if(sprayWash){
      if(!(target instanceof TiledLayerBuffer))throw Error('Spray Wash requires its tiled stroke target')
      const secondary=usesNativeSketchSpray(brush)?this.paintIndependentSecondary(target,brush,secondaryInputDabs,preset,pressure,scratch,finish,endpoint,execution,effectiveErase,mask190,maskResourceRoot190):{secondaryDirty:undefined}
      this.sprayRequestPainter!.paint(target,dabs,brush,state,color,pressure,preset.sizeMultiplier,{
        accepted:()=>{scratch.brushBehavior=state;this.bindings.set(scratch,{target,preset,brush,pressure,color,execution,effectiveErase,runtime})},
        tile:tile=>{const entry=scratch.getOrCreate(tile.buffer);return{coverage:entry.coverage,previous:scratch.brushCeiling(tile.buffer)}},
        present:(tile,bounds)=>{const entry=scratch.getOrCreate(tile.buffer);this.presentStrokeTile(tile,bounds,entry.original,entry.coverage,scratch.brushCeiling(tile.buffer),brush,state.opacity,0,secondary.secondaryState)},
      },spray146?scratch.canonicalSource:undefined,undefined,nativePlan194?.spray)
      if(secondary.secondaryDirty&&secondary.secondaryState)this.presentSecondaryDirty(target,secondary.secondaryDirty,brush,state,scratch,secondary.secondaryState)
      return
    }
    scratch.brushBehavior=state
    if(brush.spray&&(usesNativeSketchSpray(brush)||brush.spray.color.sampleInput||brush.spray.color.mixBackground||brush.spray.color.fillBackground)){
      if(!usesNativeSketchSpray(brush)&&effectiveErase||!(target instanceof TiledLayerBuffer)||!this.sprayRequestPainter)throw Error('Spray source pipeline is not prepared for this target')
      this.sprayRequestPainter.paint(target,dabs,brush,state,color,pressure,preset.sizeMultiplier,undefined,spray146?scratch.canonicalSource:undefined,(request,tile,bounds,opacity)=>{const entry=scratch.getOrCreate(tile.buffer),previous=scratch.brushCeiling(tile.buffer);tile.buffer.copyRegionInto(entry.coverage,0,0,0,0,tile.buffer.width,tile.buffer.height);this.presentStrokeTile(tile,bounds,entry.coverage,request,previous,brush,state.opacity,0,undefined,this.nativeComposite194,opacity)},nativePlan194?.spray)
      return
    }

    if(curveRequestPipeline){
      if(!(target instanceof TiledLayerBuffer))throw Error('Curve Wash requires its tiled stroke target')
      const key=JSON.stringify({dabs,finish}),trace=state.curveTrace??={points:[],ordinal:0}
      if(state.curveWashPending){if(state.curveWashPending.poisoned){if(this.ctx.recoverCurveWash?.(target,'rollback'))return;throw Error('Curve Wash partial draw requires replay from stroke start')}if(state.curveWashPending.key!==key)throw Error('Curve Wash pending input must be retried before accepting another batch')}
      else{
        const input=structuredClone(trace.input??{}),requests=dabs.flatMap(dab=>curveInputRequests(dab,input))
        if(finish)requests.push(...finishCurveInput(input))
        trace.input=input;state.curveWashPending={key,requests,offset:0};scratch.brushBehavior=state
      }
      this.protectTextures(['g:cloud','g:grit'])
      while(state.curveWashPending!.offset<state.curveWashPending!.requests.length){
        const dab=state.curveWashPending!.requests[state.curveWashPending!.offset]
        try{this.paintBristleWash(target,[dab],brush,state,color,scratch,preset.sizeMultiplier,pressure,()=>{state.curveWashPending!.offset++;scratch.brushBehavior=state;this.bindings.set(scratch,{target,preset,brush,pressure,color,execution,effectiveErase,runtime})})}
        catch(error){if(error instanceof CurveWashBudgetBusy&&this.ctx.recoverCurveWash){if(this.ctx.recoverCurveWash(target,'resource')){state.curveWashPending!.poisoned=true;return}}if(state.curveWashPending!.poisoned&&this.ctx.recoverCurveWash?.(target,'rollback'))return;throw error}
      }
      delete state.curveWashPending
      return
    }
    if(brush.curveTrace && brush.curveTrace.version>=2){
      const trace=state.curveTrace??={points:[],ordinal:0},input=trace.input??={}
      dabs=dabs.flatMap(dab=>curveInputRequests(dab,input))
      if(finish)dabs.push(...finishCurveInput(input))
    }
    // One independent secondary mask owner, shared with the Sketch/Spray194
    // Wash branches above. The child paints its own tile; the primary
    // composite reads it back as the secondary coverage.
    const sharedGenerator=!!(scratch.generatorRandom264||brush.tip.generatorSize||behavior.dual?.brush.tip.generatorSize)
    const earlySecondary=sharedGenerator?undefined:this.paintIndependentSecondary(target,brush,secondaryInputDabs,preset,pressure,scratch,finish,endpoint,execution,effectiveErase,mask190,maskResourceRoot190)
    const independent=behavior.dual?.sampling==='independent'?behavior.dual.brush:undefined

    const accumulation=behavior.rendering?.accumulation
    const blendMode=behavior.rendering?.blendMode
    const directParticleComposite = !!brush.particle && accumulation === 'directOver' && (brush.particle.composite !== undefined || blendMode !== 'normal')
    const copyBlend = blendMode === 'pixelCopy'
    const inOutBlend = blendMode === 'pixelIn' || blendMode === 'pixelOut'
    const bumpmapBlend = blendMode === 'pixelBumpmap'
    const rawAlpha=blendMode==='pixelAlphaDarken'||blendMode==='pixelMarker'
    const experimentRawAlpha=brush.experiment?.composite==='pixelAlphaDarken'||brush.experiment?.composite==='pixelMarker'||brush.experiment?.composite==='pixelCopy'||brush.experiment?.composite==='pixelDestinationIn'||brush.experiment?.composite==='pixelDestinationAtop'
    const destinationBlend=blendMode==='pixelDestinationIn'||blendMode==='pixelDestinationAtop'||blendMode==='pixelIn'
    // Krita Build-up composites each dab into the current layer. Wash instead
    // composites the accumulated temporary layer over the stroke's original.
    const directPixelBlend = (brush.version >= 236 && brush.version <= 243) ||
      (brush.version >= 246 && brush.version <= 250)
    const dissolve = behavior.rendering?.pixelComposite === 'dissolve'
    const render = behavior.rendering
    const ordinaryLighten = accumulation === 'directOver' && !effectiveErase &&
      blendMode !== undefined && baseLightenModes.has(blendMode) &&
      hasPixelAllanon236Scope({
        ...brush,
        version: 236,
        behavior: {...behavior, rendering: {...render, blendMode: 'allanon'}},
      })
    const perDabComposite = accumulation === 'directOver' && !directDynaComposite && (directPixelBlend || ordinaryLighten || dissolve || !!brush.hatching?.composite)
    const hatchComposite = brush.hatching?.composite
    const directHatchCopy=accumulation==='directOver'&&hatchComposite==='pixelCopy'&&!effectiveErase
    const directHatchRawAlpha=accumulation==='directOver'&&
      (hatchComposite==='pixelAlphaDarken'||hatchComposite==='pixelMarker')&&!effectiveErase
    const hatchWashUsesCells = hatchComposite === 'pixelCopy' || hatchComposite === 'pixelDestinationIn' ||
      hatchComposite === 'pixelDestinationAtop'
    const destinationWash=accumulation==='alphaDarken'&&(destinationBlend||copyBlend||hatchWashUsesCells)
    // Source ellipse geometry remains on each stamp. Allocation uses native
    // square characteristic axes for spiked generators, independently of Ratio.
    const maskPrecisionRects = (brush.filter || brush.hatching) && behavior.precision ? new WeakMap<BehaviorPlaced, BrushBounds>() : undefined
    const gihPlans=new WeakMap<BehaviorPlaced,ReturnType<typeof variableGihStamp>>()
    const gihPlan=(stamp:BehaviorPlaced)=>{if(!gihFrames)return undefined;let p=gihPlans.get(stamp);if(!p){p=variableGihStamp(brush,gihFrames,stamp);gihPlans.set(stamp,p)}return p}
    const allocationFor=(stamp:BehaviorPlaced)=>brush.tip.autoShape?autoSpikeAllocation(stamp.radius,stamp.aspect,brush.tip.autoShape.spikes):stamp
    const footprintFor=(stamp:BehaviorPlaced,pad:number)=>{
      if (stamp.sketchLine) {
        const [x1,y1,x2,y2] = stamp.sketchLine
        const margin = pad + Math.ceil(stamp.size*.5) + 1
        return {
          minX: Math.floor(Math.min(x1,x2))-margin, minY: Math.floor(Math.min(y1,y2))-margin,
          maxX: Math.floor(Math.max(x1,x2))+1+margin, maxY: Math.floor(Math.max(y1,y2))+1+margin,
        }
      }
      if(hasBristleNativePointCoverage(brush)){const line=(stamp as BehaviorPlaced&{bristleTrajectory142?:{start:readonly[number,number];end:readonly[number,number]}}).bristleTrajectory142;if(!line)throw Error('Missing native AA142 footprint');return bristleNativeAA142Bounds(line,pad)}
      const precise = maskPrecisionRects?.get(stamp)
      if (precise) return precise
      const selected=gihPlan(stamp);if(selected)return {minX:selected.x-pad,minY:selected.y-pad,maxX:selected.x+selected.width+pad,maxY:selected.y+selected.height+pad}
      const allocation=allocationFor(stamp)
      return brushFootprintBounds(stamp.x,stamp.y,allocation.radius,allocation.aspect,stamp.angle,pad)
    }
    const expandedDestinationBounds = brush.tip.kind === 'procedural' &&
      (blendMode === 'pixelDestinationIn' || blendMode === 'pixelDestinationAtop')
    const compositeFootprintFor = (stamp: BehaviorPlaced) => {
      if (!expandedDestinationBounds) return footprintFor(stamp, 0)
      const allocation = allocationFor(stamp)
      // With Destination In/Atop, transparent pixels of a Krita procedural
      // dab affect the destination out to twice its mask's nominal dimensions.
      return brushFootprintBounds(stamp.x, stamp.y, 2 * allocation.radius, allocation.aspect, stamp.angle, 0)
    }
    const copyRectFor=(stamp:BehaviorPlaced,width:number,height:number,originX:number,originY:number)=>{
      const selected=gihPlan(stamp);if(selected)return brushFootprintCopyRect(selected.x+selected.width/2,selected.y+selected.height/2,selected.height/2,selected.width/selected.height,0,originX,originY,width,height)
      const allocation=allocationFor(stamp)
      return brushFootprintCopyRect(stamp.x,stamp.y,allocation.radius,allocation.aspect,stamp.angle,originX,originY,width,height)
    }

    const circleBand = brush.tip.profile?.kind === 'circleBand'
    if (circleBand !== (accumulation === 'maxAlpha')) throw Error('Circle band requires max-alpha accumulation')
    if(accumulation==='alphaDarken'){
      if(state.washColor && color.some((value,index)=>value!==state.washColor![index]))state.washVaryingPigment=true
      state.washColor??=[...color]
    }
    // The fixed-function blend rounds differently on Adreno and Radeon.
    // Small mask errors are amplified by the wet footprint at the edge.
    const constantPigment=!((brush.version===263||brush.version===265||brush.version===266||brush.version===267||brush.version===195&&hasHatchingTimedWash195Scope(brush))&&brush.hatching?.opaqueBackground)&&!((maskMaterialRoot||usesNativePixelMaterials(brush))&&materialVariant)&&!textureWash180&&!textureWash171&&!tangentWash&&!originalRgba&&!state.washVaryingPigment && !brush.tip.material && !behavior.colorAdjustment && !behavior.colorMix && !behavior.colorSource && !['hue','saturation','brightness'].some(key=>behavior.dynamics?.[key as 'hue'] || behavior.modulations?.[key as 'hue'])
    const needsFeedback = !!brush.watercolor || !constantPigment
    const inkMapper=this.bristleInkMapper(brush,state)
    const placed = dabs.flatMap(dab => {
      // WIP: state is still advanced by behaviorStampsForDab below; only the
      // generated coverage is suppressed for an empty auto-generator.
      const emptyAutoGenerator=!!brush.tip.generatorSize&&dab.generatorDiameter===0
      const previous = state.previous
      let flow = brush.flow
      if (brush.flowPer === 'pass' && flow < 1) {
        const diameter = Math.max(dab.size * preset.sizeMultiplier, 0.5)
        const travel = previous ? this.ctx.segmentLength(dab, previous, diameter * 0.5) : diameter * Math.max(brush.spacing, 0.001)
        flow = 1 - Math.pow(1 - flow, Math.min(travel / (diameter * (brush.flowSpan ?? 1)), 1))
      }
      // A secondary wet component contributes optical coverage here. Canvas
      // colour pickup remains the parent mixer's job, rather than a second
      // competing reservoir painting directly into the same layer.
      const wet=brush.model==='mixer' && behavior.wetMix ? wetMixStep(behavior.wetMix,state,dab,previous?Math.hypot(dab.x-previous.x,dab.y-previous.y)/Math.max(.5,dab.size):0,!previous,state):undefined
      if(wet)flow*=wet.strength
      const opacity = digitalBrushCeiling(brush, dab.pressure, pressure.opacity)*(wet?state.charge:1)
      // Only admitted paint dabs enter the native-style opacity history.
      // Geometry/RNG still advance above, but a discarded tiny footprint must
      // not leave a high average behind for the next visible low-opacity dab.
      const emitted=behaviorStampsForDab(brush, dab, state, brush.tangentNormal&&!originalRgba?tangentNormalColor(brush.tangentNormal,dab,execution!.brushSource!.normalRotation!):color,sketchMask?{sketchMask}:undefined)
      // Krita checks the dynamic scale against the generator's minimum 1px
      // allocation, then queues even a transparent zero-diameter mask. Its
      // queued opacity still contributes to subsequent Wash dabs.
      if(emptyAutoGenerator) {
        if(accumulation==='alphaDarken')for(const st of emitted)
          advanceWashOpacity(state.washOpacity??={average:0,maximum:0},clamp(opacity*st.opacityScale))
        // The queued transparent native dab affects Wash history once but has
        // no coverage. Do not let an allocation-sized stamp reach rendering.
        return []
      }
      if(brush.bristle?.version===1){
        // The bristle producer returns fresh wrappers, never pending/state-owned stamps.
        // Compact only this invocation's array and place its wrappers without cloning each hair.
        let count=0
        for(const st of emitted){
          if(!(brush.curveTrace?.version===3||brush.version===258||timedMarker&&dab.markerSourceSize!==undefined||brush.tip.aspect>16||gihFrames||brush.behavior?.sequentialRandom||usesNativeFilterMask(brush) ? st.size>0 : st.size*placedSizeMultiplier*.5>=.25))continue
          const ceiling=usesNativeSketchSpray(brush)?1:clamp(opacity*st.opacityScale*(accumulation==='directOver' ? state.opacity : 1))
          const wash=accumulation==='alphaDarken' ? advanceWashOpacity(state.washOpacity??=( {average:0,maximum:0} ),ceiling) : undefined
          const placed=st as BehaviorPlaced
          if(circleBand){placed.aspect=1;placed.angle=0}
          placed.radius=st.size*placedSizeMultiplier*.5
          placed.flow=flow*st.flowScale
          placed.ceiling=ceiling
          placed.pressure=dab.pressure
          if(wash){placed.washAverage=wash.average;placed.washFeedback=!wash.canBlend || needsFeedback}
          emitted[count++]=placed
        }
        emitted.length=count
        return emitted as BehaviorPlaced[]
      }
      return emitted.map(inkMapper).filter(st=>brush.filter && behavior.precision
        ? st.size * placedSizeMultiplier * .5 >= (usesNativeFilterMask(brush) ? .005 : .25)
        : brush.curveTrace?.version===3||brush.version===258||timedMarker&&dab.markerSourceSize!==undefined||brush.tip.aspect>16||gihFrames||brush.behavior?.sequentialRandom||usesNativeFilterMask(brush) ? st.size>0 : st.size*placedSizeMultiplier*.5>=.25).map(st => {
        // Native BuildUp OVER consumes the operation opacity per dab. Keeping
        // it for the final composite instead imposes a whole-stroke ceiling.
        let ceiling=usesNativeSketchSpray(brush)||brush.particle?.composite?1:clamp(opacity*st.opacityScale*(accumulation==='directOver' && !indirectClone && !experimentRawAlpha ? state.opacity : 1))
        let placedFlow=flow*st.flowScale
        let wash
        if(brush.tangentNormal?.alphaDarken){
          const painter=state.tangentWashPainter??={flow:1,average:1,averageAliasesOpacity:true}
          // paintAt restores opacityF after the blit. ParameterInfo.lastOpacity
          // can point to that same scalar, or to an independent running average.
          if(st.segmentLength!==undefined){
            ceiling=1
            placedFlow=painter.flow
            wash={average:painter.averageAliasesOpacity?1:painter.average,canBlend:false}
          }else{
            const incoming=Math.fround(ceiling)
            const previousAverage=painter.averageAliasesOpacity?incoming:painter.average
            painter.averageAliasesOpacity=previousAverage<incoming
            painter.average=painter.averageAliasesOpacity?incoming:Math.fround(.1*incoming+.9*previousAverage)
            painter.flow=Math.fround(placedFlow)
            wash={average:painter.average,canBlend:false}
          }
        }else if(accumulation==='alphaDarken'||rawAlpha&&perDabComposite||directHatchRawAlpha){
          wash=advanceWashOpacity(state.washOpacity??={average:0,maximum:0},ceiling)
        }
        const alignment=brush.tip.alphaThreshold?.alignment
        const aligned = alignment ? alignPixelMask(st.x, st.y, st.size * placedSizeMultiplier, st.angle,
          brushAlphaThresholdValue(brush.tip.alphaThreshold, st.sharpnessScale), alignment, st.aspect) : undefined
        if (aligned) {
          // Krita recalculates the placement from the original cursor on mirrored axes.
          if (behavior.mirror?.horizontal && st.flipX < 0) aligned.x = st.x
          if (behavior.mirror?.vertical && st.flipY < 0) aligned.y = st.y
        }
        return {...st,...(aligned??{}),...(circleBand ? {aspect:1,angle:0} : {}),radius:st.cosmeticPen ? .5 : (brush.version===195||brush.version===209||brush.version===273)&&brush.tangentNormal&&st.segmentLength!==undefined?.5:st.size*placedSizeMultiplier*.5,flow:emptyAutoGenerator?0:placedFlow,ceiling:emptyAutoGenerator?0:ceiling,pressure:dab.pressure,
          ...(wash ? {washAverage:wash.average,washFeedback:!wash.canBlend || needsFeedback} : {})}
      })
    })
    const precision = behavior.precision
    const clonePrecision = precision && brush.clone
      ? new WeakMap<BehaviorPlaced, NonNullable<ReturnType<BrushBehaviorPainter['placeClonePrecision']>>>() : undefined
    if (precision && !pixelSource) for (const stamp of placed) {
      if (tangentLine195 && stamp.segmentLength !== undefined) continue
      if (clonePrecision) {
        const placement = this.placeClonePrecision(brush, stamp, state)
        if (placement) clonePrecision.set(stamp, placement)
        continue
      }
      const frame = gihFrames ? variableGihStamp(brush, gihFrames, stamp) : undefined
      const geometry = {
        frame,
        spikes: brush.tip.autoShape?.spikes,
        sourceRect: brush.tip.imageSampling?.sourceRect ?? precision.bitmapSize,
        mirrorX: behavior.mirror?.horizontal && stamp.flipX < 0,
        mirrorY: behavior.mirror?.vertical && stamp.flipY < 0,
      }
      if (maskPrecisionRects) {
        const placement = placeMaskPrecision(stamp, precision, brush.tip.aspect, state.pixelPrecisionDab, geometry)
        state.pixelPrecisionDab = placement.cache
        maskPrecisionRects.set(stamp, placement.rect)
      } else {
        state.pixelPrecisionDab = applyPixelPrecision(stamp, precision, brush.tip.aspect, state.pixelPrecisionDab, geometry)
      }
    }
    if(sharedGenerator)scratch.generatorRandom264=state.sequentialRandom
    // Reflect after spacing, pressure, randomization and precision. Both tips
    // enter one coverage history, including pending taper and wet pigment.
    const incoming = scratch.stampMirror ? mirrorStamps(placed, scratch.stampMirror) : placed
    const {secondaryState,secondaryDirty}=earlySecondary??this.paintIndependentSecondary(target,brush,secondaryInputDabs,preset,pressure,scratch,finish,endpoint,execution,effectiveErase,mask190,maskResourceRoot190)
    if(sharedGenerator)state.sequentialRandom=scratch.generatorRandom264
    // Prepare once per admitted placed dab, before tile traversal. The same
    // stroke state survives operation chunks; a new scratch starts a new disc.
    const circleClips = new Map<BehaviorPlaced, CircleDifference>()
    if (circleBand) {
      let previous = state.previousCoverageCircle
      for (const stamp of incoming) {
        const current = { x: stamp.x, y: stamp.y, radius: stamp.radius }
        circleClips.set(stamp, prepareCircleDifference(previous, current))
        previous = current
      }
      if (previous) state.previousCoverageCircle = previous
    }
    const all = [...(state.pending ?? []), ...incoming]
    const tail = splitBrushTail(all, state.distance, behavior.taper?.end ?? 0, finish, behavior.taper?.size, behavior.taper?.opacity)
    state.pending = tail.pending
    const stamps = [...tail.ready, ...tail.preview]
    // Prepare only small immutable geometry metadata, once per actual stamp.
    // Do this before framebuffer/texture effects; never derive an origin from a tile.
    const noiseGrids=noiseSettings?new WeakMap<BehaviorPlaced,AutoMaskNoiseGrid>():undefined
    if(noiseGrids)for(const stamp of stamps){
      if(stamp.autoNoiseKey===undefined)throw Error('Auto-mask noise stamp has no captured identity')
      const rx=Math.fround(Math.fround(stamp.radius)*Math.fround(stamp.aspect)),ry=Math.fround(stamp.radius)
      noiseGrids.set(stamp,prepareAutoMaskNoiseGrid(stamp.x,stamp.y,rx,ry,!!brush.tip.autoShape,stamp.flipX as 1|-1,stamp.flipY as 1|-1))
    }

    const rectangleUniforms=brush.tip.profile?.kind==='gaussian2D'&&brush.tip.profile.shape==='rectangle'?new WeakMap<BehaviorPlaced,ReturnType<typeof gaussianRectangleUniforms>>():undefined
    if(rectangleUniforms&&brush.tip.profile?.kind==='gaussian2D')for(const stamp of stamps){
      const rx=Math.fround(Math.fround(stamp.radius)*Math.fround(stamp.aspect)),ry=Math.fround(stamp.radius)
      rectangleUniforms.set(stamp,gaussianRectangleUniforms(prepareGaussianRectangle(rx,ry,brush.tip.profile.horizontalFade,brush.tip.profile.verticalFade,brush.tip.profile.antialias)))
    }
    const oldPreview = this.previewBounds.get(state)
    if (!stamps.length && !secondaryDirty && !oldPreview)
      return
    const edge = (behavior.rendering?.burntEdges || brush.wet?.feather) ? scratch.noteBrushEdgePx(clamp((dabs[0]?.size ?? state.previous?.size ?? 1) * preset.sizeMultiplier * 0.06, 1.5, 14)) : 0
    let dirty: BrushBounds | undefined = oldPreview
    let nextPreview: BrushBounds | undefined
    // When the two tips are far apart, don't allocate or composite the
    // intervening tiles. Overlap and preview restoration still use one pass.
    const axis = !oldPreview && !secondaryDirty && !tail.preview.length ? scratch.stampMirror : undefined
    let low: BrushBounds | undefined, high: BrushBounds | undefined
    for (const s of all) {
      const footprint=footprintFor(s,edge+1)
      if (!footprint) continue
      dirty=unionBounds(dirty,footprint)
      if (axis) {
        if ((axis.vertical ? s.x : s.y) < axis.position) low = unionBounds(low, footprint)
        else high = unionBounds(high, footprint)
      }
    }
    for (const s of tail.preview) {
      const footprint=footprintFor(s,edge+1)
      if(footprint) nextPreview=unionBounds(nextPreview,footprint)
    }
    if (nextPreview) this.previewBounds.set(state,nextPreview)
    else this.previewBounds.delete(state)
    if(secondaryDirty) dirty=unionBounds(dirty,secondaryDirty)
    if(!dirty)return
    // Only current changes are dirty. Historical primary coverage remains in
    // scratch and the output tile; it does not require recompositing.
    let bounds = {minX:Math.floor(dirty.minX),minY:Math.floor(dirty.minY),maxX:Math.ceil(dirty.maxX),maxY:Math.ceil(dirty.maxY)}
    if(directParticleComposite&&particleUsesDeviceExtent(brush)&&all.length){
      bounds=particleDeviceExtent(particlePointBounds(all))
    }
    if(brush.version===278&&state.dynaCanvas){
      bounds.minX=Math.max(0,bounds.minX)
      bounds.minY=Math.max(0,bounds.minY)
      bounds.maxX=Math.min(state.dynaCanvas.width,bounds.maxX)
      bounds.maxY=Math.min(state.dynaCanvas.height,bounds.maxY)
      if(bounds.maxX<=bounds.minX||bounds.maxY<=bounds.minY)return
    }
    const secondary = independent ? undefined : behavior.dual?.brush
    // Threshold settings are stroke-stable, so they are bound once here: the
    // stamp target binds the static values and the per-dab pass below scales
    // the same pair by the dab sharpness.
    const threshold=brush.tip.alphaThreshold, dualThreshold=secondary?.tip.alphaThreshold
    const primaryTextureId=textureEraseId(brush.texture,maskTextureErase??effectiveErase),secondaryTextureId=textureEraseId(secondary?.texture,effectiveErase)
    const primaryPatternSide=compactStampPatternSide(brush.texture,primaryTextureId)
    const secondaryPatternSide=compactStampPatternSide(secondary?.texture,secondaryTextureId)
    const protect=(tip?:TipMaskId,grain?:BrushTextureId,dual?:TipMaskId,dualGrain?:BrushTextureId,grid?:boolean,dualGrid?:boolean,gray?:string,dualGray?:string,mainImage?:NativeImageResource,dualImage?:NativeImageResource,planes?:readonly[string,string,string]):void=>{
      const colorPlanes=planes??originalFrames?.[0].planes
      if(originalRgba&&tip&&!colorPlanes)throw Error('Missing protected RGB frame')
      this.protectTextures([
      'g:cloud','g:grit',
      ...((filteredGradient||textureGradient)&&brush.tip.mask?[brushTextureResourceKey({id:brush.tip.mask,grain:false,gradientPalette:true,gradientLut})]:[]),
      ...(tip&&originalRgba ? [brushTextureResourceKey(imageResource(tip,colorPlanes))] : tip && (!brush.tip.imageSampling || mainImage) ? [brushTextureResourceKey({...brushTipResource(tip,gray,brush.tip),nativeImage:mainImage})] : []),
      ...(dual && (!secondary?.tip.imageSampling || dualImage) ? [brushTextureResourceKey({...brushTipResource(dual,dualGray,secondary?.tip),nativeImage:dualImage})] : []),
      ...(grain ? [brushTextureResourceKey({id:grain,grain:true,discrete:grid?true:undefined,compactPatternSide:primaryPatternSide,patternAlpha:(maskTextureErase??effectiveErase)&&brush.texture?.eraseId?brush.texture.material?.eraseAlpha:brush.texture?.material?.alpha,patternSize:brush.texture?.patternSize})] : []),
      ...(dualGrain ? [brushTextureResourceKey({id:dualGrain,grain:true,discrete:dualGrid?true:undefined,compactPatternSide:secondaryPatternSide})] : []),
    ])}
    const effects=!!maskMaterialRoot||brushUsesStampEffects(brush)
    const curveProfiles = effects || !!brush.tip.autoShape || !!secondary?.tip.autoShape || brush.tip.profile?.kind === 'radialCurve' || brush.tip.profile?.kind === 'radialCurveSoftness' || secondary?.tip.profile?.kind === 'radialCurve' || secondary?.tip.profile?.kind === 'radialCurveSoftness'
    const integerImages = curveProfiles || !!brush.tip.imageSampling || !!secondary?.tip.imageSampling
    const animated = !!brush.spray?.particle.image || !!brush.tip.animation || !!secondary?.tip.animation || integerImages
    protect(stamps[0]?.mask ?? brushTipSamplerId(brush.tip),primaryTextureId,stamps[0]?.dualMask ?? brushTipSamplerId(secondary?.tip),secondaryTextureId,!!(brush.texture?.application||brush.texture?.material),!!secondary?.texture?.application,stamps[0]?.gray ?? brush.tip.material?.gray,stamps[0]?.dualGray ?? secondary?.tip.material?.gray,undefined,undefined,stamps[0]?.colorPlanes)
    const procedural = !!brush.hatching || brush.tip.kind === 'procedural' || secondary?.tip.kind === 'procedural' || integerImages
    if(pixelSource&&circleBand)throw Error('Pixel colour source is outside its closed scope')
    const selected = pixelSource?this.colorSourceStamp(procedural,integerImages,curveProfiles,effects,filteredGradient ? 'gradient' : brush.tip.material?.kind):brush.hatching?this.hatchingProgram(brush.version===204||brush.version===222||brush.version===275||brush.version===265||brush.version===266||brush.version===267||!!brush.tip.animation?.geometry):circleBand ? this.circleProgram() : this.stampFor(procedural, integerImages, curveProfiles,effects,filteredGradient,materialVariant)
    const mainView = !animated && brushTipSamplerId(brush.tip) ? this.tipView(brushTipSamplerId(brush.tip)!,brush.tip.material?.gray,brush.tip) : {texture:paper.texture,mode:0}
    const mask=mainView.texture
    const texture = brush.texture ? materialPattern?.texture??this.grain(primaryTextureId!,!!brush.texture.application,primaryPatternSide) : paper.texture
    const dualView = !animated && brushTipSamplerId(secondary?.tip) ? this.tipView(brushTipSamplerId(secondary?.tip)!,secondary?.tip.material?.gray,secondary?.tip) : {texture:paper.texture,mode:0}
    const dualMask=dualView.texture
    const dualTexture = secondary?.texture ? this.grain(secondaryTextureId!,!!secondary.texture.application,secondaryPatternSide) : paper.texture
    const dualPeriod = Math.max(0.5, secondary?.texture?.periodPx ?? 1)
    const g = behavior.grain
    const period = Math.max(0.5, (brush.texture?.periodPx ?? 1) * (g ? 0.1 + g.zoom * 1.9 : 1))
    const wrap = (v: number): number => ((v % period) + period) % period
    // Copy for Round Marker is limited to its disjoint circle bands.
    // Krita Wash merges each allocated cell of the temporary dab device.
    let sparseRegions:Map<AccumulationBuffer,{tile:PaintTarget;regions:Map<string,BrushBounds>}>|undefined
    const sparseRects=new Map<string,BrushBounds>()
    if(brush.markerComposite==='copy'){
      for(const difference of circleClips.values())for(const rect of markerCopyRegions(difference)){
        sparseRects.set([rect.minX,rect.minY,rect.maxX,rect.maxY].join(','),rect)
      }
    }else if(destinationWash){
      const cell=64
      for(const stamp of tail.ready){
        const footprint=compositeFootprintFor(stamp)
        if(!footprint)continue
        for(let y=Math.floor(footprint.minY/cell)*cell;y<footprint.maxY;y+=cell){
          for(let x=Math.floor(footprint.minX/cell)*cell;x<footprint.maxX;x+=cell){
            sparseRects.set([x,y].join(','),{minX:x,minY:y,maxX:x+cell,maxY:y+cell})
          }
        }
      }
    }
    const separate = axis && low && high && !destinationWash && !brush.markerComposite && !perDabComposite &&
      (axis.vertical ? Math.ceil(low.maxX) < Math.floor(high.minX) : Math.ceil(low.maxY) < Math.floor(high.minY))
    if (separate && low && high) {
      for (const rect of [low, high]) sparseRects.set(String(sparseRects.size), {
        minX: Math.floor(rect.minX), minY: Math.floor(rect.minY),
        maxX: Math.ceil(rect.maxX), maxY: Math.ceil(rect.maxY),
      })
    }
    if(brush.markerComposite==='copy'||destinationWash||separate){
      sparseRegions=new Map()
      for(const rect of sparseRects.values())for(const tile of target.resolveForPaint(rect)){
        let entry=sparseRegions.get(tile.buffer)
        if(!entry){entry={tile,regions:new Map()};sparseRegions.set(tile.buffer,entry)}
        const patch={minX:Math.max(rect.minX,tile.originX),minY:Math.max(rect.minY,tile.originY),
          maxX:Math.min(rect.maxX,tile.originX+tile.buffer.width),maxY:Math.min(rect.maxY,tile.originY+tile.buffer.height)}
        if(patch.minX<patch.maxX&&patch.minY<patch.maxY)entry.regions.set([patch.minX,patch.minY,patch.maxX,patch.maxY].join(','),patch)
      }
    }
    const perDabTiles=new Map<AccumulationBuffer,{tile:PaintTarget;dabs:{stamp:BehaviorPlaced;patch:BrushBounds;seed:number}[]}>()
    if(perDabComposite){
      const perDabDissolve=dissolve||brush.hatching?.composite==='dissolve'
      for(const stamp of tail.ready){
        const seed = perDabDissolve ? state.seed + (state.dissolveDabOrdinal ?? 0) : 0
        if(perDabDissolve)state.dissolveDabOrdinal=(state.dissolveDabOrdinal ?? 0)+1
        const footprint=compositeFootprintFor(stamp)
        if(!footprint)continue
        const rect={minX:Math.floor(footprint.minX),minY:Math.floor(footprint.minY),maxX:Math.ceil(footprint.maxX),maxY:Math.ceil(footprint.maxY)}
        for(const tile of target.resolveForPaint(rect)){
          const patch={minX:Math.max(rect.minX,tile.originX),minY:Math.max(rect.minY,tile.originY),
            maxX:Math.min(rect.maxX,tile.originX+tile.buffer.width),maxY:Math.min(rect.maxY,tile.originY+tile.buffer.height)}
          if(patch.minX>=patch.maxX||patch.minY>=patch.maxY)continue
          let entry=perDabTiles.get(tile.buffer)
          if(!entry){entry={tile,dabs:[]};perDabTiles.set(tile.buffer,entry)}
          entry.dabs.push({stamp,patch,seed})
        }
      }
    }
    const experimentRects=tail.ready.at(-1)?.polygon?.washRects
    if(experimentRects){
      // Write the dirty rectangles into the temporary stroke, then composite
      // complete allocated cells, where transparent source also affects pixels.
      const cellsByTile=new Map<AccumulationBuffer,{tile:PaintTarget;cells:{dirty:BrushBounds;cell:BrushBounds}[]}>()
      for(const dirty of experimentRects){
        const x=Math.floor(dirty.minX/64)*64,y=Math.floor(dirty.minY/64)*64
        const cell={minX:x,minY:y,maxX:x+64,maxY:y+64}
        for(const tile of target.resolveForPaint(cell)){
          let entry=cellsByTile.get(tile.buffer)
          if(!entry)cellsByTile.set(tile.buffer,entry={tile,cells:[]})
          entry.cells.push({dirty,cell})
        }
      }
      for(const {tile,cells} of cellsByTile.values()){
        const {original,coverage}=scratch.getOrCreate(tile.buffer)
        const request=scratch.brushCeiling(tile.buffer)
        const mask=scratch.brushCeilingCopy(tile.buffer)
        const batch=this.sketchBatch??=new SketchLineBatch(gl,this.sharedLineStaging())
        batch.paintPolygon(tail.ready,request,mask,tile.originX,tile.originY,this.polygonBatch??=new PolygonFillBatch(gl),pattern?{pattern,view:canvasPatternView}:undefined)
        for(const {dirty,cell} of cells){
          const rect=boundsCopyRect(dirty,tile)
          if(rect){
            gl.activeTexture(gl.TEXTURE7)
            request.copyRegionInto(coverage,rect.x,rect.y,rect.x,rect.y,rect.width,rect.height)
          }
          this.presentStrokeTile(tile,cell,original,coverage,mask,brush,state.opacity,0,undefined,undefined,state.opacity)
          target.markContentPainted(cell)
        }
      }
      return
    }
    const tiles=perDabComposite?Array.from(perDabTiles.values(),e=>e.tile):sparseRegions?Array.from(sparseRegions.values(),e=>e.tile):healingRequest?.tiles??filterRequest?.tiles??target.resolveForPaint(bounds)
    for (const tile of tiles) {
      let original = scratch.getOrCreate(tile.buffer).original
      let coverage = scratch.getOrCreate(tile.buffer).coverage
      let ceiling = scratch.brushCeiling(tile.buffer)
      if(brush.clone||usesNativeSketchSpray(brush)&&accumulation==='directOver')coverage.clear()
      if(usesNativeSketchSpray(brush)&&accumulation==='directOver'){tile.buffer.copyRegionInto(ceiling,0,0,0,0,tile.buffer.width,tile.buffer.height);original=ceiling}
      const u = selected.uniforms
      const tipBounds = brush.tip.packedImage ? packedTipBounds(brush.tip.packedImage) : brush.tip.maskBounds
      const dualBounds = secondary?.tip.packedImage ? packedTipBounds(secondary.tip.packedImage) : secondary?.tip.maskBounds
      const bindStampTarget=()=>{
        coverage.beginDraw()
        gl.useProgram(selected.program)
        if(brush.hatching)gl.uniform1f(u.u_hatchFixedMaskPass,0)
        if(effects){gl.uniform1f(u.u_originalRgbaTip,originalRgba?1:0);gl.uniform4f(u.u_gihFrame,0,0,0,1)}
        if((effects||brush.version===204||brush.version===265||brush.version===266||brush.version===267)&&!noiseSettings){
          gl.uniform4f(u.u_autoNoiseConfig,65535,0,0,0)
          gl.uniform4f(u.u_autoNoiseKey,0,0,0,0)
          gl.uniform4f(u.u_autoNoiseGridX,0,0,0,0)
          gl.uniform4f(u.u_autoNoiseGridY,0,0,0,0)
        }
        if(materialVariant)gl.uniform1f(u.u_textureMaterial,1)
        if(materialPattern){materialPattern.assertCurrent();if([coverage.texture,original.texture,tile.buffer.texture,ceiling.texture].includes(materialPattern.texture))throw Error('Lightness pattern sampler aliases its paint target')}
        if(textureGradient){const palette=materialPattern?.palette;if(!palette)throw Error('Texture gradient palette view is missing');palette.assertCurrent();if([coverage.texture,original.texture,tile.buffer.texture,ceiling.texture,materialPattern?.texture].includes(palette.texture))throw Error('Texture gradient palette sampler aliases its paint target');gl.activeTexture(gl.TEXTURE0+6);gl.bindTexture(gl.TEXTURE_2D,palette.texture);gl.uniform1i(u.u_gradientPalette,6)}
        const primaryApplication=brushTextureApplication(brush.texture,state.seed,tile.originX,tile.originY,0,primaryPatternSide)
        const secondaryApplication=brushTextureApplication(secondary?.texture,state.seed,tile.originX,tile.originY,1,secondaryPatternSide)
        gl.uniform4f(u.u_textureApplication,...primaryApplication.application);gl.uniform4f(u.u_textureMapping,...primaryApplication.mapping)
        gl.uniform4f(u.u_dualTextureApplication,...secondaryApplication.application);gl.uniform4f(u.u_dualTextureMapping,...secondaryApplication.mapping)
        gl.uniform2f(u.u_resolution, coverage.width, coverage.height)
        const world = paper.worldSize()
        gl.uniform2f(u.u_paperTexSize, world.w, world.h)
        gl.uniform2f(u.u_paperScale, paper.scale, paper.scale)
        gl.uniform2f(u.u_paperOrigin, tile.originX, -tile.originY || 0)
        for (const [unit, tex, name] of [[0, paper.texture, 'u_paperHeightMap'], [1, animated ? paper.texture : mask, 'u_tip'], [2, texture, 'u_texture'], [3, animated ? paper.texture : dualMask, 'u_dual'], [4, dualTexture, 'u_dualTexture'], [5, paper.texture, 'u_previousCeiling']] as const) {
          gl.activeTexture(gl.TEXTURE0 + unit)
          gl.bindTexture(gl.TEXTURE_2D, tex)
          gl.uniform1i(u[name], unit)
        }
        if(filteredGradient&&!pixelSource){gl.activeTexture(gl.TEXTURE0+6);gl.bindTexture(gl.TEXTURE_2D,paper.texture);gl.uniform1i(u.u_gradientPalette,6)}
        gl.uniform3f(u.u_alphaThreshold,threshold?.value ?? 0,threshold?.softness ?? 0,threshold ? 1 : 0)
        gl.uniform3f(u.u_dualAlphaThreshold,dualThreshold?.value ?? 0,dualThreshold?.softness ?? 0,dualThreshold ? 1 : 0)
        gl.uniform4f(u.u_tipBounds,tipBounds?.x ?? 0,tipBounds?.y ?? 0,tipBounds?.width ?? 1,tipBounds?.height ?? 1)
        gl.uniform4f(u.u_dualBounds,dualBounds?.x ?? 0,dualBounds?.y ?? 0,dualBounds?.width ?? 1,dualBounds?.height ?? 1)
        gl.uniform1f(u.u_tipPacking,mainView.mode);gl.uniform1f(u.u_dualTipPacking,dualView.mode)
        gl.uniform1f(u.u_lightnessMaterial,brush.tip.material ? 1 : 0)
        gl.uniform1f(u.u_lightnessStrength,brush.tip.material?.strength ?? 1)
        gl.uniform1f(u.u_dualLightnessMaterial,secondary?.tip.material ? 1 : 0)
        gl.uniform1f(u.u_tipKind, brush.tip.profile ? 2 : brush.tip.kind === 'bitmap' ? 1 : 0)
        gl.uniform2f(u.u_tipProfile,brush.tip.profile?.kind === 'gaussian' ? brush.tip.profile.fade : .5,brush.tip.profile?.antialias ? 1 : 0)
        gl.uniform2f(u.u_dualProfile,secondary?.tip.profile?.kind === 'gaussian' ? secondary.tip.profile.fade : .5,secondary?.tip.profile?.antialias ? 1 : 0)
        gl.uniform1f(u.u_wickCap,4)
        if(curveProfiles){
          gl.uniform2f(u.u_autoSpikes,brush.tip.autoShape?.spikes??2,secondary?.tip.autoShape?.spikes??2)
          gl.uniform4f(u.u_tipSoftnessBasis,...brushTipSoftnessBasisUniforms(brush.tip))
          gl.uniform4f(u.u_dualSoftnessBasis,...brushTipSoftnessBasisUniforms(secondary?.tip))
          gl.uniform1f(u.u_tipSoftness,1)
          gl.uniform1f(u.u_dualSoftness,1)
        }
        if ((procedural||brush.hatching) && !circleBand) {
          gl.uniform4f(u.u_tipProcedural, ...brushTipProfileUniforms(brush.tip))
          gl.uniform4f(u.u_dualProcedural, ...brushTipProfileUniforms(secondary?.tip))
        }
        gl.uniform1f(u.u_wickPx,brush.tip.profile || secondary?.tip.profile ? 1 : 0)
        gl.uniform1f(u.u_hardness, brush.tip.hardness)
        gl.uniform1f(u.u_aaPx, 1)
        gl.uniform1f(u.u_paper, brush.paperInteraction)
        gl.uniform1f(u.u_texPeriod, period)
        gl.uniform2f(u.u_texOrigin, wrap(tile.originX), wrap(tile.originY))
        if(pixelSource){
          const view=pixelSource==='totalRandom'?undefined:canvasPatternView
          if(pixelSource!=='totalRandom'&&(!view||pattern?.kind!=='rgba'))throw Error('Pattern colour source view is missing')
          view?.assertCurrent()
          const sourceTexture=view?view.texture:this.colorSourceNoiseTexture()
          if([coverage.texture,original.texture,tile.buffer.texture,ceiling.texture].includes(sourceTexture))throw Error('Colour source sampler aliases its paint target')
          gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,sourceTexture);gl.uniform1i(u.u_colorSource,7)
          const rect=pattern?.kind==='rgba'&&view?pattern.sourceRect:{x:0,y:0,width:COLOR_SOURCE_NOISE_SIDE,height:COLOR_SOURCE_NOISE_SIDE}
          gl.uniform4f(u.u_colorSourceRect,rect.x,rect.y,rect.width,rect.height)
        }
        gl.uniform2f(u.u_grainTone, g?.brightness ?? 0, g?.contrast ?? 0)
        gl.uniform1f(u.u_grainBlend, g ? blend(g.blendMode) : 1)
        gl.uniform1f(u.u_dualHardness, secondary?.tip.hardness ?? 0.7)
        gl.uniform1f(u.u_dualTexPeriod, dualPeriod)
        gl.uniform1f(u.u_dualTexStrength, secondary?.texture?.strength ?? 0)
        gl.uniform2f(u.u_dualTexOrigin, ((tile.originX % dualPeriod) + dualPeriod) % dualPeriod, ((tile.originY % dualPeriod) + dualPeriod) % dualPeriod)
        gl.uniform1f(u.u_dualKind, secondary ? secondary.tip.profile ? 3 : secondary.tip.kind === 'bitmap' ? 2 : 1 : 0)
        // Independent168 composes after accumulation; do not map it into per-dab RGB blending.
        gl.uniform1f(u.u_dualBlend, behavior.dual?.blendMode==='hardMixPhotoshopAlpha'||behavior.dual?.blendMode==='hardMixSofterPhotoshop'?0:blend(behavior.dual?.blendMode))
        gl.uniform2f(u.u_dualFlip,1,1)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.ctx.quadBuf())
        gl.enableVertexAttribArray(selected.position)
        gl.vertexAttribPointer(selected.position, 2, gl.FLOAT, false, 0, 0)
      }
      const drawStamps = (list: BehaviorPlaced[], ceilingPass: boolean, fallback = false, beforeStamp?: (stamp:BehaviorPlaced)=>void): void => {
        // A replay can submit tens of thousands of dabs. Keep the cache
        // inside this pass because another pass can change these uniforms.
        const scalars = brush.watercolor ? new Map<WebGLUniformLocation, number>() : undefined
        const setUniform = (location: WebGLUniformLocation | null, value: number): void => {
          if (scalars) {
            if (location === null || Object.is(scalars.get(location), value)) return
            scalars.set(location, value)
          }
          gl.uniform1f(location, value)
        }
        setUniform(u.u_ceilingFallback, fallback ? 1 : 0)
        gl.activeTexture(gl.TEXTURE3)
        gl.bindTexture(gl.TEXTURE_2D, animated ? paper.texture : dualMask)
        gl.activeTexture(gl.TEXTURE4)
        gl.bindTexture(gl.TEXTURE_2D, dualTexture)
        setUniform(u.u_ceilingPass, ceilingPass ? 1 : 0)
        setUniform(u.u_uniformCeiling, behavior.rendering?.opacityCeiling==='uniform' ? 1 : 0)
        let lastFlow:number|undefined, lastAverage:number|undefined
        let lastMode=accumulation==='directOver' ? 4 : accumulation==='over' ? 1 : 0
        setUniform(u.u_washMode,lastMode)
        if(accumulation)setUniform(u.u_opacity,1)
        for (const s of list) {
          const footprint=footprintFor(s,1)
          if(!footprint || footprint.maxX<tile.originX || footprint.maxY<tile.originY || footprint.minX>tile.originX+coverage.width || footprint.minY>tile.originY+coverage.height) continue
          if(animated) {
            const currentMask=s.mask ?? brushTipSamplerId(brush.tip), currentDual=s.dualMask ?? brushTipSamplerId(secondary?.tip)
            const imageRatio = secondary ? Math.max(0.01, curveAt(secondary.sizeByPressure, s.pressure) / Math.max(0.01, curveAt(brush.sizeByPressure, s.pressure)) * (secondary.scatter?.scale ?? 1)) : 1
            const mainImage = currentMask && brush.tip.imageSampling ? nativeImageResource(currentMask, brush.tip, 2 * s.radius * s.aspect) : undefined
            const childRadiusX = s.radius * s.aspect * imageRatio / (1 + s.edgeSoftness * .15)
            const dualImage = currentDual && secondary?.tip.imageSampling ? nativeImageResource(currentDual, secondary.tip, 2 * childRadiusX) : undefined
            protect(currentMask,primaryTextureId,currentDual,secondaryTextureId,!!(brush.texture?.application||brush.texture?.material),!!secondary?.texture?.application,s.gray ?? brush.tip.material?.gray,s.dualGray ?? secondary?.tip.material?.gray,mainImage,dualImage,s.colorPlanes)
            // Resolve the whole group before binding. Lazy upload restores GL
            // state and cannot evict another sampler in this protected group.
            const rgbaView=originalRgba?originalView(currentMask,s.colorPlanes,s.frameIndex):undefined
            if(rgbaView&&(rgbaView.texture===coverage.texture||rgbaView.texture===original.texture||rgbaView.texture===tile.buffer.texture||rgbaView.texture===ceiling.texture))throw Error('Pixel RGBA sampler aliases its paint target')
            if(filteredGradient&&!pixelSource){const palette=rgbaView?.palette;if(!palette)throw Error('Filtered gradient palette view is missing');palette.assertCurrent();if([coverage.texture,original.texture,tile.buffer.texture,ceiling.texture].includes(palette.texture))throw Error('Gradient palette sampler aliases its paint target');gl.activeTexture(gl.TEXTURE0+6);gl.bindTexture(gl.TEXTURE_2D,palette.texture)}
            const mainView=rgbaView ? {texture:rgbaView.texture,mode:0} : currentMask ? this.tipView(currentMask,s.gray ?? brush.tip.material?.gray,brush.tip,mainImage) : {texture:paper.texture,mode:0}
            if(rgbaView)gl.uniform4f(u.u_tipBounds,...rgbaView.bounds)
            const mainTexture=mainView.texture
            const secondView=currentDual ? this.tipView(currentDual,s.dualGray ?? secondary?.tip.material?.gray,secondary?.tip,dualImage) : {texture:paper.texture,mode:0}
            const secondTexture=secondView.texture
            setUniform(u.u_tipPacking,mainView.mode);setUniform(u.u_dualTipPacking,secondView.mode)
            gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,mainTexture)
            gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,secondTexture)
            if (integerImages) {
              const mainBounds = (gihFrames&&s.frameIndex!==undefined?gihFrames[s.frameIndex].maskBounds:undefined)??mainImage?.bounds ?? tipBounds
              const childBounds = dualImage?.bounds ?? dualBounds
              gl.uniform4f(u.u_tipBounds, mainBounds?.x ?? 0, mainBounds?.y ?? 0, mainBounds?.width ?? 1, mainBounds?.height ?? 1)
              gl.uniform4f(u.u_dualBounds, childBounds?.x ?? 0, childBounds?.y ?? 0, childBounds?.width ?? 1, childBounds?.height ?? 1)
              // Mode 2 reconstructs watercolor coverage at fragment centers.
              const explicitFilter = !!brush.watercolor && !!mainImage && !mainImage.nearest
              setUniform(u.u_tipImageEnabled, explicitFilter ? 2 : mainImage ? 1 : 0)
              setUniform(u.u_dualImageEnabled, dualImage ? 1 : 0)
              const tipShift = mainImage ? nativeImageUVShift(mainImage, s.radius*s.aspect, s.radius, s.angle, s.flipX, s.flipY) : [0,0] as const
              const sampledImage = mainImage?.nearest || explicitFilter ? mainImage : undefined
              gl.uniform4f(u.u_tipImageUVShift, tipShift[0], tipShift[1], sampledImage?.width ?? 0, sampledImage?.height ?? 0)
              gl.uniform4f(u.u_dualImageUVShift, 0, 0, 0, 0)
              if (mainImage) gl.uniform4f(u.u_tipImageDomain, ...nativeImageDomainUniform(nativeImageDomain(brush.tip,s.x,s.y,s.radius*s.aspect,s.radius,s.angle), tile.originX,tile.originY,coverage.height))
              if (dualImage && secondary) {
                const childAngle = secondary.tip.rotation === 'fixed' ? secondary.tip.angle : s.angle
                gl.uniform4f(u.u_dualImageUVShift, ...nativeImageUVShift(dualImage, childRadiusX, childRadiusX/secondary.tip.aspect, childAngle), dualImage.nearest ? dualImage.width : 0, dualImage.nearest ? dualImage.height : 0)
                gl.uniform4f(u.u_dualImageDomain, ...nativeImageDomainUniform(nativeImageDomain(secondary.tip,s.x,s.y,childRadiusX,childRadiusX/secondary.tip.aspect,childAngle), tile.originX,tile.originY,coverage.height))
              }
            }
          }
          beforeStamp?.(s)
          if(pixelSource)gl.uniform3f(u.u_colorSourceOrigin,...colorSourceOrigin(pixelSource,s,tile.originX,tile.originY),pixelSource==='totalRandom'?COLOR_SOURCE_NOISE_SIDE:(pattern as {side:number}).side)
          if(noiseGrids&&noiseConfig){
            const grid=noiseGrids.get(s)
            if(!grid||s.autoNoiseKey===undefined)throw Error('Auto-mask noise grid was not prepared')
            const mapping=autoMaskNoiseGridUniforms(grid,tile.originX,tile.originY,coverage.height)
            gl.uniform4f(u.u_autoNoiseConfig,noiseConfig[0],noiseConfig[1],mapping.stepX,mapping.stepY)
            gl.uniform4f(u.u_autoNoiseKey,...autoMaskNoiseCoordinateBytes(s.autoNoiseKey))
            gl.uniform4f(u.u_autoNoiseGridX,...mapping.x)
            gl.uniform4f(u.u_autoNoiseGridY,...mapping.y)
          }

          if(brush.hatching&&s.hatching){
            gl.uniform4f(u.u_hatchBackground,...hatchingBackgroundUniform(brush.hatching,execution?.brushSource))
            const precise = maskPrecisionRects?.get(s)
            const geometry = precise ? undefined : brush.hatching.nativeGeometry
            const stampBounds = precise ?? footprintFor(s,0) ?? footprint
            let left=Math.floor(stampBounds.minX),top=Math.floor(stampBounds.minY)
            let right=Math.ceil(stampBounds.maxX),bottom=Math.ceil(stampBounds.maxY)
            setUniform(u.u_hatchClipMask, precise ? 1 : 0)
            if (precise) {
              // Krita fills the background up to (width - 1, height - 1).
              gl.uniform4f(u.u_hatchBackgroundRect,left-tile.originX,top-tile.originY,right-1-tile.originX,bottom-1-tile.originY)
              setUniform(u.u_hatchBackgroundClipped,1)
            } else if(geometry){
              if(!s.hatchingSource)throw Error('Hatching native geometry requires captured allocation inputs')
              // The pipe's nominal scale is based on its first frame, while
              // the selected frame supplies the dimensions of this dab.
              const selectedFrame=gihFrames&&s.frameIndex!==undefined?gihFrames[s.frameIndex]:undefined
              if(gihFrames&&!selectedFrame)throw Error('Hatching GIH frame geometry is unavailable')
              const width=selectedFrame?.sourceWidth??geometry.width,height=selectedFrame?.sourceHeight??geometry.height
              const rect=hatchingNativeBackgroundRect(width,height,(geometry.version===1?s.hatchingSource.scale*geometry.brushScale:hatchingPredefinedScale(geometry.width,geometry.height,s.hatchingSource.size,s.hatchingSource.scale)),1,brush.tip.angle,s.x,s.y)
              gl.uniform4f(u.u_hatchBackgroundRect,rect.x-tile.originX,rect.y-tile.originY,rect.x+rect.width-tile.originX,rect.y+rect.height-tile.originY)
              setUniform(u.u_hatchBackgroundClipped,1)
              left=rect.x
              top=rect.y
              right=left+rect.width+1
              bottom=top+rect.height+1
            }else setUniform(u.u_hatchBackgroundClipped,0)
            const h=s.hatching
            gl.uniform2f(u.u_hatchStyle,h.thickness,brush.hatching.antialias?1:0)
            setUniform(u.u_hatchInteger,brush.hatching.subpixel?0:1)
            gl.uniform4f(u.u_hatchDabRect,left-tile.originX,top-tile.originY,right-left,bottom-top)
            for(let i=0;i<3;i++)gl.uniform4f(u['u_hatch'+i],...(i<h.angles.length?hatchingPlane(h.angles[i],h.separation,brush.hatching.origin,tile.originX,tile.originY,brush.hatching.subpixel):[0,0,0,0])as [number,number,number,number])
          }
          if((brush.tip.profile?.kind==='radialCurveSoftness'||brush.tip.profile?.kind==='curveRectangleSoftness') && s.softnessScale!==undefined)setUniform(u.u_tipSoftness,s.softnessScale)
          if(secondary?.tip.profile?.kind==='radialCurveSoftness' && s.dualSoftnessScale!==undefined)setUniform(u.u_dualSoftness,s.dualSoftnessScale)
          if (s.sharpnessScale !== undefined) gl.uniform3f(u.u_alphaThreshold, brushAlphaThresholdValue(threshold, s.sharpnessScale), threshold?.softness ?? 0, threshold ? 1 : 0)
          if (s.dualSharpnessScale !== undefined) gl.uniform3f(u.u_dualAlphaThreshold, brushAlphaThresholdValue(dualThreshold, s.dualSharpnessScale), dualThreshold?.softness ?? 0, dualThreshold ? 1 : 0)
          if (circleBand) {
            const difference = circleClips.get(s)
            gl.uniform2f(u.u_dabCenter, s.x - tile.originX, s.y - tile.originY)
            setUniform(u.u_dabRadius, s.radius)
            setUniform(u.u_angle, 0)
            setUniform(u.u_aspectRatio, 1)
            setUniform(u.u_wickPx, 1)
            setUniform(u.u_wickCap, Math.max(4, 1 / s.radius))
            gl.uniform3fv(u.u_color, s.color)
            setUniform(u.u_circleClipped, difference?.clips.length ? 1 : 0)
            const planes = difference?.clips.flat() ?? []
            for (let i = 0; i < 4; i++) {
              const plane = planes[i]
              if (!plane) { gl.uniform3f(u[`u_circleClip${i}`], 0, 0, 0); continue }
              const [a, b] = plane, dx = b.x - a.x, dy = b.y - a.y
              // Local displacement keeps the plane stable across tile origins.
              gl.uniform3f(u[`u_circleClip${i}`], -dy, dx, dx * (s.y - a.y) - dy * (s.x - a.x))
            }
            gl.drawArrays(gl.TRIANGLES, 0, 6)
            continue
          }
          gl.uniform2f(u.u_dabCenter, s.x - tile.originX, s.y - tile.originY)
          gl.uniform2f(u.u_grainTone,g?.brightness??0,clamp((g?.contrast??0)+s.wetGrade,-1,1))
          setUniform(u.u_edgeBleed, s.edgeSoftness)
          setUniform(u.u_dabRadius, s.radius)
          setUniform(u.u_angle, s.angle)
          setUniform(u.u_aspectRatio, s.aspect)
          const ratio = secondary ? Math.max(0.01, curveAt(secondary.sizeByPressure, s.pressure) / Math.max(0.01, curveAt(brush.sizeByPressure, s.pressure)) * (secondary.scatter?.scale ?? 1)) : 1
          if(brush.tip.profile || secondary?.tip.profile) {
            const radius=Math.fround(s.radius),aspect=Math.fround(s.aspect)
            const mainRadius=Math.fround(radius*aspect)
            const childRadius=Math.fround(mainRadius*ratio/(1+s.edgeSoftness*.15))
            const childAspect=(secondary?.tip.aspect ?? 1)/brush.tip.aspect*aspect
            gl.uniform4f(u.u_gaussianGeometry,mainRadius,gaussianSampleCount(2*mainRadius/Math.max(1,aspect),!!brush.tip.profile?.antialias),
              childRadius,gaussianSampleCount(2*childRadius/Math.max(1,childAspect),!!secondary?.tip.profile?.antialias))
          }
          if (procedural) {
            const mainRx = Math.fround(Math.fround(s.radius) * Math.fround(s.aspect))
            const mainRy = Math.fround(s.radius)
            if(brush.tip.profile?.kind==='gaussian2D'&&brush.tip.profile.shape==='rectangle'){
              const uniforms=rectangleUniforms?.get(s)
              if(!uniforms)throw Error('Gaussian rectangle geometry was not prepared')
              gl.uniform4f(u.u_rectangleCoefficients,...uniforms.coefficients)
              gl.uniform4f(u.u_rectangleGeometry,...uniforms.geometry)
            }
            const childRx = Math.fround(mainRx * ratio / (1 + s.edgeSoftness * .15))
            const childRy = Math.fround(childRx / (secondary?.tip.aspect ?? 1))
            if(s.softnessScale!==undefined && brush.tip.profile?.kind==='standard') gl.uniform4f(u.u_tipProcedural,...proceduralProfileUniforms(standardSoftnessProfile(brush.tip.profile,mainRx,mainRy,s.softnessScale??1)))
            if(s.dualSoftnessScale!==undefined && secondary?.tip.profile?.kind==='standard') gl.uniform4f(u.u_dualProcedural,...proceduralProfileUniforms(standardSoftnessProfile(secondary.tip.profile,childRx,childRy,s.dualSoftnessScale??1)))
            const standard = (brush.tip.profile?.kind === 'standard' || brush.tip.profile?.kind === 'radialCurve' || brush.tip.profile?.kind === 'radialCurveSoftness'||brush.tip.profile?.kind === 'gaussian2D'||brush.tip.profile?.kind === 'curveRectangle'||brush.tip.profile?.kind === 'curveRectangleSoftness') || !!brush.tip.imageSampling
            // A child profile does not expand a legacy parent's clipping quad.
            const wick = standard ? Math.SQRT2 / Math.min(1, s.aspect)
              : brush.tip.profile || secondary?.tip.profile?.kind === 'gaussian' ? 1 : 0
            setUniform(u.u_wickPx, wick)
            setUniform(u.u_wickCap, Math.max(4, wick / Math.max(s.radius, .0001)))
            gl.uniform4f(u.u_tipProceduralGeometry, mainRx, mainRy, proceduralSampleCount(2 * Math.min(mainRx, mainRy), !!brush.tip.profile?.antialias), 0)
            gl.uniform4f(u.u_dualProceduralGeometry, childRx, childRy, proceduralSampleCount(2 * Math.min(childRx, childRy), !!secondary?.tip.profile?.antialias), 0)
            setUniform(u.u_dualProceduralAngle, secondary?.tip.rotation === 'fixed' ? secondary.tip.angle : s.angle)
            if(brush.tip.autoShape){
              // Native allocation is the world-axis bbox of a rotated square.
              // Keep the generator's physical angle/radii independent of this quad.
              const extent=mainRx*(Math.abs(Math.cos(s.angle))+Math.abs(Math.sin(s.angle)))
              setUniform(u.u_autoSpikeAngle,s.angle)
              setUniform(u.u_dabRadius,extent)
              setUniform(u.u_aspectRatio,1)
              setUniform(u.u_angle,0)
              setUniform(u.u_wickPx,0)
            }

          }
          const dualAngle = (secondary?.tip.rotation === 'fixed' ? secondary.tip.angle : s.angle) - s.angle
          gl.uniform4f(u.u_dualTransform, (1+s.edgeSoftness*.15) / ratio, (1+s.edgeSoftness*.15)*(secondary?.tip.aspect ?? 1) / brush.tip.aspect / ratio, Math.cos(dualAngle), Math.sin(dualAngle))
          setUniform(u.u_dualStrength, secondary ? secondary.flow * curveAt(secondary.flowByPressure, s.pressure) * curveAt(secondary.opacityByPressure, s.pressure) : 1)
          // The setup value restores legacy/static state on every brush switch.
          // A child material only contributes alpha; its RGB strength does not
          // multiply the masking coverage. Independent children paint normally.
          if(s.lightnessStrength!==undefined)setUniform(u.u_lightnessStrength,s.lightnessStrength)
          const flowValue=perDabComposite&&(inOutBlend||bumpmapBlend)?1:clamp(s.flow)
          if(lastFlow!==flowValue){setUniform(accumulation?u.u_washFlow:u.u_opacity,flowValue);lastFlow=flowValue}
          if(accumulation==='alphaDarken'){
            const average=s.washAverage??0, mode=brush.tangentNormal?.alphaDarken==='hard'?6:brush.tangentNormal?.alphaDarken==='creamy'?5:s.washFeedback?2:3
            if(lastAverage!==average){setUniform(u.u_washAverage,average);lastAverage=average}
            if(lastMode!==mode){setUniform(u.u_washMode,mode);lastMode=mode}
          }
          setUniform(u.u_ceiling, (rawAlpha||copyBlend||inOutBlend||bumpmapBlend||directHatchCopy||directHatchRawAlpha)&&perDabComposite?1:s.ceiling)
          setUniform(u.u_paperPressure, s.pressure)
          gl.uniform3fv(u.u_color, s.color)
          gl.uniform2f(u.u_flip, s.flipX, s.flipY)
          if(s.dualFlipX!==undefined&&s.dualFlipY!==undefined)gl.uniform2f(u.u_dualFlip,s.dualFlipX,s.dualFlipY)
          const jitter = g?.offsetJitter ? brushDabRandom(state.seed, 42) * period : 0
          const moving = g?.mode === 'moving' ? 1 - g.movement : 0
          const rotation = (g?.rotation ?? 0) * Math.PI
          // Rotate the full world origin before reducing modulo the grain period.
          // Reducing first would create a phase seam at every tile for arbitrary angles.
          const cos = Math.cos(rotation), sin = Math.sin(rotation)
          const ox = tile.originX - s.x * moving + jitter, oy = tile.originY - s.y * moving + jitter
          gl.uniform4f(u.u_grainTransform, wrap(cos * ox + sin * oy), wrap(-sin * ox + cos * oy), cos, sin)
          const depth = (brush.texture?.strength ?? 0) * s.grainDepth
          setUniform(u.u_texStrength, g ? clamp(Math.max(g.depthMinimum, depth) * (1 - g.depthJitter * brushDabRandom(state.seed, 43))) : depth)
          const selectedGih=gihPlan(s)
          if(selectedGih){
            gl.uniform4f(u.u_gihFrame,...selectedGih.frame)
            gl.uniform4f(u.u_gihSampleX,...selectedGih.sampleX);gl.uniform4f(u.u_gihSampleY,...selectedGih.sampleY)
            gl.uniform2f(u.u_dabCenter,selectedGih.x+selectedGih.width/2-tile.originX,selectedGih.y+selectedGih.height/2-tile.originY)
            setUniform(u.u_dabRadius,selectedGih.height/2);setUniform(u.u_aspectRatio,selectedGih.width/selectedGih.height);setUniform(u.u_angle,0)
          }
          gl.drawArrays(gl.TRIANGLES, 0, 6)
        }
      }
      const drawCeilings = (list: BehaviorPlaced[]): void => {
        if (this.minmax) {
          ceiling.beginMaxDraw(this.minmax)
          drawStamps(list, true)
          ceiling.endDraw()
          return
        }
        const copy = scratch.brushCeilingCopy(tile.buffer)
        for (const item of list) {
          const rect = copyRectFor(item,ceiling.width,ceiling.height,tile.originX,tile.originY)
          if (!rect) continue
          // Copy through the previous-ceiling sampler, preserving the colour source on unit 7.
          // Keep identical offsets so the shader's gl_FragCoord UV is unchanged.
          gl.activeTexture(gl.TEXTURE5)
          ceiling.copyRegionInto(copy, rect.x, rect.y, rect.x, rect.y, rect.width, rect.height)
          ceiling.beginReplaceDraw()
          drawStamps([item], true, true)
          ceiling.endDraw()
        }
        gl.activeTexture(gl.TEXTURE5)
        gl.bindTexture(gl.TEXTURE_2D, paper.texture)
      }
      const drawPhysical=(list:BehaviorPlaced[]):void=>{
        if((brush.version===195||brush.version===209||brush.version===273)&&brush.tangentNormal&&list[0]?.segmentLength!==undefined){
          if(!this.sketchBatch)throw Error('Tangent195 line programs were not prepared')
          if(brush.tangentNormal.alphaDarken)this.sketchBatch.paintTangentWashLines(list,coverage,ceiling,scratch.brushCeilingCopy(tile.buffer),tile.originX,tile.originY,brush.tangentNormal.alphaDarken==='hard')
          else this.sketchBatch.paint(list,coverage,ceiling,tile.originX,tile.originY,false)
          return
        }
        if(brush.dyna){
          // DynaDraw draws one circle per filtered position of the segment.
          // The native `useTwoCircles` flag adds the circle at the current
          // position besides the one at the previous one; every circle of the
          // request must reach the canvas, in order, as its own composite.
          const batch=this.sketchBatch??=new SketchLineBatch(gl,this.sharedLineStaging())
          const polygons=this.polygonBatch??=new PolygonFillBatch(gl)
          if(brush.version===278){
            batch.paintDynaRequests(list,coverage,ceiling,scratch.brushCeilingCopy(tile.buffer),tile.originX,tile.originY,polygons,accumulation==='alphaDarken')
          }else if(brush.dyna.version===2)batch.paintPolygonSeries(list,coverage,ceiling,tile.originX,tile.originY,polygons,undefined,false)
          else batch.paintPolygon(list,coverage,ceiling,tile.originX,tile.originY,polygons,undefined,false)
          return
        }
        if(brush.experiment){
          (this.sketchBatch??=new SketchLineBatch(gl,this.sharedLineStaging())).paintPolygon(list,coverage,ceiling,tile.originX,tile.originY,this.polygonBatch??=new PolygonFillBatch(gl),pattern?{pattern,view:canvasPatternView}:undefined)
          return
        }
        if(brush.particle){
          (this.sketchBatch??=new SketchLineBatch(gl,this.sharedLineStaging())).paintParticlePoints(list,coverage,ceiling,tile.originX,tile.originY,this.sprayBatch??=new SprayShapeBatch(gl))
          return
        }
        if(brush.curveTrace){
          (this.sketchBatch??=new SketchLineBatch(gl,this.sharedLineStaging())).paintCurves(list,coverage,ceiling,scratch.brushCeilingCopy(tile.buffer),tile.originX,tile.originY,brush.curveTrace.cap==='square')
          return
        }
        if(hasBristleNativePointCoverage(brush)){
          if(!this.bristleRequests)throw Error('Native Bristle AA142 is not prepared')
          this.bristleRequests.prepareDimensions(coverage.width,coverage.height,true)
          this.bristleRequests.paint(list,coverage,ceiling,tile.originX,tile.originY,undefined,true,brush.version===144)
          return
        }
        if(brush.bristle?.version===2){
          if(!this.bristleRequests)throw Error('Bristle ink profile is not prepared')
          this.bristleRequests.prepareDimensions(coverage.width,coverage.height)
          this.bristleRequests.paint(list,coverage,ceiling,tile.originX,tile.originY,{antialias:brush.bristle.antialias,compositing:brush.bristle.compositing})
          return
        }
        if(brush.bristle&&!brush.bristle.antialias&&!brush.bristle.compositing){
          if(!this.bristleRequests)throw Error('Bristle alpha-winner programs are not prepared')
          this.bristleRequests.prepareDimensions(coverage.width,coverage.height)
          this.bristleRequests.paint(list,coverage,ceiling,tile.originX,tile.originY)
          return
        }
        if(brush.sketch||brush.bristle){
          (this.sketchBatch??=new SketchLineBatch(gl,this.sharedLineStaging())).paint(list,coverage,ceiling,tile.originX,tile.originY,brush.sketch?.antialias??brush.bristle!.antialias,!!brush.bristle&&!brush.bristle.compositing)
          return
        }
        if(brush.spray?.particle.image){
          if(accumulation!=='directOver'||secondary||brush.texture||brush.tip.material||brush.paperInteraction||behavior.edgeBleed||behavior.wetMix||!brush.tip.color||!('planes'in brush.tip.color)||brush.tip.imageSampling)throw Error('Spray original image combination is not supported')
          const batch=this.sprayImageBatch;if(!batch)throw Error('Spray images are not prepared')
          // Preserve order across animation frame changes. The existing draw
          // lease pins the union of all prepared frames under the same16MiB.
          let start=0
          while(start<list.length){const first=list[start],id=first.mask??brush.tip.mask,planes=first.colorPlanes??brush.tip.color.planes
            if(!id||!planes||!first.sprayImageHsv)throw Error('Spray image particle has no original resource')
            let end=start+1;while(end<list.length&&(list[end].mask??brush.tip.mask)===id&&(list[end].colorPlanes??brush.tip.color.planes)===planes)end++
            const view=this.preparedImage(id,planes,brush.tip.maskBounds)
            batch.paint(list.slice(start,end).map(s=>({x:s.x,y:s.y,width:2*s.radius*s.aspect,height:2*s.radius,angle:s.angle,opacity:s.flow*s.ceiling,hsv:s.sprayImageHsv??(()=>{throw Error('Spray image particle has no captured HSV')})()})),view,coverage,tile.originX,tile.originY)
            start=end
          }
          return
        }
        if(brush.spray && brush.spray.particle.shape!=='tip' && accumulation==='directOver' && !secondary && !brush.texture && !brush.tip.material && !brush.tip.color && !brush.paperInteraction && !behavior.edgeBleed && !behavior.wetMix){
          coverage.beginDraw()
          ;(this.sprayBatch??=new SprayShapeBatch(gl)).paint(list,brush.spray.particle.shape,tile.originX,tile.originY,coverage.width,coverage.height)
          coverage.endDraw();return
        }
        const copy=circleBand || accumulation==='alphaDarken' && list.some(s=>s.washFeedback) ? ceiling : undefined
        let fastBound=false, lastAverage:number|undefined
        // Preserve one uninterrupted render pass for ordinary OVER and rising
        // constant-pigment Wash. Max-alpha always samples its previous stroke
        // pixel; Wash needs feedback only on its explicitly selected dabs.
        drawStamps(list,false,false,item=>{
          if((circleBand || item.washFeedback) && copy){
            const rect=copyRectFor(item,coverage.width,coverage.height,tile.originX,tile.originY)
            if(!rect)return
            gl.activeTexture(gl.TEXTURE5)
            coverage.copyRegionInto(copy,rect.x,rect.y,rect.x,rect.y,rect.width,rect.height)
            coverage.beginReplaceDraw()
            fastBound=false
          }else{
            if(!fastBound){
              coverage.beginDraw()
              if(accumulation==='alphaDarken')gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
              fastBound=true
            }
            if(accumulation==='alphaDarken' && lastAverage!==item.washAverage){
              gl.blendColor(0,0,0,item.washAverage??0);lastAverage=item.washAverage
            }
          }
        })
        coverage.endDraw()
        if (!circleBand) gl.blendColor(0,0,0,0)
        gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,paper.texture)
      }
      if(perDabComposite){
        for(const {stamp,patch,seed} of perDabTiles.get(tile.buffer)!.dabs){
          const x=patch.minX-tile.originX,y=tile.originY+tile.buffer.height-patch.maxY
          const width=patch.maxX-patch.minX,height=patch.maxY-patch.minY
          gl.activeTexture(gl.TEXTURE7)
          tile.buffer.copyRegionInto(ceiling,x,y,x,y,width,height)
          gl.scissor(x,y,width,height)
          gl.enable(gl.SCISSOR_TEST)
          let fixedMask:AccumulationBuffer|undefined
          try{
            if(directHatchCopy){
              fixedMask=scratch.brushCeilingCopy(tile.buffer)
              const ink=coverage
              coverage=fixedMask
              try{
                fixedMask.clear()
                bindStampTarget()
                gl.uniform1f(u.u_hatchFixedMaskPass,1)
                drawStamps([stamp],false)
              }finally{
                fixedMask.endDraw()
                coverage=ink
              }
            }
            coverage.clear()
            bindStampTarget()
            drawStamps([stamp],false)
          }finally{
            coverage.endDraw()
            gl.disable(gl.SCISSOR_TEST)
          }
          const alphaControl=copyBlend||inOutBlend||directHatchCopy?[stamp.ceiling,1,stamp.ceiling] as const
            :directHatchRawAlpha?[stamp.ceiling,1,stamp.washAverage??stamp.ceiling] as const
            :rawAlpha?[stamp.ceiling,clamp(stamp.flow),stamp.washAverage??stamp.ceiling] as const:undefined
          this.presentStrokeTile(tile,patch,ceiling,coverage,ceiling,brush,state.opacity,0,undefined,extendedComposite,bumpmapBlend?stamp.ceiling:undefined,seed,(dissolve||!!brush.hatching?.composite)&&effectiveErase,alphaControl,fixedMask)
          target.markContentPainted(patch)
        }
        continue
      }
      if(directParticleComposite||directDynaComposite)coverage.clear()
      bindStampTarget()
      if(filter147)coverage.clear()
      if(accumulation)drawPhysical(tail.ready)
      else {drawStamps(tail.ready,false);coverage.endDraw();drawCeilings(tail.ready)}
      if (tail.preview.length) {
        const preview = scratch.brushPreview(tile.buffer)
        gl.activeTexture(gl.TEXTURE7)
        // The composite only reads dirty pixels, plus bounded neighbor taps
        // for Burnt Edges/feather. Never sample pooled pixels outside this copy.
        const rect=boundsCopyRect(bounds,tile,edge+2)
        if(!rect)continue
        coverage.copyRegionInto(preview.coverage,rect.x,rect.y,rect.x,rect.y,rect.width,rect.height)
        ceiling.copyRegionInto(preview.ceiling,rect.x,rect.y,rect.x,rect.y,rect.width,rect.height)
        coverage = preview.coverage
        ceiling = preview.ceiling
        coverage.beginDraw()
        if(accumulation)drawPhysical(tail.preview)
        else {drawStamps(tail.preview,false);coverage.endDraw();drawCeilings(tail.preview)}
      }
      if(healingRequest){healingRequest.destinations.push({tile,mask:coverage});continue}
      if(brush.clone){
        const source=execution?.brushSource?.clone
        if(!source)throw Error('Clone requires a recorded source')
        const footprint=brush.cloneSourceOrigin&&stamps[0]?footprintFor(stamps[0],0):undefined
        const precision = stamps[0] && clonePrecision?.get(stamps[0])
        const offset = precision ? preciseCloneSourceOffset(precision.rect, precision.hotspot, source, brush.clone.moveSourcePoint)
          : footprint ? nativeCloneSourceOffset(footprint, source, brush.clone.moveSourcePoint) : undefined
        const indirect=indirectClone?{temporary:ceiling,previous:scratch.brushCeilingCopy(tile.buffer),original,erase:cloneErase,
          present:cloneMergeCells ? false as const : brush.cloneSourceOrigin?.composite
            ? (bounds:BrushBounds)=>this.presentStrokeTile(tile,bounds,original,ceiling,ceiling,brush,state.opacity,0,undefined,undefined,state.opacity,state.seed)
            : undefined}:undefined
        ;(this.clonePass??=new CloneBrushPass(gl)).paint(tile,bounds,coverage,scratch,target,source,dabs[0],brush.clone.moveSourcePoint,state.opacity,clone149?scratch.canonicalSource:undefined,brush.clone.localSourcePolicy!==undefined,offset,indirect)
        continue
      }
      if(filter147){
        this.filterSmudge147!.paint(brush,filterRequest!.state,filterRequest!.request,tile,bounds,coverage,1,usesNativeFilterMask(brush)&&mask190,filterRequest!.noiseSeeds,state.opacity,filterRequest!.dissolveSeed)
        continue
      }
      if(brush.filter){
        (this.filterPass??=new FilterBrushPass(gl)).paint(brush.filter,tile,bounds,coverage,scratch,target)
        continue
      }
      if(sparseRegions && !separate){
        // Coverage and original are stroke-lifetime buffers. Recomposition of an
        // overlapping region therefore always starts from the same BEGIN pixels.
        for(const patch of sparseRegions.get(tile.buffer)!.regions.values()){
          this.presentStrokeTile(tile,patch,original,coverage,ceiling,brush,state.opacity,0,undefined,extendedComposite,
            undefined,0,false,(copyBlend||inOutBlend)?[state.opacity,1,state.opacity]:undefined)
          target.markContentPainted(patch)
        }
        continue
      }
      if (directParticleComposite||directDynaComposite) {
        const rect = boundsCopyRect(bounds, tile, 0)
        if (!rect) continue
        tile.buffer.copyRegionInto(ceiling, rect.x, rect.y, rect.x, rect.y, rect.width, rect.height)
        original = ceiling
      }
      const finalAlphaControl=(rawAlpha||inOutBlend)?[state.opacity,1,state.opacity] as const:undefined
      const patches = separate ? sparseRegions!.get(tile.buffer)!.regions.values() : [bounds]
      for (const patch of patches) {
        const wetUnderlay = brush.watercolor && brush.watercolor.water > 0 && brush.watercolor.pigment > 0
          ? this.ctx.wetBrushUnderlay?.(scratch, tile, patch, brush.watercolor.version) : undefined
        const restoreReveal = brush.watercolor ? this.ctx.preserveWatercolorReveal?.(tile, patch) : undefined
        try {
          this.presentStrokeTile(tile,patch,original,coverage,ceiling,brush,state.opacity,edge,secondaryState,extendedComposite,usesNativeSketchSpray(brush)&&accumulation==='directOver'?clamp(digitalBrushCeiling(brush,dabs[0].pressure,pressure.opacity)*(incoming[0]?.opacityScale??1)*state.opacity):undefined,state.seed+(directParticleComposite?(state.dabSequence??0):0),brush.version===263||brush.version===265||brush.version===266||brush.version===267||brush.version===275?effectiveErase:undefined,finalAlphaControl,undefined,wetUnderlay)
        } finally {
          restoreReveal?.()
        }
        if (separate) target.markContentPainted(patch)
      }
    }
    if(cloneMergeCells&&!healingRequest&&stamps[0]){
      const cloneBounds=footprintFor(stamps[0],0)
      if(cloneBounds)this.presentCloneCells(target,cloneBounds,scratch,brush,state.opacity,state.seed)
    }
    if(filter147)this.filterSmudge147!.finishSpatial(brush,filterRequest!.state,filterRequest!.request,usesNativeFilterMask(brush)&&mask190,filterRequest!.noiseSeeds,state.opacity,filterRequest!.dissolveSeed)
    if(!healingRequest&&!sparseRegions&&!perDabComposite)target.markContentPainted(bounds)
    if (scratch.stampWatercolor && brush.watercolor && !effectiveErase) {
      const wet = scratch.stampWatercolor
      wet.opacity = state.opacity
      wet.bounds = unionBounds(wet.bounds, bounds)
      wet.previewDirty = unionBounds(wet.previewDirty, bounds)
    }

    } finally { releaseTextures() }
  }
}
