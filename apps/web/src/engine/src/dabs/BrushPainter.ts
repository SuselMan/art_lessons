import { markerCompositeProgram, type MarkerComposite, type StampedWatercolorVersion } from '@grafetto/shared'
import {hasParticleWideScope} from '@grafetto/shared'
import {assertWideRandomMask190} from './wideRandomMask190'
import {prepareLoadedHatchingMask265} from '../presets/hatchingMask265'
import{hasGihRandom234Scope}from'@grafetto/shared'
import{mask190RootExecution}from'../presets/independentMask190'
import{usesNativePixelMaterials}from'../presets/nativeBrushFeatures'
import{hasBristleInitializationScope,hasBristleSoak139Scope,hasBristleSource143Scope,hasBristleWash135Scope,hasExperimentCurrentPattern158Scope,hasFilterBitmapMaskScope,hasFilterMask192Scope,hasParticleWash134Scope,hasTangentNormalWash136Scope}from'../presets/stationary195Scopes'
import{hasParticleMask212Candidate,hasStationary195Scope}from'@grafetto/shared'
import{usesNativeFilterMask,usesNativeSketchSpray,usesNativeSmudgeFeatures}from'../presets/nativeBrushFeatures'
import{textureEraseId}from'../presets/brushTextureErase'
import{textureMaterialVariant}from'../presets/textureLightness'
import{ brushUsesGradient,hasSketchSpray194Scope,hasColorSmudge193Scope,hasIndependentMask190Scope,hasNativePixel202Scope,isTextureCombinations191Scope }from'@grafetto/shared'
import{assertRecordedPen188Inputs}from '../presets/recordedPen188'
import{hasTextureGradientWash180Scope}from'@grafetto/shared'
import{assertTextureGradientWash180Planes}from'../presets/textureGradientWash180'
import{hasTextureLightnessWash171Scope}from'@grafetto/shared'
import{assertTextureLightnessWash171Planes}from'../presets/textureLightnessWash171'

import{assertPixelAlphaDual168Scope,assertPixelAlphaDual170Scope}from'@grafetto/shared'
import{isBrushPattern,type BrushPattern}from'@grafetto/shared'
import{assertPixelOriginalDual151Resources}from'../presets/pixelOriginalRgba'
import{CanonicalBeginSource,type CanonicalBeginLayeredView}from'./CanonicalBeginSource'

import {BristleSoakGather139} from '../raster/BristleSoakGather139'
import {bristleSoakPoints139} from '../presets/bristleSoak139'
import {buildBristleInitialization140,assertBristleInitializationSize140,assertBristleSource143Ready} from '../presets/bristleInitialization140'
import {createBristleInkState} from '../presets/brushBristleInk'
import {beginBrushBehavior} from '../presets/brushBehavior'
import {canonicalBeginBindingKey,firstBristleLine139,isBristleAnchor139,type BristleFirstLine139,type CanonicalBeginNotReady,type CanonicalBeginBinding,type CanonicalBeginRuntime,type CanonicalBeginResult,type CanonicalBeginPrepareResult,type CanonicalBeginPaintResult,type CanonicalBeginCapability} from './CanonicalBeginRuntime'
import type{BorrowedGridWash}from'./GridWashRuntime'



import{hasSprayWash133Scope,isBrushSpray}from'@grafetto/shared'
import{assertUnequalLightnessGih124}from'../presets/gihUnequalLightness124'
import{assertEqualLightnessGih123}from'../presets/gihEqualLightness123'
import{isIndependentDrawingAnglePair}from'@grafetto/shared'
import {usesTextureLightness,usesTextureGradient,textureMaterialKind,textureLightnessPixels,type TextureMaterialVariant} from '../presets/textureLightness'
import {pixelGradientSourcePixels,pixelGradientPalettePixels} from '../presets/pixelFilteredGradient'
import {BristleSaturationResource} from './BristleSaturationResource'
import {usesPixelOriginalRgba,usesFilteredPixelGradient,pixelOriginalRgbaFrames} from '../presets/pixelOriginalRgba'
import type{SprayScratchLease}from'./SprayRequestPainter'
import{colorSmudgeTipPixels,colorSmudgeGradientTipPixels}from'../presets/colorSmudgeTip'
import type {BristleInkSettings} from '../presets/brushBristleInk'
import {assertSameBrushExecutionContext,assertBrushSourceInputs,assertBrushExecutionContext,type  BrushExecutionContext } from '../presets/brushExecutionContext'
import { nativeImagePixels, type NativeImageResource } from './NativeImageBank'
import { materialGroupMips, type MaterialTextureGroup } from '../presets/brushMaterialPacking'
import { BrushMipCache } from './BrushMipCache'
import { lightnessMaterialMips, lightnessMaterialPixels } from '../presets/lightnessMaterial'
import { packedTipPixels, packedTipTextureSize, type PackedTipImage } from './PackedTipImage'
import { importedAssetPixels } from '../presets/importedBrushes'
import {brushCapturesColorSourcePattern} from '../presets/brushColorSource'
import {bindBrushPattern, bindBrushGradient,assertNativeImageAdmission,brushUsesStampEffects,brushSelectionFitsBudget,isLargeStaticAlphaGroup,brushPreparationBytes,brushPreparationTransientBytes,streamingMaskResources,isStreamingMaskBrush,BRUSH_PREPARATION_BYTES, brushPreparationResources, brushTextureLeasePlan, brushTextureResourceKey, type BrushPreparationResource } from './BrushPreparation'
/** One digital-stamp renderer for built-in, imported and historical presets.
 * BrushBehaviorPainter owns deposition/composition; this facade owns texture LRU. */
import type { Dab } from '@grafetto/shared'
import type { AccumulationBuffer } from '../buffers/AccumulationBuffer'
import type { ILayerBuffer, PaintTarget } from '../buffers/ILayerBuffer'
import {TiledLayerBuffer} from '../buffers/TiledLayerBuffer'
import {RibbonStrokeScratch} from '../buffers/RibbonStrokeScratch'
import type {RibbonScratchPool} from '../buffers/RibbonScratchPool'
import {paintParticle212DiscoverTiles,Particle212StageFailure} from './Particle212StagePainter'
import type { PaperSampling } from '../paper/PaperState'
import type { BrushDescriptor, BrushPressureSettings } from '../presets/digitalBrushPresets'
import { normalizeBrush } from '../presets/brushNormalization'
import type { PencilPreset } from '../presets/pencilPresets'
import { brushTextureMips, brushTexturePixels, tipMaskMips, type BrushTextureId, type TipMaskId } from '../presets/tipMasks'
import { BrushTextureCache, uploadBrushTexture } from './BrushTextureCache'
import { BrushBehaviorPainter, type BehaviorScratch } from './BrushBehaviorPainter'

export interface BrushContext {
  preserveWatercolorReveal?(tile: PaintTarget, bounds: { minX: number; minY: number; maxX: number; maxY: number }): () => void
  wetBrushUnderlay?(scratch: BehaviorScratch, tile: PaintTarget, bounds: { minX: number; minY: number; maxX: number; maxY: number }, version: Exclude<StampedWatercolorVersion, 1>): { solvent: AccumulationBuffer; original: AccumulationBuffer } | undefined
  /** Experimental 212 owner; absent in production until replay and budget are wired. */
  fixedSheet?():{width:number;height:number}|null
  particle212Staging?():{pool:RibbonScratchPool;authority:{gl:WebGLRenderingContext;assertCurrent:()=>void};maxBytes:number;reserve:(bytes:number)=>(()=>void)|undefined}
  canonicalResourcesReleased?():void
  reserveBrushWorkingSet?(bytes:number):(()=>void)|undefined
  recoverCurveWash?(target:ILayerBuffer,reason:'rollback'|'resource'):boolean
  reserveCanonicalBeginSource?(binding:CanonicalBeginBinding,bytes:number):(()=>void)|CanonicalBeginNotReady
  openLayeredCanonicalBegin?(target:ILayerBuffer,binding:CanonicalBeginBinding,projection:NonNullable<NonNullable<BrushExecutionContext['brushSource']>['projection']>,capability?:'cloneProjection149'|'cloneHealing152'):{kind:'ready';view:CanonicalBeginLayeredView}|CanonicalBeginNotReady
  openCanonicalBegin?(target:ILayerBuffer,binding:CanonicalBeginBinding,capability:CanonicalBeginCapability):CanonicalBeginResult
  readonly gl: WebGLRenderingContext
  acquireSprayScratch?(width:number,height:number):SprayScratchLease
  readonly brushMipCache?: BrushMipCache
  quadBuf(): WebGLBuffer
  readonly paper: PaperSampling
  segmentLength(dab: Dab, prev: Dab | undefined, radius: number): number
}
export interface BrushScratch {
  getOrCreate(tile: AccumulationBuffer): {original:AccumulationBuffer;coverage:AccumulationBuffer}
  noteBrushEdgePx(px:number):number
}

export class BrushPainter {
  private readonly particle212Bindings=new WeakMap<BehaviorScratch,{target:TiledLayerBuffer;scratch:RibbonStrokeScratch;brush:BrushDescriptor;preset:PencilPreset;pressure:BrushPressureSettings;color:[number,number,number];execution?:BrushExecutionContext;identity:string;anchor:{x:number;y:number}}>()
  private readonly ctx:BrushContext
  private readonly behavior: BrushBehaviorPainter
  private readonly gl: WebGLRenderingContext
  private readonly materialMips: BrushMipCache
  private readonly ownsMipCache: boolean
  private maximumImageSide: number | undefined
  private colorEpoch={}
  private soakGather?:BristleSoakGather139
  private readonly saturationResources:BristleSaturationResource
  private readonly textures: BrushTextureCache
  constructor(ctx: BrushContext) {
    this.ctx=ctx
    this.gl=ctx.gl
    this.materialMips = ctx.brushMipCache ?? new BrushMipCache()
    this.ownsMipCache = !ctx.brushMipCache
    this.textures=new BrushTextureCache(ctx.gl)
    this.saturationResources=new BristleSaturationResource(ctx.gl,this.textures)
    this.behavior=new BrushBehaviorPainter(ctx,(id,gray,group,native,lookup32,packedImage)=>this.tipTexture(id,gray,group,native,lookup32,packedImage),(id,discrete,compactSide)=>this.brushTexture(id,discrete,compactSide),keys=>this.textures.protect(keys),(brush,effectiveErase,gradientLut,pattern) => {
      const unbound = brushPreparationResources(brush.model === 'mixer' && brush.version!==195 && !usesNativeFilterMask(brush) && !usesNativeSmudgeFeatures(brush) ? { ...brush, model: 'stamp' } : brush,effectiveErase)
      const resources = bindBrushPattern(gradientLut===undefined ? unbound : bindBrushGradient(unbound,gradientLut),pattern)
      const required=this.recordedStampResources(brush,resources,gradientLut!==undefined)
      if(required)return this.acquireRecordedStampResources(required,false,brush,false,required.length<resources.length)
      if (resources.some(resource => resource.packedImage || resource.nativeImage || resource.lookup32 || resource.bristleSaturation || resource.gradientSource || resource.gradientPalette || resource.patternAlpha)) assertNativeImageAdmission(resources, this.imageDimensionLimit())
      const plan=brushTextureLeasePlan(resources,'stamp'),release=resources.some(resource=>resource.packedImage)||pattern!==undefined||usesFilteredPixelGradient(brush)||!!textureMaterialKind(brush)?this.textures.leaseRequired(plan):this.textures.lease(plan)
      if(pattern!==undefined){try{if(resources.some(r=>r.painter==='stamp'&&!this.hasPreparedTexture(r)))throw Error('Canvas pattern resource was not prepared');return release}catch(error){try{release()}catch{/* Preserve preparation error. */}throw error}}
      if(textureMaterialKind(brush)){try{if(resources.some(resource=>resource.painter==='stamp'&&!this.hasPreparedTexture(resource)))throw Error('Texture Lightness108 resource was not prepared');return release}catch(error){release();throw error}}
      if(!brush.tip.packedImage&&!usesPixelOriginalRgba(brush)&&!(brush.spray&&(brush.spray.particle.image||brush.spray.color.sampleInput||brush.spray.color.mixBackground||brush.spray.color.fillBackground)))return release
      if(gradientLut){try{if(resources.some(resource=>resource.painter==='stamp'&&!this.hasPreparedTexture(resource)))throw Error('Pixel gradient resource was not prepared');return release}catch(error){release();throw error}}
      // Peer/cold use the same admitted cache/lease; selection is not readiness.
      try{for(const resource of resources)if(resource.painter==='stamp')this.prepareTexture(resources,resource);return release}
      catch(error){try{release()}catch{/* Preserve the original preparation failure. */}throw error}
    },(id,planes,bounds,gradientLut,sampling,packedImage)=>this.preparedImage(id,planes,bounds,gradientLut,sampling,packedImage),(id,bounds)=>this.preparedSprayMask(id,bounds),bristle=>this.saturationResources.acquire(bristle),(brush,lut,effectiveErase,root)=>this.preparedTextureLightness(brush,lut,effectiveErase,root))
  }
  /** One capability owner for selected readiness, recorded dispatch and paint. */
  private recordedStampResources(brush:BrushDescriptor,existing?:readonly BrushPreparationResource[],paletteBound=false):readonly BrushPreparationResource[]|undefined {
    const hasWideFrames=(b:BrushDescriptor|undefined)=>b?.tip.animation?.mode==='random'&&b.tip.animation.frames.length>256
    let wideRandom=!!(hasWideFrames(brush)||hasWideFrames(brush.behavior?.dual?.brush))
    if(brush.version===234&&!hasGihRandom234Scope(brush))throw Error('Invalid wide random GIH scope')
    if(brush.version===234){const frames=brush.tip.animation!.frames;const sizes=frames.map(id=>Math.sqrt(importedAssetPixels(id).length));if(sizes.some(n=>!Number.isInteger(n)||n<2||n>2048||(n&(n-1))!==0||n!==sizes[0])||new Set(frames).size*sizes[0]**2>16*1024*1024)throw Error('Invalid wide random GIH frame bank')}
    const mask190=brush.version===265?(prepareLoadedHatchingMask265(brush,!!brush.behavior?.erase),true):brush.version===212?hasParticleMask212Candidate(brush):brush.version===202?hasNativePixel202Scope(brush):brush.version===195?hasStationary195Scope(brush):usesNativeSketchSpray(brush)?hasSketchSpray194Scope(brush):usesNativeSmudgeFeatures(brush)?hasColorSmudge193Scope(brush):usesNativeFilterMask(brush)?hasFilterMask192Scope(brush):usesNativePixelMaterials(brush)?isTextureCombinations191Scope(brush):hasIndependentMask190Scope(brush)
    if(mask190&&brush.version===190)wideRandom=assertWideRandomMask190(brush,()=>this.imageDimensionLimit())
    if(mask190&&brushUsesGradient(brush)&&!paletteBound)return undefined
    const textureWash180=assertTextureGradientWash180Planes(brush)
    const textureWash171=assertTextureLightnessWash171Planes(brush)
    const bitmapFilter=!!brush.filter&&'maskPolicy'in brush.filter
    if(bitmapFilter&&!(usesNativeFilterMask(brush)?hasFilterMask192Scope(brush):hasFilterBitmapMaskScope(brush)))throw Error('Invalid Filter169 bitmap scope')
    const alphaDual=mask190||assertPixelAlphaDual168Scope(brush)||assertPixelAlphaDual170Scope(brush)
    const originalDual=assertPixelOriginalDual151Resources(brush)
    const tangentWash=hasTangentNormalWash136Scope(brush)
    if(brush.tangentNormal&&brush.behavior?.rendering?.accumulation==='alphaDarken'&&!tangentWash)throw Error('Invalid Tangent Wash136 scope')
    const bristleWash=hasBristleWash135Scope(brush)
    if(brush.bristle&&brush.behavior?.rendering?.accumulation==='alphaDarken'&&!bristleWash)throw Error('Invalid Bristle Wash135 scope')
    const particleWash=hasParticleWideScope(brush)&&brush.behavior?.rendering?.accumulation==='alphaDarken'||hasParticleWash134Scope(brush)||brush.version===212&&mask190
    if(brush.particle&&brush.behavior?.rendering?.accumulation==='alphaDarken'&&!particleWash)throw Error('Invalid Particle Wash134 scope')
    const wash=hasSprayWash133Scope(brush)||usesNativeSketchSpray(brush)&&!!brush.spray&&brush.behavior?.rendering?.accumulation==='alphaDarken'||particleWash||bristleWash||tangentWash
    if(wash&&!particleWash&&!bristleWash&&!tangentWash&&!isBrushSpray(brush.spray))throw Error('Invalid Spray Wash133 population metadata')
    if(brush.spray&&brush.behavior?.rendering?.accumulation==='alphaDarken'&&!wash)throw Error('Invalid Spray Wash133 scope')
    if(textureWash180&&!paletteBound)return undefined
    const gradient=!!brush.tip.animation&&!!brush.tip.color&&'gradient'in brush.tip.color
    if(gradient){if(!usesNativeSketchSpray(brush))pixelOriginalRgbaFrames(brush,mask190);if(!paletteBound)return undefined}
    const lightness=assertEqualLightnessGih123(brush,mask190)||assertUnequalLightnessGih124(brush,mask190)
    const hatchingImage=!!brush.hatching&&!!brush.tip.imageSampling&&(brush.version===263||brush.version===195||brush.version===265||brush.version===267)
    if(!hatchingImage&&!wideRandom&&!textureWash180&&!textureWash171&&!bitmapFilter&&!alphaDual&&!originalDual&&!wash&&!lightness&&!gradient&&(brush.version<122||!isIndependentDrawingAnglePair(brush)))return undefined
    if(wash&&brush.tip.kind==='bitmap'){const ids=brush.tip.animation?.frames??[brush.tip.mask!];for(const id of ids){const side=Math.sqrt(importedAssetPixels(id).length);if(!Number.isInteger(side)||side<2||side>2048||(side&(side-1))!==0)throw Error('Spray Wash frame is not canonical')}}
    const resources=streamingMaskResources(brush,existing??brushPreparationResources(bitmapFilter&&brush.version!==195&&!usesNativeFilterMask(brush)?{...brush,model:'stamp'}:brush),this.imageDimensionLimit())
    if(!wideRandom&&!textureWash180&&!textureWash171&&!bitmapFilter&&!alphaDual&&!originalDual&&!wash&&!lightness&&!gradient&&!resources.some(resource=>resource.nativeImage))return undefined
    // Borrowed source metadata only: no derivative or upload before admission.
    for(const resource of resources){
      const image=resource.nativeImage
      if(!image)continue
      const side=Math.sqrt(importedAssetPixels(resource.id).length),rect=image.rect
      if(!Number.isInteger(side)||side<2||side>2048||(side&(side-1))!==0)throw Error('DrawingAngle image source plane is not canonical')
      if(!Number.isInteger(rect.x)||!Number.isInteger(rect.y)||!Number.isInteger(rect.width)||!Number.isInteger(rect.height)||rect.x<0||rect.y<0||rect.width<1||rect.height<1||rect.x+rect.width>side||rect.y+rect.height>side)throw Error('DrawingAngle image source rectangle exceeds its asset')
    }
    const limit=this.imageDimensionLimit()
    assertNativeImageAdmission(resources,limit)
    if(hatchingImage){if(!resources.some(r=>r.nativeImage))throw Error('Hatching image bank missing');if(!Number.isFinite(limit)||resources.some(r=>!r.grain&&r.id.startsWith('asset:')&&Math.sqrt(importedAssetPixels(r.id).length)>limit))throw Error('Hatching image exceeds GPU dimensions');if(brushPreparationBytes(resources,id=>id.startsWith('asset:')?Math.sqrt(importedAssetPixels(id).length):256)+brushPreparationTransientBytes(resources)>BRUSH_PREPARATION_BYTES)throw Error('Hatching image bank exceeds brush texture budget')}
    if(wideRandom){if(!Number.isFinite(limit)||resources.some(r=>!r.grain&&r.id.startsWith('asset:')&&Math.sqrt(importedAssetPixels(r.id).length)>limit))throw Error('Wide GIH frame exceeds GPU dimensions');if(brushPreparationBytes(resources,id=>id.startsWith('asset:')?Math.sqrt(importedAssetPixels(id).length):256)+brushPreparationTransientBytes(resources)>BRUSH_PREPARATION_BYTES)throw Error('Wide GIH bank exceeds brush texture budget')}
    if (wash) {
      const oversizedMask = resources.some(resource =>
        !resource.grain && resource.id.startsWith('asset:') &&
        Math.sqrt(importedAssetPixels(resource.id).length) > limit)
      if (!Number.isFinite(limit) || oversizedMask) throw Error('Spray Wash mask exceeds GPU dimensions')
    }
    if(textureWash180||textureWash171||bitmapFilter||lightness||originalDual||alphaDual){
      if(!Number.isFinite(limit)||resources.some(r=>r.materialGroup&&r.materialGroup.size>limit))throw Error('Lightness123 bank exceeds GPU dimensions')
      const oversizedSpray = wash && brush.spray && isLargeStaticAlphaGroup(brush, resources, limit)
      if(!oversizedSpray && brushPreparationBytes(resources,id=>id.startsWith('asset:')?Math.sqrt(importedAssetPixels(id).length):256)+brushPreparationTransientBytes(resources)>BRUSH_PREPARATION_BYTES)throw Error('Lightness123 bank exceeds the brush texture budget')
    }
    if(wash && !brushSelectionFitsBudget(brush,resources,limit))throw Error('Spray Wash bank exceeds the brush texture budget')
    return resources
  }
  private acquireRecordedStampResources(resources:readonly BrushPreparationResource[],prepare:boolean,brush?:BrushDescriptor,filteredGradient=false,streaming=false):()=>void {
    const plan = brushTextureLeasePlan(resources, 'stamp')
    const exclusive = brush?.spray && isLargeStaticAlphaGroup(brush, resources, this.imageDimensionLimit())
    const release = streaming ? this.textures.lease(plan) : this.textures.leaseRequired(plan, exclusive)

    try{
      if(prepare){
        if((brush?.version===195||brush?.version===209||brush?.version===273)&&brush.tangentNormal?.sharpnessChecked){if(brush.tangentNormal.alphaDarken)this.prepareTangentWashLines();else this.prepareSketchLines()}
        if(brush?.markerComposite)this.prepareMarkerComposite(brush.markerComposite)
        const pathComposite=brush?.experiment?.composite??brush?.curveTrace?.composite??brush?.cloneSourceOrigin?.composite
        if(pathComposite==='dissolve')this.prepareGreaterComposite198()
        else if(pathComposite){
          this.prepareCompositeEffects()
          this.preparePixelModulo(pathComposite)
        }
        if(brush?.particle?.composite==='dissolve')this.prepareGreaterComposite198()
        else if(brush?.particle?.composite){this.prepareCompositeEffects();this.preparePixelModulo(brush.particle.composite)}
        if(brush&&usesNativeSketchSpray(brush)){this.prepareCompositeEffects(true);if(brush.sketch){this.prepareSketchLines();if(brush.behavior?.rendering?.accumulation==='alphaDarken')this.prepareBristleWash()}if(brush.spray){this.prepareSprayShapes();this.prepareSprayImages();this.prepareSpraySources(false,true);this.prepareSpraySources(true,true)}}
        if(brush&&usesNativePixelMaterials(brush)){
          this.prepareStampEffects(usesFilteredPixelGradient(brush),textureMaterialVariant(brush,true))
          const child=brush.behavior?.dual?.brush;if(child&&usesFilteredPixelGradient(child))this.prepareStampEffects(true)
        }
        else if(brush&&hasTextureGradientWash180Scope(brush))this.prepareStampEffects(false,'gradient')
        else if(brush&&hasTextureLightnessWash171Scope(brush))this.prepareStampEffects(false,true)
        else if(filteredGradient)this.prepareStampEffects(true)
        else if(brush&&brushUsesStampEffects(brush))this.prepareStampEffects()
        const dual=brush?.behavior?.dual
        const materialChild=dual?.sampling==='independent'?dual.brush:undefined
        if(materialChild?.texture?.material)this.prepareStampEffects(usesFilteredPixelGradient(materialChild),materialChild.texture.material.kind==='gradient'?'gradient':true)
        if(resources.some(resource=>resource.nativeImage))this.prepareIntegerImages()
        if(brush&&!hasSprayWash133Scope(brush)&&(brush.tip.kind==='procedural'||brush.behavior?.dual?.brush.tip.kind==='procedural'))this.prepareProcedural()
        for(const resource of resources)if(resource.painter==='stamp'&&!this.hasPreparedTexture(resource))this.prepareTexture(resources,resource)
      }
      if(resources.some(resource=>resource.painter==='stamp'&&!this.hasPreparedTexture(resource)))throw Error('Recorded stamp bank is not prepared')
      return release
    }catch(error){try{release()}catch{/* Preserve primary, including undefined. */}throw error}
  }
  /** Existing recorded dispatch calls this BEFORE any gesture/target mutation.
   * Ordinary brushes remain no-op; selected RAF preparation is unchanged. */
  prepareRecordedStampResources(brush:BrushDescriptor):void {
    const cloneComposite=brush.cloneSourceOrigin?.composite
    if(cloneComposite==='dissolve')this.prepareGreaterComposite198()
    else if(cloneComposite){this.prepareCompositeEffects();this.preparePixelModulo(cloneComposite)}
    const curveComposite=brush.curveTrace?.composite
    if(brush.curveTrace&&(curveComposite||brush.behavior?.rendering?.blendMode!=='normal'||brush.behavior?.rendering?.accumulation==='alphaDarken')){
      this.prepareBristleWash()
      if(curveComposite==='dissolve')this.prepareGreaterComposite198()
      else if(curveComposite){this.prepareCompositeEffects();this.preparePixelModulo(curveComposite)}
    }
    const hatchingComposite=brush.hatching?.composite
    if(hatchingComposite==='dissolve')this.prepareGreaterComposite198()
    else if(hatchingComposite){this.prepareCompositeEffects();this.preparePixelModulo(hatchingComposite)}
    const bristleComposite=brush.bristle?.composite
    if(bristleComposite){
      this.prepareBristleWash()
      if(bristleComposite==='dissolve')this.prepareGreaterComposite198()
      else{this.prepareCompositeEffects();this.preparePixelModulo(bristleComposite)}
    }
    const resources=this.recordedStampResources(brush)
    if(!resources)return
    const streaming=isStreamingMaskBrush(brush)&&resources.length<brushPreparationResources(brush).length
    this.acquireRecordedStampResources(resources,true,brush,false,streaming)()
  }
  /** Keep a selected wide Mask190 bank pinned until asynchronous preparation
   * finishes; a conflicting live owner must fail before the first upload. */
  leaseSelectedWideMaskResources(resources:readonly BrushPreparationResource[]):()=>void {
    return this.textures.leaseRequired(brushTextureLeasePlan(resources,'stamp'))
  }
  initGL():void {this.soakGather?.reset();this.colorEpoch={};this.maximumImageSide=undefined;this.behavior.releaseBristleSaturation();this.textures.clear(true);this.saturationResources.reset();this.behavior.initGL()}
  destroy():void {
    this.colorEpoch={}
    let failed=false,primary:unknown
    const cleanup=(fn:()=>void)=>{try{fn()}catch(error){if(!failed){failed=true;primary=error}}}
    cleanup(()=>this.soakGather?.reset())
    cleanup(()=>this.behavior.destroy())
    cleanup(()=>this.textures.clear());this.saturationResources.reset()
    if(this.ownsMipCache)cleanup(()=>this.materialMips.clear())
    if(failed)throw primary
  }
  finish(scratch:BehaviorScratch,endpoint?:Dab & {baseSize:number}):void {
    const binding=this.particle212Bindings.get(scratch)
    if(!binding){this.behavior.finish(scratch,endpoint);return}
    const owner=this.ctx.particle212Staging?.();if(!owner)throw Error('Particle212 staging owner unavailable')
    const result=paintParticle212DiscoverTiles({...binding,...owner,painter:this.behavior,dabs:[],finish:true,endpoint})
    this.particle212Bindings.delete(scratch)
    this.particle212CheckCleanup(result)
  }
  private particle212CheckCleanup(result:ReturnType<typeof paintParticle212DiscoverTiles>):void {
    if(!result.cleanupErrors.length&&!result.unresolved.size)return
    const error=new Particle212StageFailure(Error('Particle212 published with unresolved cleanup'),result.stage,result.cleanupErrors,true,false)
    error.unresolved=result.unresolved;error.retainedReservation=result.retainedReservation;throw error
  }
  paint(target:ILayerBuffer,dabs:Dab[],preset:PencilPreset,stamp:{brush:BrushDescriptor;pressure:BrushPressureSettings},color:[number,number,number],scratch:BehaviorScratch,_previous:Dab|undefined,execution?:BrushExecutionContext,runtime?:CanonicalBeginRuntime,generatorSecondaryInput264?:readonly Dab[]):void|CanonicalBeginPaintResult {
    const brush=stamp.brush
    const effectiveErase=!!brush.behavior?.erase
    assertRecordedPen188Inputs(brush,dabs)
    if(brush.version===212&&this.ctx.particle212Staging){
      if(!dabs.length)return
      if(!hasParticleMask212Candidate(brush)||!(target instanceof TiledLayerBuffer)||!(scratch instanceof RibbonStrokeScratch))throw Error('Invalid Particle212 public staging scope')
      const identity=JSON.stringify({brush,preset,pressure:stamp.pressure,color,execution}),previous=this.particle212Bindings.get(scratch)
      if(previous&&(previous.target!==target||previous.identity!==identity))throw Error('Particle212 staged binding changed')
      const owner=this.ctx.particle212Staging()
      const anchor=dabs[dabs.length-1]??previous?.anchor
      if(!anchor)throw Error('Particle212 requires a dab')
      const binding={target,scratch,brush,preset,pressure:stamp.pressure,color,execution,identity,anchor:{x:anchor.x,y:anchor.y}}
      const result=paintParticle212DiscoverTiles({...binding,...owner,painter:this.behavior,dabs})
      this.particle212Bindings.set(scratch,binding);this.particle212CheckCleanup(result)
      return
    }
    if(brush.bristle?.version===1&&brush.bristle.initialization){
      if(!hasBristleInitializationScope(brush))throw Error('Invalid Bristle initialization scope')
      if(dabs.length){
        assertBrushSourceInputs(brush,dabs)
        const previous=scratch.brushBehavior?.previous
        assertBristleInitializationSize140(scratch.brushBehavior?.bristle?.initialization,previous?[previous,...dabs]:dabs)
        if(!scratch.brushBehavior?.bristle?.initialization&&hasBristleSource143Scope(brush))assertBristleSource143Ready(brush)
      }
    }
    if(brush.bristle?.version===2&&brush.bristle.soak){
      if(!hasBristleSoak139Scope(brush))throw Error('Invalid Bristle Soak139 scope')
      if(brush.bristle.soak.resizePolicy==='mask-population-v1'&&dabs.length){
        assertBrushSourceInputs(brush,dabs)
        const previous=scratch.brushBehavior?.previous
        assertBristleInitializationSize140(scratch.brushBehavior?.bristle?.initialization,previous?[previous,...dabs]:dabs)
      }
      if(brush.version===195&&dabs.length&&!scratch.brushBehavior?.bristle?.soak){
        if(!runtime)throw Error('Bristle195 requires canonical BEGIN runtime')
        const initial=this.prepareBristleInitial195(target,dabs.find(isBristleAnchor139)??dabs[0],runtime.binding.userId,runtime.binding.strokeId,stamp,execution,runtime,scratch)
        if(initial.kind==='notReady')return{...initial,acceptedDabs:0}
      }
      const valid=brush.version===195?dabs:dabs.filter(d=>Number.isFinite(d.size)&&d.size>0),state=scratch.brushBehavior,oldAnchor=state?.bristle?.previous
      const previous=oldAnchor?{...(state?.previous??valid[0]??_previous!),...oldAnchor}:_previous
      const line=firstBristleLine139(valid,previous)
      if(line){
        if(!runtime)throw Error('Bristle Soak requires canonical BEGIN runtime')
        const ready=this.prepareBristleSoakGesture(target,line,runtime.binding.userId,runtime.binding.strokeId,stamp,execution,runtime,scratch)
        if(ready.kind==='notReady')return{...ready,acceptedDabs:0}
      }
      if(state?.bristle?.soak&&(!runtime||canonicalBeginBindingKey(state.bristle.soak.binding)!==canonicalBeginBindingKey(runtime.binding)))return{kind:'notReady',reason:'prefix',retryKey:(runtime?.binding.prefixKey??'missing')+':bristle-soak',acceptedDabs:0}
      if(valid.length)this.behavior.paint(target,valid,preset,normalizeBrush(brush),stamp.pressure,color,scratch,false,undefined,execution)
      return{kind:'painted',acceptedDabs:dabs.length}
    }
    this.behavior.paint(target,dabs,preset,normalizeBrush(brush),stamp.pressure,color,scratch,false,undefined,execution,effectiveErase,runtime,undefined,undefined,undefined,false,generatorSecondaryInput264)
  }
prepareCloneBeginGesture(target:ILayerBuffer,first:Dab,userId:string,strokeId:string,paint:{brush:BrushDescriptor;pressure:BrushPressureSettings},execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime,scratch:BehaviorScratch):CanonicalBeginPrepareResult{
 return this.behavior.prepareCloneBeginGesture(target,first,userId,strokeId,paint,execution,runtime,scratch)
}
cloneBeginBinding(scratch:BehaviorScratch):CanonicalBeginBinding|undefined{return this.behavior.cloneBeginBinding(scratch)}
invalidateCloneBegin(scratch:BehaviorScratch):void{this.behavior.invalidateCloneBegin(scratch)}

  prepareBristleSoak(brush:BrushDescriptor):void {
    if(brush.version===195&&!hasStationary195Scope(brush))throw Error('Invalid whole stationary195 preparation scope')
    if(!hasBristleSoak139Scope(brush)||brush.bristle?.version!==2)throw Error('Invalid Bristle Soak139 scope')
    this.prepareBristleInk(brush.bristle.ink,brush.bristle.antialias,brush.bristle.compositing,brush)
    ;(this.soakGather??=new BristleSoakGather139(this.ctx.gl)).prepare()
  }
  prepareFilterSmudge147(brush?:BrushDescriptor):void{if(brush?.version===195&&!hasStationary195Scope(brush))throw Error('Invalid whole stationary195 preparation scope');if(brush?.filter&&'maskPolicy'in brush.filter)this.prepareRecordedStampResources(brush);this.behavior.prepareFilterSmudge147(brush)}
  prepareFilterBeginGesture(target:ILayerBuffer,first:Dab,userId:string,strokeId:string,paint:{brush:BrushDescriptor;pressure:BrushPressureSettings},execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime,scratch:BehaviorScratch):CanonicalBeginPrepareResult{if(paint.brush.filter&&'maskPolicy'in paint.brush.filter){const resources=this.recordedStampResources(paint.brush)!;if(resources.some(r=>r.painter==='stamp'&&!this.hasPreparedTexture(r)))throw Error('Filter169 mask bank is not prepared')}return this.behavior.prepareFilterBeginGesture(target,first,userId,strokeId,paint,execution,runtime,scratch)}
  filterBeginBinding(scratch:BehaviorScratch):CanonicalBeginBinding|undefined{return this.behavior.filterBeginBinding(scratch)}
  invalidateFilterBegin(scratch:BehaviorScratch):void{this.behavior.invalidateFilterBegin(scratch)}
  prepareSprayBeginGesture(target:ILayerBuffer,first:Dab,userId:string,strokeId:string,paint:{brush:BrushDescriptor;pressure:BrushPressureSettings},execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime,scratch:BehaviorScratch):CanonicalBeginPrepareResult{return this.behavior.prepareSprayBeginGesture(target,first,userId,strokeId,paint,execution,runtime,scratch)}
  sprayBeginBinding(scratch:BehaviorScratch):CanonicalBeginBinding|undefined{return this.behavior.sprayBeginBinding(scratch)}
  invalidateSprayBegin(scratch:BehaviorScratch):void{this.behavior.invalidateSprayBegin(scratch)}
  bristleSoakBinding(scratch:BehaviorScratch):CanonicalBeginBinding|undefined{return scratch.brushBehavior?.bristle?.soak?.binding}
  invalidateBristleSoak(scratch:BehaviorScratch):void {if(this.bristleSoakBinding(scratch))scratch.brushBehavior=undefined}
  prepareBristleSoakGesture(target:ILayerBuffer,line:BristleFirstLine139,userId:string,strokeId:string,paint:{brush:BrushDescriptor;pressure:BrushPressureSettings},execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime,scratch:BehaviorScratch):CanonicalBeginPrepareResult {
    if(!firstBristleLine139([line.previous,line.current]))throw Error('Bristle Soak requires an actual positive pair')
    return this.prepareBristleSoakPalette139(target,line.previous,line.current,userId,strokeId,paint,execution,runtime,scratch)
  }
  prepareBristleInitial195(target:ILayerBuffer,anchor:Dab,userId:string,strokeId:string,paint:{brush:BrushDescriptor;pressure:BrushPressureSettings},execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime,scratch:BehaviorScratch):CanonicalBeginPrepareResult {
    execution=mask190RootExecution(paint.brush,execution)
    if(paint.brush.version!==195||!hasBristleSoak139Scope(paint.brush)||runtime.capability!=='bristleSoak139'||runtime.binding.userId!==userId||runtime.binding.strokeId!==strokeId)throw Error('Invalid Bristle195 initial BEGIN')
    assertBrushSourceInputs(paint.brush,[anchor]);assertBrushExecutionContext(paint.brush,execution)
    if(scratch.brushBehavior)assertSameBrushExecutionContext(scratch.brushBehavior.execution,execution)
    if(scratch.brushBehavior?.bristle?.soak||scratch.canonicalSource&&!isBristleAnchor139(anchor)){const binding=scratch.brushBehavior?.bristle?.soak?.binding??scratch.canonicalSource!.binding;if(canonicalBeginBindingKey(binding)!==canonicalBeginBindingKey(runtime.binding))throw Error('Bristle195 BEGIN changed');return{kind:'ready'}}
    if(isBristleAnchor139(anchor))return this.prepareBristleSoakPalette139(target,anchor,undefined,userId,strokeId,paint,execution,runtime,scratch)
    if(!this.ctx.openCanonicalBegin||!this.ctx.acquireSprayScratch||!this.ctx.reserveCanonicalBeginSource)throw Error('Bristle195 source owner unavailable')
    const initialization=paint.brush.bristle?.version===2&&paint.brush.bristle.soak?.resizePolicy==='mask-population-v1'?buildBristleInitialization140(paint.brush,assertBristleInitializationSize140(undefined,[anchor])):undefined
    const opened=this.ctx.openCanonicalBegin(target,runtime.binding,'bristleSoak139');if(opened.kind==='notReady')return opened
    const captured=CanonicalBeginSource.capture(target,runtime.binding,opened.view,(w,h)=>this.ctx.acquireSprayScratch!(w,h),bytes=>this.ctx.reserveCanonicalBeginSource!(runtime.binding,bytes),()=>this.ctx.canonicalResourcesReleased?.(),'bristleSoak139')
    if(captured.kind==='notReady')return captured
    const state=scratch.brushBehavior??beginBrushBehavior(anchor,execution)
    if(initialization)state.bristle={...(state.bristle??{ordinal:0,oldPressure:1,ends:[]}),initialization,ink:initialization.hairs.length?createBristleInkState(initialization.hairs.length):undefined}
    scratch.brushBehavior=state;scratch.canonicalSource=captured.owner;return{kind:'ready'}
  }
  private prepareBristleSoakPalette139(target:ILayerBuffer,anchor:Dab,current:Dab|undefined,userId:string,strokeId:string,paint:{brush:BrushDescriptor;pressure:BrushPressureSettings},execution:BrushExecutionContext|undefined,runtime:CanonicalBeginRuntime,scratch:BehaviorScratch):CanonicalBeginPrepareResult {
    const brush=paint.brush,binding=runtime.binding
    execution=mask190RootExecution(brush,execution)
    if(!hasBristleSoak139Scope(brush)||runtime.capability!=='bristleSoak139'||userId!==binding.userId||strokeId!==binding.strokeId||!isBristleAnchor139(anchor))throw Error('Invalid Bristle Soak BEGIN identity')
    assertBrushSourceInputs(brush,current?[anchor,current]:[anchor]);assertBrushExecutionContext(brush,execution)
    this.behavior.assertBristleSoakPrepared139(brush);this.soakGather?.assertPrepared()
    if(!this.soakGather||!this.ctx.openCanonicalBegin||!this.ctx.acquireSprayScratch)throw Error('Bristle Soak source/gather owner is unavailable')
    if(scratch.brushBehavior)assertSameBrushExecutionContext(scratch.brushBehavior.execution,execution)
    const existing=scratch.brushBehavior?.bristle?.soak
    const resize=brush.bristle?.version===2&&brush.bristle.soak?.resizePolicy==='mask-population-v1'
    const previousAnchor=scratch.brushBehavior?.previous
    const sourceSize=resize?assertBristleInitializationSize140(scratch.brushBehavior?.bristle?.initialization,previousAnchor?[previousAnchor,anchor,...(current?[current]:[])]:[anchor,...(current?[current]:[])]):undefined
    if(existing)return canonicalBeginBindingKey(existing.binding)===canonicalBeginBindingKey(binding)?{kind:'ready'}:{kind:'notReady',reason:'prefix',retryKey:binding.prefixKey+':bristle-soak'}
    const prior=scratch.brushBehavior
    if(prior?.bristle?.ordinal&&!scratch.canonicalSource)throw Error('Bristle Soak capture after accepted line is forbidden')
    const initialization=resize?buildBristleInitialization140(brush,sourceSize!):undefined
    const points=bristleSoakPoints139(brush,anchor,initialization),frozen=scratch.canonicalSource
    if(frozen&&(frozen.capability!=='bristleSoak139'||frozen.target!==target||canonicalBeginBindingKey(frozen.binding)!==canonicalBeginBindingKey(binding)))throw Error('Bristle195 frozen source identity changed')
    const opened=frozen?{kind:'ready' as const,view:{binding:frozen.binding,tiles:frozen.tiles,assertCurrent:()=>frozen.assertCurrent(),release:()=>{if(scratch.canonicalSource===frozen)scratch.canonicalSource=undefined;frozen.release()}}}:this.ctx.openCanonicalBegin(target,binding,'bristleSoak139')
    if(opened.kind==='notReady')return opened
    let failed=false,primary:unknown,rgba:Uint8Array|undefined
    try{
      if(canonicalBeginBindingKey(opened.view.binding)!==canonicalBeginBindingKey(binding))throw Error('Bristle Soak source authority mismatch')
      rgba=points.length?this.soakGather.gather(opened.view,points,()=>this.ctx.acquireSprayScratch!(64,64)):new Uint8Array(0)
      if(resize&&rgba.length!==points.length*4)throw Error('Bristle resized palette population mismatch')
      opened.view.assertCurrent()
    }catch(error){failed=true;primary=error}
    finally{try{opened.view.release()}catch(error){if(!failed){failed=true;primary=error}}}
    if(failed)throw primary
    if(scratch.brushBehavior!==prior)throw Error('Bristle Soak owner changed during capture')
    // Publish only after successful gather, authority checks AND source release.
    const state=prior??beginBrushBehavior(anchor,execution)
    const bristle=state.bristle??{ordinal:0,oldPressure:1,ends:[]}
    state.bristle={...bristle,...(initialization?{initialization,ink:initialization.hairs.length?createBristleInkState(initialization.hairs.length):undefined}:{}),soak:{binding:structuredClone(binding),rgba:rgba!}}
    scratch.brushBehavior=state
    return{kind:'ready'}
  }
  paintMask(target:Pick<ILayerBuffer,'resolveForPaint'|'markContentPainted'>,dabs:Dab[],brush:BrushDescriptor,pressure:boolean,scratch:BehaviorScratch,sizeMultiplier:number,execution?:BrushExecutionContext):void {
    this.behavior.paint(target,dabs,{opacity:1,hardness:1,sizeMultiplier},normalizeBrush(brush),{size:true,opacity:pressure},[1,1,1],scratch,false,undefined,execution)
  }

  hasPreparedTexture(resource: BrushPreparationResource): boolean {
    return resource.bristleSaturation?this.saturationResources.ready(resource.bristleSaturation):this.textures.get(brushTextureResourceKey(resource)) !== undefined
  }

  prepareFilter():void{this.behavior.prepareFilter()}
  preparePolygon():void{this.behavior.preparePolygon()}
  prepareExperimentPatternPrograms():void{this.behavior.prepareExperimentPattern()}
  prepareExperimentPattern(brush:BrushDescriptor,pattern:BrushPattern|undefined):void{
    if(!hasExperimentCurrentPattern158Scope(brush)||!isBrushPattern(pattern))throw Error('Experiment158 requires a captured pattern or none')
    const resources=bindBrushPattern(brushPreparationResources(brush),pattern)
    assertNativeImageAdmission(resources,this.imageDimensionLimit())
    const release=this.textures.leaseRequired(brushTextureLeasePlan(resources,'stamp'))
    let failed=false
    try{this.behavior.prepareExperimentPattern();for(const resource of resources)if(resource.painter==='stamp'&&!this.hasPreparedTexture(resource))this.prepareTexture(resources,resource)}catch(error){failed=true;throw error}finally{if(failed){try{release()}catch{/* Preserve first error. */}}else release()}
  }
  prepareColorSourcePattern(brush:BrushDescriptor,pattern:BrushPattern|undefined):void{
    if(!brushCapturesColorSourcePattern(brush)||!isBrushPattern(pattern))throw Error('Pattern colour source requires a captured pattern or none')
    const resources=bindBrushPattern(brushPreparationResources(brush),pattern)
    assertNativeImageAdmission(resources,this.imageDimensionLimit())
    const release=this.textures.leaseRequired(brushTextureLeasePlan(resources,'stamp'))
    let failed=false
    try{for(const resource of resources)if(resource.painter==='stamp'&&!this.hasPreparedTexture(resource))this.prepareTexture(resources,resource)}catch(error){failed=true;throw error}finally{if(failed){try{release()}catch{/* Preserve first error. */}}else release()}
  }
  prepareHatching(noisy=false):void{this.behavior.prepareHatching(noisy)}
  prepareCloneHealing152():void{this.behavior.prepareCloneHealing152()}
  prepareClone():void{this.behavior.prepareClone()}
  prepareBristleInk(settings:BristleInkSettings,antialias:boolean,compositing:boolean,brush?:BrushDescriptor):void{
    if(settings.useSaturation){
      if(brush?.bristle?.version!==2||brush.bristle.ink!==settings)throw Error('Compiled Bristle saturation descriptor is required')
      const resources=brushPreparationResources(brush)
      assertNativeImageAdmission(resources,this.imageDimensionLimit())
      this.saturationResources.prepare(brush.bristle,resources.map(brushTextureResourceKey))
    }
    this.behavior.prepareBristleInk(settings,antialias,compositing,brush?.bristle)
  }
  prepareBristleRequests():void{this.behavior.prepareBristleRequests()}
  prepareBristleNativeAA142():void{this.behavior.prepareBristleNativeAA142()}
  prepareTangentWashLines():void{this.behavior.prepareTangentWashLines()}
  prepareSketchLines():void{this.behavior.prepareSketchLines()}
  private prepareGridComposite(brush:BrushDescriptor|undefined):void{
    const operator=brush?.grid?.composite
    if(operator==='dissolve')this.prepareGreaterComposite198()
    else if(operator){this.prepareCompositeEffects();this.preparePixelModulo(operator)}
  }
  prepareGridWash(brush?:BrushDescriptor):void{
    const resources:BrushPreparationResource[]=[{id:'cloud',grain:true,painter:'stamp'},{id:'grit',grain:true,painter:'stamp'}]
    const release=this.textures.leaseRequired(brushTextureLeasePlan(resources,'stamp'))
    let failed=false
    try{this.prepareGridComposite(brush);this.behavior.prepareGridWash();for(const resource of resources)if(!this.hasPreparedTexture(resource))this.prepareTexture(resources,resource)}catch(error){failed=true;throw error}finally{try{release()}catch(error){if(!failed)throw error}}
  }
  assertGridWashPrepared():void{this.behavior.assertGridWashPrepared()}
  presentColorSmudgeWash(...args:Parameters<BrushBehaviorPainter['presentColorSmudgeWash']>):void{this.behavior.presentColorSmudgeWash(...args)}
  presentGridRequest(...args:Parameters<BrushBehaviorPainter['presentGridRequest']>):void{
    this.prepareGridWash(args[4])
    const borrowed=this.borrowRequestWash()
    try{this.behavior.presentGridRequest(...args)}finally{borrowed.release()}
  }
  borrowRequestWash():BorrowedGridWash{
    const resources:BrushPreparationResource[]=[{id:'cloud',grain:true,painter:'stamp'},{id:'grit',grain:true,painter:'stamp'}]
    const release=this.textures.leaseRequired(brushTextureLeasePlan(resources,'stamp'))
    try{if(resources.some(resource=>!this.hasPreparedTexture(resource)))throw Error('Grid Wash composite resources were not prepared');return{...this.behavior.borrowGridWash(),release}}
    catch(error){try{release()}catch{/* Preserve primary. */}throw error}
  }
  prepareParticleWash():void{this.behavior.prepareParticleWash()}
  prepareBristleWash():void{this.behavior.prepareBristleWash()}
  prepareSprayShapes():void { this.behavior.prepareSprayShapes() }
  prepareSpraySources(wash=false,native194=false):void{this.behavior.prepareSpraySources(wash,native194)}
  prepareSprayImages():void {this.behavior.prepareSprayImages()}
  prepareCircleBand(): void { this.behavior.prepareCircleBand() }
  prepareProcedural(): void { this.behavior.prepareProcedural() }
  private imageDimensionLimit(): number { return this.maximumImageSide ??= this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number }
  prepareStampEffects(filteredGradient=false,textureLightness:TextureMaterialVariant=false):void{this.imageDimensionLimit();this.behavior.prepareStampEffects(filteredGradient,textureLightness)}
  prepareMarkerComposite(mode:MarkerComposite):void{
    const program=markerCompositeProgram(mode)
    if(program==='greater198')this.prepareGreaterComposite198()
    else this.prepareCompositeEffects(program==='native194')
    this.preparePixelModulo(mode)
  }
  preparePixelModulo(mode:unknown):void{this.behavior.preparePixelModulo(mode)}
  prepareCompositeEffects(native194=false):void{this.behavior.prepareCompositeEffects(native194)}
  prepareGreaterComposite198():void{this.behavior.prepareGreaterComposite198()}
  prepareAutoNoise():void{this.prepareStampEffects()}
  prepareRadialCurves(): void { this.imageDimensionLimit(); this.behavior.prepareRadialCurves() }
  prepareIntegerImages(): void { this.imageDimensionLimit(); this.behavior.prepareIntegerImages() }
  prepareTexture(group: readonly BrushPreparationResource[], resource: BrushPreparationResource): void {
    if(group.some(r=>r.canvasPattern||r.packedImage||r.gradientSource||r.gradientPalette||r.patternAlpha)){
      const release=this.textures.leaseRequired(brushTextureLeasePlan(group,'stamp'))
      let failed=false
      try{this.prepareTextureOwned(group,resource)}catch(error){failed=true;throw error}finally{if(failed){try{release()}catch{/* Preserve primary, including undefined. */}}else release()}
    }else this.prepareTextureOwned(group,resource)
  }
  private prepareTextureOwned(group:readonly BrushPreparationResource[],resource:BrushPreparationResource):void{
    this.textures.protect(group.map(brushTextureResourceKey))
    if(resource.patternAlpha){
      const key=brushTextureResourceKey(resource);if(this.textures.get(key))return
      const size=resource.patternSize;if(!size)throw Error('Lightness pattern dimensions missing')
      const pixels=textureLightnessPixels(importedAssetPixels(resource.id),importedAssetPixels(resource.patternAlpha),size.width,size.height),side=Math.sqrt(pixels.length/4)
      const entry=uploadBrushTexture(this.gl,[pixels],this.gl.RGBA,this.gl.CLAMP_TO_EDGE,true,{width:side,height:side,nearest:true,straight:true})
      try{this.textures.put(key,entry.texture,entry.bytes)}catch(error){this.gl.deleteTexture(entry.texture);throw error}return
    }
    if(resource.gradientPalette){
      if(!resource.gradientLut)throw Error('Filtered gradient palette is not captured')
      const key=brushTextureResourceKey(resource);if(this.textures.get(key))return
      const pixels=pixelGradientPalettePixels(resource.gradientLut),entry=uploadBrushTexture(this.gl,[pixels],this.gl.RGBA,this.gl.CLAMP_TO_EDGE,false,{width:256,height:1,nearest:true,straight:true})
      try{this.textures.put(key,entry.texture,entry.bytes)}catch(error){this.gl.deleteTexture(entry.texture);throw error}return
    }
    if(resource.bristleSaturation){this.saturationResources.prepare(resource.bristleSaturation,group.map(brushTextureResourceKey));return}
    if(resource.colorPlanes){
      if(resource.gradientMap&&!resource.gradientLut)throw Error('Gradient image requires a captured palette')
      const key=brushTextureResourceKey(resource);if(this.textures.get(key))return
      const packedImage = resource.packedImage
      const plane = (id: string) => {
        const pixels = importedAssetPixels(id)
        return packedImage ? packedTipPixels(packedImage, pixels) : pixels
      }
      const alpha = plane(resource.id), side = Math.sqrt(alpha.length)
      if(resource.gradientMap && !packedImage && side>(resource.gradientSource ? 2048 : 512))throw Error('Pixel gradient side exceeds its sampling limit')
      const pixels = resource.gradientSource
        ? pixelGradientSourcePixels(alpha, plane(resource.colorPlanes[0]), packedImage !== undefined)
        : resource.gradientMap
          ? colorSmudgeGradientTipPixels(alpha, plane(resource.colorPlanes[0]), resource.gradientLut!)
          : colorSmudgeTipPixels(alpha, resource.colorPlanes.map(plane))
      const size = packedImage ? packedTipTextureSize(packedImage) : { width: side, height: side }
      const entry = uploadBrushTexture(this.gl, [pixels], this.gl.RGBA, this.gl.CLAMP_TO_EDGE, false, {...size, checkUpload: packedImage !== undefined, ...(resource.gradientSource ? { straight: true as const } : {})})
      if(resource.gradientSource||packedImage){try{this.textures.put(key,entry.texture,entry.bytes)}catch(error){this.gl.deleteTexture(entry.texture);throw error}}else this.textures.put(key,entry.texture,entry.bytes)
    }else if(resource.grain) this.brushTexture(resource.id as BrushTextureId,resource.discrete,resource.compactPatternSide)
    else this.tipTexture(resource.id as TipMaskId,resource.gray,resource.materialGroup,resource.nativeImage,resource.lookup32,resource.packedImage)
  }

  /** Texture material preflight owns no persistent lease; paint acquires its exact required union. */
  prepareTextureLightness(brush:BrushDescriptor):void{
    if(!usesTextureLightness(brush))return
    const resources=brushPreparationResources(brush);assertNativeImageAdmission(resources,this.imageDimensionLimit())
    const release=this.textures.leaseRequired(brushTextureLeasePlan(resources,'stamp'));let failed=false
    try{this.prepareStampEffects(usesFilteredPixelGradient(brush),true);for(const resource of resources)if(resource.painter==='stamp'&&!this.hasPreparedTexture(resource))this.prepareTexture(resources,resource)}catch(error){failed=true;throw error}finally{if(failed){try{release()}catch{/* Preserve first error. */}}else release()}
  }

  /** Recorded texture palette is bound before any request/state mutation. */
  prepareTextureGradient(brush:BrushDescriptor,execution?:BrushExecutionContext):void{
    if(!usesTextureGradient(brush))return
    assertTextureGradientWash180Planes(brush)
    assertBrushExecutionContext(brush,execution)
    const resources=bindBrushGradient(brushPreparationResources(brush),execution?.brushSource?.gradient)
    if(hasTextureGradientWash180Scope(brush)){const required=this.recordedStampResources(brush,resources,true);if(!required)throw Error('Texture Gradient Wash180 bank missing');this.acquireRecordedStampResources(required,true,brush)();return}
    assertNativeImageAdmission(resources,this.imageDimensionLimit())
    const release=this.textures.leaseRequired(brushTextureLeasePlan(resources,'stamp'));let failed=false
    try{this.prepareStampEffects(usesFilteredPixelGradient(brush),'gradient');for(const resource of resources)if(resource.painter==='stamp'&&!this.hasPreparedTexture(resource))this.prepareTexture(resources,resource)}catch(error){failed=true;throw error}finally{if(failed){try{release()}catch{/* Preserve first error. */}}else release()}
  }

  /** Recorded palette bound before any paint/state mutation; no lazy view upload. */
  preparePixelGradient(brush:BrushDescriptor,execution?:BrushExecutionContext):void{
    if(brush&&usesNativeSketchSpray(brush)){if(!brushUsesGradient(brush))return;assertBrushExecutionContext(brush,execution);const resources=bindBrushGradient(brushPreparationResources(brush),execution?.brushSource?.gradient),required=this.recordedStampResources(brush,resources,true);if(!required)throw Error('Sketch/Spray194 gradient bank missing');this.acquireRecordedStampResources(required,true,brush)();return}
    const mask190=brush.version===265?(prepareLoadedHatchingMask265(brush,!!brush.behavior?.erase),true):brush.version===202?hasNativePixel202Scope(brush):brush.version===195?hasStationary195Scope(brush):usesNativeSketchSpray(brush)?hasSketchSpray194Scope(brush):usesNativeSmudgeFeatures(brush)?hasColorSmudge193Scope(brush):usesNativeFilterMask(brush)?hasFilterMask192Scope(brush):usesNativePixelMaterials(brush)?isTextureCombinations191Scope(brush):hasIndependentMask190Scope(brush)
    if(mask190){
      const components=[brush,...(brush.behavior?.dual?[brush.behavior.dual.brush]:[])]
      if(!components.some(b=>usesPixelOriginalRgba(b)&&!!b.tip.color&&'gradient'in b.tip.color))return
      assertBrushExecutionContext(brush,execution)
      for(const component of components)if(usesPixelOriginalRgba(component))pixelOriginalRgbaFrames(component,true)
      const resources=bindBrushGradient(brushPreparationResources(brush),execution?.brushSource?.gradient)
      const required=this.recordedStampResources(brush,resources,true)
      if(!required)throw Error('Mask190 gradient resource bank is missing')
      this.acquireRecordedStampResources(required,true,brush,true)()
      return
    }
    if(!usesPixelOriginalRgba(brush)||!brush.tip.color||!('gradient'in brush.tip.color))return
    const sensor=!!brush.tip.animation
    if(sensor){pixelOriginalRgbaFrames(brush,mask190);assertBrushExecutionContext(brush,execution)}
    const resources=bindBrushGradient(brushPreparationResources(brush),execution?.brushSource?.gradient)
    if(sensor){
      const required=this.recordedStampResources(brush,resources,true)
      if(!required)throw Error('Bound Gradient125 resource owner is missing')
      this.acquireRecordedStampResources(required,true,brush,true)()
      return
    }
    if(usesFilteredPixelGradient(brush))assertNativeImageAdmission(resources,this.imageDimensionLimit())
    const plan=brushTextureLeasePlan(resources,'stamp'),release=usesFilteredPixelGradient(brush)?this.textures.leaseRequired(plan):this.textures.lease(plan)
    let failed=false
    try{if(usesFilteredPixelGradient(brush))this.prepareStampEffects(true,textureMaterialVariant(brush,usesNativePixelMaterials(brush)));for(const resource of resources)if(resource.painter==='stamp'&&!this.hasPreparedTexture(resource))this.prepareTexture(resources,resource)}catch(error){failed=true;throw error}finally{if(failed&&usesFilteredPixelGradient(brush)){try{release()}catch{/* Preserve primary. */}}else release()}
  }
  private preparedTextureLightness(brush:BrushDescriptor,lut?:string,effectiveErase=false,root?:BrushDescriptor){
    const kind=textureMaterialKind(brush,false,root!==undefined)
    if(!kind)throw Error('Texture material is missing')
    const textureId=textureEraseId(brush.texture,effectiveErase)
    const alpha=effectiveErase&&brush.texture?.eraseId?brush.texture.material?.eraseAlpha:brush.texture?.material?.alpha
    const resource=brushPreparationResources(root??brush,effectiveErase).find(r=>r.patternAlpha===alpha&&r.id===textureId&&r.patternSize?.width===brush.texture?.patternSize?.width&&r.patternSize?.height===brush.texture?.patternSize?.height),epoch=this.colorEpoch
    if(!resource)throw Error('Texture Lightness108 resource is missing')
    const key=brushTextureResourceKey(resource),texture=this.textures.get(key),side=Math.sqrt(importedAssetPixels(resource.id).length)
    if(!texture)throw Error('Texture Lightness108 resource was not prepared')
    const paletteKey=kind==='gradient'?brushTextureResourceKey(bindBrushGradient([{painter:'stamp',id:brush.texture!.id,grain:false,gradientPalette:true}],lut)[0]):undefined,paletteTexture=paletteKey?this.textures.get(paletteKey):undefined
    if(paletteKey&&!paletteTexture)throw Error('Texture gradient palette was not prepared')
    const assertPalette=()=>{if(epoch!==this.colorEpoch||!paletteKey||this.textures.get(paletteKey)!==paletteTexture)throw Error('Texture gradient palette owner was retired')}
    const palette=paletteTexture?{texture:paletteTexture,assertCurrent:assertPalette}:undefined
    return{texture,...(palette?{palette}:{}),width:side,height:side,crop:{x:0,y:0,width:side,height:side},assertCurrent:()=>{if(epoch!==this.colorEpoch||this.textures.get(key)!==texture)throw Error('Texture Lightness108 owner was retired');palette?.assertCurrent()}}
  }
  private preparedSprayMask(id:TipMaskId,bounds?:BrushDescriptor["tip"]["maskBounds"]){
    const key=brushTextureResourceKey({id,grain:false}),texture=this.textures.get(key),epoch=this.colorEpoch
    if(!texture)throw Error('Spray mask was not prepared')
    const side=Math.sqrt(importedAssetPixels(id).length)
    return{texture,width:side,height:side,crop:{x:(bounds?.x??0)*side,y:(bounds?.y??0)*side,width:(bounds?.width??1)*side,height:(bounds?.height??1)*side},assertCurrent:()=>{if(epoch!==this.colorEpoch||this.textures.get(key)!==texture)throw Error('Spray mask owner was retired')}}
  }
  private preparedImage(id:TipMaskId,planes:readonly[string,string,string],bounds?:BrushDescriptor["tip"]["maskBounds"],gradientLut?:string,sampling?:'filteredGray-v1',packedImage?:PackedTipImage){
    const key=brushTextureResourceKey({id,grain:false,colorPlanes:planes,packedImage,...(sampling?{gradientSource:true as const}:gradientLut?{gradientMap:true as const,gradientLut}:{})}),texture=this.textures.get(key),epoch=this.colorEpoch
    if(!texture)throw Error('Spray RGBA image was not prepared')
    const paletteKey=sampling?brushTextureResourceKey({id,grain:false,gradientPalette:true,gradientLut}):undefined,paletteTexture=paletteKey?this.textures.get(paletteKey):undefined
    if(sampling&&!paletteTexture)throw Error('Filtered gradient palette was not prepared')
    const assertPalette=()=>{if(epoch!==this.colorEpoch||!paletteKey||this.textures.get(paletteKey)!==paletteTexture)throw Error('Filtered gradient palette owner was retired')}
    const palette=paletteTexture?Object.freeze({texture:paletteTexture,assertCurrent:assertPalette}):undefined
    const side=Math.sqrt(importedAssetPixels(id).length)
    const { width, height } = packedImage ? packedTipTextureSize(packedImage) : { width: side, height: side }
    return{texture,...(palette?{palette}:{}),width,height,crop:{x:(bounds?.x??0)*width,y:(bounds?.y??0)*height,width:(bounds?.width??1)*width,height:(bounds?.height??1)*height},assertCurrent:()=>{if(epoch!==this.colorEpoch||this.textures.get(key)!==texture)throw Error('Spray RGBA image owner was retired');if(sampling)assertPalette()}}
  }

  private brushTexture(id: BrushTextureId, discrete = false, compactPatternSide?: number): WebGLTexture {
    const key=brushTextureResourceKey({id,grain:true,discrete:discrete?true:undefined,compactPatternSide}), cached=this.textures.get(key)
    if(cached)return cached
    if (compactPatternSide) {
      const source = brushTexturePixels(id)
      const stride = Math.sqrt(source.length)
      const pixels = new Uint8Array(compactPatternSide ** 2)
      for (let row = 0; row < compactPatternSide; row++) {
        pixels.set(source.subarray(row * stride, row * stride + compactPatternSide), row * compactPatternSide)
      }
      const entry = uploadBrushTexture(this.gl,[pixels],this.gl.LUMINANCE,this.gl.CLAMP_TO_EDGE,true,
        {width:compactPatternSide,height:compactPatternSide,nearest:true,checkUpload:true})
      try { this.textures.put(key,entry.texture,entry.bytes) }
      catch (error) { this.gl.deleteTexture(entry.texture); throw error }
      return entry.texture
    }
    const entry=uploadBrushTexture(this.gl,discrete ? [brushTexturePixels(id)] : brushTextureMips(id),this.gl.LUMINANCE,this.gl.REPEAT,discrete)
    this.textures.put(key,entry.texture,entry.bytes)
    return entry.texture
  }

  private tipTexture(id: TipMaskId, gray?: string, materialGroup?: MaterialTextureGroup, nativeImage?: NativeImageResource, lookup32?: true, packedImage?: PackedTipImage): WebGLTexture {
    const key=brushTextureResourceKey({id,grain:false,gray,materialGroup,nativeImage,lookup32,packedImage}), cached=this.textures.get(key)
    if(cached)return cached
    if (packedImage) {
      const size = packedTipTextureSize(packedImage)
      const alpha = packedTipPixels(packedImage, importedAssetPixels(id))
      const pixels = gray ? lightnessMaterialPixels(alpha, packedTipPixels(packedImage, importedAssetPixels(gray))) : alpha
      const format = gray ? this.gl.LUMINANCE_ALPHA : this.gl.LUMINANCE
      const entry = uploadBrushTexture(this.gl, [pixels], format, this.gl.CLAMP_TO_EDGE, false, {...size, checkUpload: true})
      try {
        this.textures.put(key, entry.texture, entry.bytes)
      } catch (error) {
        this.gl.deleteTexture(entry.texture)
        throw error
      }
      return entry.texture
    }
    if (lookup32) {
      const entry=uploadBrushTexture(this.gl,[importedAssetPixels(id)],this.gl.RGBA,this.gl.CLAMP_TO_EDGE,true)
      this.textures.put(key,entry.texture,entry.bytes)
      return entry.texture
    }
    if (nativeImage) {
      const pixels = this.materialMips.get(key, () => [nativeImagePixels(nativeImage, importedAssetPixels(id))])[0]
      const entry = uploadBrushTexture(this.gl, [pixels], this.gl.LUMINANCE, this.gl.CLAMP_TO_EDGE, false, nativeImage)
      this.textures.put(key, entry.texture, entry.bytes)
      return entry.texture
    }
    const levels=materialGroup ? this.materialMips.get(key,()=>materialGroupMips(materialGroup,importedAssetPixels) )
      : gray ? this.materialMips.get(key,()=>lightnessMaterialMips(importedAssetPixels(id),importedAssetPixels(gray))) : tipMaskMips(id)
    const format=materialGroup?.format==='rgba' ? this.gl.RGBA : gray ? this.gl.LUMINANCE_ALPHA : this.gl.LUMINANCE
    const entry=uploadBrushTexture(this.gl,levels,format,this.gl.CLAMP_TO_EDGE)
    this.textures.put(key,entry.texture,entry.bytes)
    return entry.texture
  }
}
