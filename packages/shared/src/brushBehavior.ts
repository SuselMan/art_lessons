import { isBrushCurve, type BrushCurve } from './brushCurves.js'
/** Shared brush behavior schema; built-in defaults are normalized by the engine. */
import type { BrushDescriptor } from './brushes.js'

import {isPixelBinaryMode, type PixelBinaryMode} from './brushPixelBinary.js'
import {isPixelModuloMode, type PixelModuloMode} from './brushPixelModulo.js'

export type BrushBlendMode = PixelBinaryMode | PixelModuloMode | 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'colorBurn' | 'linearBurn' | 'colorDodge' | 'add' | 'subtract' | 'difference' | 'exclusion' | 'softLight' | 'hardLight' | 'divide' | 'linearLight' | 'vividLight' | 'pinLight' | 'hardMix' | 'darkerColor' | 'lighterColor' | 'hue' | 'saturation' | 'color' | 'luminosity' | 'hardMixPhotoshop' | 'kritaHardMix' | 'allanon' | 'grainMerge' | 'grainExtract' | 'negation' | 'additiveSubtractive' | 'arcTangent' | 'geometricMean' | 'parallel' | 'gammaDark' | 'gammaLight' | 'gammaIllumination' | 'glow' | 'reflect' | 'heat' | 'freeze' | 'glowHeat' | 'heatGlow' | 'reflectFreeze' | 'freezeReflect' | 'heatGlowFreezeReflectHybrid' | 'interpolation' | 'interpolation2x' | 'kritaHardMixSofter' | 'lambertLighting' | 'lambertLightingGamma22' | 'pixelGreater' | 'pixelDestinationIn' | 'pixelDestinationAtop' | 'pixelIn' | 'pixelOut' | 'pixelBumpmap' | 'pixelAlphaDarken' | 'pixelMarker' | 'pixelBehind' | 'pixelCopyRed' | 'pixelCopyGreen' | 'pixelCopyBlue' | 'pixelCombineNormal' | 'pixelTangentNormalMap' | 'pixelCopy' | 'hardOverlay' | 'penumbraA' | 'penumbraB' | 'penumbraC' | 'penumbraD' | 'softLightPhotoshop' | 'softLightIFS' | 'softLightPegtop' | 'shadeIFS' | 'fogDarkenIFS' | 'flatLight' | 'superLight' | 'tintIFS' | 'fogLightenIFS' | 'luminositySAI' | 'pNormA' | 'pNormB' | 'easyDodge' | 'easyBurn' | 'hsiColor' | 'hsiHue' | 'hsiSaturation' | 'hsiIncreaseSaturation' | 'hsiDecreaseSaturation' | 'hsiIntensity' | 'hsiIncreaseIntensity' | 'hsiDecreaseIntensity' | 'hsyTint' | 'hsyLuminize' | 'hsyIncreaseSaturation' | 'hsyDecreaseSaturation' | 'hsyIncreaseLuminosity' | 'hsyDecreaseLuminosity' | 'hslColor' | 'hslHue' | 'hslSaturation' | 'hslIncreaseSaturation' | 'hslDecreaseSaturation' | 'hslLightness' | 'hslIncreaseLightness' | 'hslDecreaseLightness' | 'hsvColor' | 'hsvHue' | 'hsvSaturation' | 'hsvIncreaseSaturation' | 'hsvDecreaseSaturation' | 'hsvValue' | 'hsvIncreaseValue' | 'hsvDecreaseValue'
export type BrushDualMaskMode=BrushBlendMode|'hardMixSofterPhotoshop'|'hardMixPhotoshopAlpha'
export type BrushControl = 'pressureIn' | 'perspective' | 'barrelRotation' | 'tangentialPressure' | 'off' | 'pressure' | 'tilt' | 'speed' | 'fade' | 'direction' | 'initialDirection' | 'tiltElevation' | 'kritaTiltElevation' | 'tiltX' | 'tiltY' | 'kritaTiltX' | 'kritaTiltY' | 'kritaXTiltDegrees' | 'kritaYTiltDegrees' | 'kritaDeclination' | 'azimuth' | 'tiltDirection' | 'random' | 'strokeRandom' | 'dabProgress' | 'time' | 'distance'
export interface BrushDynamic {
  /** Bounded one-level native size-like sensor expression. Leaves retain their own curves. */
  combine?: {mode:'product'|'sum'|'max'|'min'|'difference';scaling:BrushDynamic[];additive:BrushDynamic[];constant?:number;policy?:'native-scatter-v1'|'native-hue-v1'|'native-hsv-strength-v1'|'native-darken-v1';absolute?:{locked:boolean;angleOffset:number;curve:BrushCurve}}
  control: BrushControl
  /** Required option-keyed stream for a gesture-constant random sensor. */
  randomStream?: number
  /** Explicit native keyed sensor; mutually exclusive with legacy randomStream. */
  randomSource?: { kind: 'qt5Taus88' | 'qt6Taus88'; key: string } | { kind: 'grafettoSourceTime-v1'; key: string }
  /** Period in logical emitted dabs for dabProgress, milliseconds for time, world pixels for distance. */
  period?: number
  periodic?: boolean
  jitter: number
  minimum: number
  /** Distance in brush diameters. */
  fade?: number
  /** Normalized sparse points or bounded uniform response samples. */
  curve?: BrushCurve
  /** Signed influence; absent retains historical v2 dynamics. */
  strength?: number
}
export type BrushDynamicTarget = 'size' | 'angle' | 'roundness' | 'scatter' | 'count' | 'flow' | 'opacity' | 'hue' | 'saturation' | 'brightness' | 'grainDepth' | 'sharpness' | 'softness' | 'lightnessStrength'
export interface BrushBehavior {
  version: 2
  /** Native Pixel dab reuse tolerances for a deterministic procedural tip. */
  precision?: { level: 1 | 2 | 3 | 4 | 5; auto: boolean; imprecisePosition: boolean; bitmapSize?: { width: number; height: number } }
  /** Explicit per-logical-request random stream. Absence retains legacy coordinate hashing.
   * Recorded sourceSize/sourceScale describe allocation, independently of coverage. */
  sequentialRandom?: { version: 1; kind: 'qt5Taus88'; policy: 'scatterXY' | 'scatterAxes' | 'opacityFlow'; updateSpacingBetweenDabs?: true }
  /** Child-only read of an already recorded primary clock; never a timer. */
  clockRead?: { version: 1; source: 'primary' }
  /** Author-side input law. Raw direction and inserted corner requests are logged
   * once; replay must not consult local cursor history or insert them again.
   * Absence preserves the legacy input pipeline. */
  strokeInput?: { version: 1; initialDirection: 'cursorHistory'; fanCorners?: { stepDegrees: number } }
  /** Author distance/time request scheduling. Rate is dabs/second.
   * Version1 retains its historical Rate grammar. Version2 keeps the host
   * scheduler separate from the engine's resolved rate (missing defaults1/20)
   * and is admitted only by a whole native root195. Callback policy is derived
   * from the paint family, never serialized as an arbitrary selector. */
  timing?: { version: 1; rate: number; ignoreDistanceSpacing: boolean; rateDynamics?: BrushDynamic[] } | {
    version: 2
    rate: number
    hostRate: number
    updateSpacingBetweenDabs: boolean
    ignoreDistanceSpacing: boolean
    /** Legacy Deform host timer refreshes spacing but has no paintop timer. */
    hostOnly?: true
    rateDynamics?: BrushDynamic[]
  }
  /** View/widget coordinates per millisecond; EMA is Grafetto's approximation
   * of the source input estimator. Captured once before geometry, then logged. */
  speedInput?: { version: 1; space: 'view'; maximum: number; estimator: 'grafettoEMA30ms' }
  /** Normalized per-dab HSV adjustment; .5 is neutral, decoded signed [-1,1]. */
  colorAdjustment?: { hue?: BrushDynamic; saturation?: BrushDynamic; value?: BrushDynamic }
  /** Krita order: Darken (dynamics.brightness) changes the selected colour before HSV. */
  colorOrder?: 'darkenBeforeHsv'
  /** Root Pixel foreground/background mixing, with the author's background captured per gesture. */
  colorMix?: { version: 1; value: number; pressure: BrushCurve } | { version: 2; value: number; dynamic: BrushDynamic }
  /** Krita uniform_random color source: one deterministic random RGB per dab. */
  colorSource?: BrushColorSource
  /** Source step axes use actual diameter (or sqrt, linear below 1px).
   * Input responses scale the result before the per-axis .5px floor. */
  /** Axis scale affects source spacing only, independently of padded mask UVs.
   * Static tip rotation can already be baked into these characteristic bounds;
   * angleOffset then removes that rotation from the spacing ellipse. */
  spacing?: { mode: 'kritaAuto' | 'diameter'; coefficient: number; dynamics?: BrushDynamic[]; isotropic?: boolean; axisScale?: { x: number; y: number }; angleOffset?: number }
  /** Independent shape-edge softening; never controls canvas colour pickup. */
  edgeBleed?: { pressure: number; tilt: number; pressureCurve?: BrushCurve }
  erase?: boolean
  falloff?: number
  /** Native standard-mask fade response; absent keeps historical softness1. */
  softness?: number
  mirror?: {horizontal:boolean;vertical:boolean;value:number;dynamics?:BrushDynamic[]}
  rotation?: { follow: number; random: 'none' | 'stroke' | 'stamp'; flipX?: boolean; flipY?: boolean; azimuth?: boolean; projection?: boolean; composition?: { strength:number; additive:BrushDynamic[]; scaling?:BrushDynamic[]; scalingMode?:'product'|'sum'|'max'|'min'|'difference'; absolute?:{locked:boolean;angleOffset:number;curve:BrushCurve} } }
  scatter?: {
    countJitter: number; bothAxes: boolean; roundnessJitter?: number
    /** Uniform signed displacement over a full diameter-scaled radius.
     * Path/normal follow motion independently of tip rotation; xy is a square.
     * Absence retains historical disc/projection placement. */
    placement?: 'pathUniform' | 'normalUniform' | 'xyUniform'
  }
  dynamics?: Partial<Record<BrushDynamicTarget, BrushDynamic>>
  modulations?: Partial<Record<BrushDynamicTarget, BrushDynamic[]>>
  grain?: {
    mode: 'canvas' | 'moving'; movement: number; zoom: number; rotation: number
    offsetJitter: boolean; brightness: number; contrast: number
    depthMinimum: number; depthJitter: number; blendMode: BrushBlendMode
  }
  rendering?: {
    /** Shape attenuation is historical; uniform keeps mask coverage only once. */
    opacityCeiling?: 'shape' | 'uniform'
    /** Physical per-dab alpha, bypassing the historical final stroke ceiling. */
    accumulation?: 'over' | 'directOver' | 'alphaDarken' | 'maxAlpha'
    /** Root Pixel wash final layer operation; separate from RGB blend modes. */
    pixelComposite?: 'greater' | 'dissolve'
    mode: 'lightGlaze' | 'uniformGlaze' | 'intenseGlaze' | 'heavyGlaze' | 'uniformBlend' | 'intenseBlend' | 'buildUp'
    blendMode: BrushBlendMode; wetEdges: number; burntEdges: number; burntEdgesMode: BrushBlendMode
    luminance?: boolean
    gammaCorrect?: boolean
  }
  wetMix?: { dilution: number; charge: number; attack: number; pull: number; grade: number; blur: number; blurJitter: number; wetnessJitter: number; dynamics?: Partial<Record<'dilution' | 'attack' | 'pull' | 'grade' | 'blur', BrushDynamic[]>> }
  taper?: { start: number; end: number; size: number; opacity: number; pressure: boolean }
  /** One secondary component; nested dual brushes are rejected. */
  dual?: { brush: BrushDescriptor; blendMode: BrushDualMaskMode; sampling?: 'independent'; sizePolicy?: {kind:'resource';diameter:number}|{kind:'master260';coefficient:number;maxDiameter:number} }
}
export interface BrushCompatibility {
  feature: string
  status: 'supported' | 'approximate' | 'unsupported'
  detail: string
}
export interface BrushImportJob {
  id: string
  status: 'queued' | 'running' | 'complete' | 'failed'
  library?: import('./brushes.js').BrushLibrary
  error?: string
}

export const BRUSH_BLEND_MODES: readonly BrushBlendMode[] = ['normal','multiply','screen','overlay','darken','lighten','colorBurn','linearBurn','colorDodge','add','subtract','difference','exclusion','softLight','hardLight','divide','linearLight','vividLight','pinLight','hardMix','darkerColor','lighterColor','hue','saturation','color','luminosity','hardMixPhotoshop','kritaHardMix']

/** Fail closed, including unknown keys, before a descriptor reaches the GPU. */
export function isBrushBehavior(value: unknown, allowWideDeformSpacing = false, allowSmallMarkerAutoSpacing = false): value is BrushBehavior {
  const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
  const n = (v: unknown, min = 0, max = 1): boolean => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
  const keys = (v: Record<string, unknown>, allowed: string[]): boolean => Object.keys(v).every(k => allowed.includes(k))
  const blend = (v: unknown): boolean => BRUSH_BLEND_MODES.includes(v as BrushBlendMode)
  if (!obj(value) || value.version !== 2 || !keys(value,['version','precision','clockRead','sequentialRandom','strokeInput','timing','speedInput','colorAdjustment','colorOrder','colorMix','colorSource','spacing','edgeBleed','erase','falloff','softness','mirror','rotation','scatter','dynamics','modulations','grain','rendering','wetMix','taper','dual'])) return false
  // Extended composition is not a grain, dual, wet-edge or wet-mix operator.
  if([value.grain,value.dual,value.wetMix].some(v=>obj(v)&&Object.values(v).some(mode=>isPixelModuloMode(mode)||isPixelBinaryMode(mode)||mode==='hardMixPhotoshop'||mode==='kritaHardMix'||mode==='allanon'||mode==='grainMerge'||mode==='grainExtract'||mode==='negation'||mode==='additiveSubtractive'||mode==='arcTangent'||mode==='geometricMean'||mode==='parallel'||mode==='gammaDark'||mode==='gammaLight'||mode==='gammaIllumination'||mode==='glow'||mode==='reflect'||mode==='heat'||mode==='freeze'||mode==='glowHeat'||mode==='heatGlow'||mode==='reflectFreeze'||mode==='freezeReflect'||mode==='heatGlowFreezeReflectHybrid'||mode==='interpolation'||mode==='interpolation2x'||mode==='kritaHardMixSofter'||mode==='lambertLighting'||mode==='lambertLightingGamma22'||mode==='pixelGreater'||mode==='pixelDestinationIn'||mode==='pixelDestinationAtop'||mode==='pixelIn'||mode==='pixelOut'||mode==='pixelBumpmap'||mode==='pixelAlphaDarken'||mode==='pixelMarker'||mode==='pixelBehind'||mode==='pixelCopyRed'||mode==='pixelCopyGreen'||mode==='pixelCopyBlue'||mode==='pixelCombineNormal'||mode==='pixelTangentNormalMap'||mode==='pixelCopy'||mode==='hardOverlay'||mode==='penumbraA'||mode==='penumbraB'||mode==='penumbraC'||mode==='penumbraD'||mode==='softLightPhotoshop'||mode==='softLightIFS'||mode==='softLightPegtop'||mode==='shadeIFS'||mode==='fogDarkenIFS'||mode==='flatLight'||mode==='superLight'||mode==='tintIFS'||mode==='fogLightenIFS'||mode==='luminositySAI'||mode==='pNormA'||mode==='pNormB'||mode==='easyDodge'||mode==='easyBurn'||mode==='hsiColor'||mode==='hsiHue'||mode==='hsiSaturation'||mode==='hsiIncreaseSaturation'||mode==='hsiDecreaseSaturation'||mode==='hsiIntensity'||mode==='hsiIncreaseIntensity'||mode==='hsiDecreaseIntensity'||mode==='hsyTint'||mode==='hsyLuminize'||mode==='hsyIncreaseSaturation'||mode==='hsyDecreaseSaturation'||mode==='hsyIncreaseLuminosity'||mode==='hsyDecreaseLuminosity'||mode==='hslColor'||mode==='hslHue'||mode==='hslSaturation'||mode==='hslIncreaseSaturation'||mode==='hslDecreaseSaturation'||mode==='hslLightness'||mode==='hslIncreaseLightness'||mode==='hslDecreaseLightness'||mode==='hsvColor'||mode==='hsvHue'||mode==='hsvSaturation'||mode==='hsvIncreaseSaturation'||mode==='hsvDecreaseSaturation'||mode==='hsvValue'||mode==='hsvIncreaseValue'||mode==='hsvDecreaseValue')) || obj(value.rendering)&&(value.rendering.burntEdgesMode==='hardMixPhotoshop'||value.rendering.burntEdgesMode==='kritaHardMix'||value.rendering.burntEdgesMode==='allanon'||value.rendering.burntEdgesMode==='grainMerge'||value.rendering.burntEdgesMode==='grainExtract'||value.rendering.burntEdgesMode==='negation'||value.rendering.burntEdgesMode==='additiveSubtractive'||value.rendering.burntEdgesMode==='arcTangent'||value.rendering.burntEdgesMode==='geometricMean'||value.rendering.burntEdgesMode==='parallel'||value.rendering.burntEdgesMode==='gammaDark'||value.rendering.burntEdgesMode==='gammaLight'||value.rendering.burntEdgesMode==='gammaIllumination'||value.rendering.burntEdgesMode==='glow'||value.rendering.burntEdgesMode==='reflect'||value.rendering.burntEdgesMode==='heat'||value.rendering.burntEdgesMode==='freeze'||value.rendering.burntEdgesMode==='glowHeat'||value.rendering.burntEdgesMode==='heatGlow'||value.rendering.burntEdgesMode==='reflectFreeze'||value.rendering.burntEdgesMode==='freezeReflect'||value.rendering.burntEdgesMode==='heatGlowFreezeReflectHybrid'||value.rendering.burntEdgesMode==='interpolation'||value.rendering.burntEdgesMode==='interpolation2x'||value.rendering.burntEdgesMode==='kritaHardMixSofter'||value.rendering.burntEdgesMode==='lambertLighting'||value.rendering.burntEdgesMode==='lambertLightingGamma22'||value.rendering.burntEdgesMode==='pixelGreater'||value.rendering.burntEdgesMode==='pixelDestinationIn'||value.rendering.burntEdgesMode==='pixelDestinationAtop'||value.rendering.burntEdgesMode==='pixelIn'||value.rendering.burntEdgesMode==='pixelOut'||value.rendering.burntEdgesMode==='pixelBumpmap'||value.rendering.burntEdgesMode==='pixelAlphaDarken'||value.rendering.burntEdgesMode==='pixelMarker'||value.rendering.burntEdgesMode==='pixelBehind'||value.rendering.burntEdgesMode==='pixelCopyRed'||value.rendering.burntEdgesMode==='pixelCopyGreen'||value.rendering.burntEdgesMode==='pixelCopyBlue'||value.rendering.burntEdgesMode==='pixelCombineNormal'||value.rendering.burntEdgesMode==='pixelTangentNormalMap'||value.rendering.burntEdgesMode==='pixelCopy'||value.rendering.burntEdgesMode==='hardOverlay'||value.rendering.burntEdgesMode==='penumbraA'||value.rendering.burntEdgesMode==='penumbraB'||value.rendering.burntEdgesMode==='penumbraC'||value.rendering.burntEdgesMode==='penumbraD'||value.rendering.burntEdgesMode==='softLightPhotoshop'||value.rendering.burntEdgesMode==='softLightIFS'||value.rendering.burntEdgesMode==='softLightPegtop'||value.rendering.burntEdgesMode==='shadeIFS'||value.rendering.burntEdgesMode==='fogDarkenIFS'||value.rendering.burntEdgesMode==='flatLight'||value.rendering.burntEdgesMode==='superLight'||value.rendering.burntEdgesMode==='tintIFS'||value.rendering.burntEdgesMode==='fogLightenIFS'||value.rendering.burntEdgesMode==='luminositySAI'||value.rendering.burntEdgesMode==='pNormA'||value.rendering.burntEdgesMode==='pNormB'||value.rendering.burntEdgesMode==='easyDodge'||value.rendering.burntEdgesMode==='easyBurn'||value.rendering.burntEdgesMode==='hsvColor'||value.rendering.burntEdgesMode==='hsvHue'||value.rendering.burntEdgesMode==='hsvSaturation'||value.rendering.burntEdgesMode==='hsvIncreaseSaturation'||value.rendering.burntEdgesMode==='hsvDecreaseSaturation'||value.rendering.burntEdgesMode==='hsvValue'||value.rendering.burntEdgesMode==='hsvIncreaseValue'||value.rendering.burntEdgesMode==='hsvDecreaseValue'))return false
  const precision = value.precision
  if (precision !== undefined && (!obj(precision) || !keys(precision, ['level', 'auto', 'imprecisePosition', 'bitmapSize'])
    || !n(precision.level, 1, 5) || !Number.isInteger(precision.level)
    || typeof precision.auto !== 'boolean' || typeof precision.imprecisePosition !== 'boolean'
    || precision.bitmapSize !== undefined && (!obj(precision.bitmapSize) || !keys(precision.bitmapSize, ['width', 'height'])
      || ![precision.bitmapSize.width, precision.bitmapSize.height].every(side => n(side, 1, 10000) && Number.isInteger(side))))) return false
  const clock=value.clockRead
  if(clock!==undefined&&(!obj(clock)||!keys(clock,['version','source'])||clock.version!==1||clock.source!=='primary'))return false
  const random=value.sequentialRandom
  if(random!==undefined && (!obj(random)||!keys(random,['version','kind','policy','updateSpacingBetweenDabs'])||random.version!==1||random.kind!=='qt5Taus88'||random.updateSpacingBetweenDabs!==undefined&&(random.updateSpacingBetweenDabs!==true||random.policy!=='opacityFlow')||random.policy!=='scatterXY'&&random.policy!=='scatterAxes'&&random.policy!=='opacityFlow'))return false
  const input=value.strokeInput
  if(input!==undefined){
    if(!obj(input)||!keys(input,['version','initialDirection','fanCorners'])||input.version!==1||input.initialDirection!=='cursorHistory')return false
    const fan=input.fanCorners
    if(fan!==undefined&&(!obj(fan)||!keys(fan,['stepDegrees'])||!n(fan.stepDegrees,5,90)||!Number.isInteger(fan.stepDegrees)))return false
  }
  const timing=value.timing
  if(timing!==undefined){
    if(!obj(timing)||(timing.version!==1&&timing.version!==2))return false
    const fields=timing.version===2
      ? ['version','rate','hostRate','updateSpacingBetweenDabs','ignoreDistanceSpacing','rateDynamics','hostOnly']
      : ['version','rate','ignoreDistanceSpacing','rateDynamics']
    if(!keys(timing,fields)||!n(timing.rate,0,1000)||typeof timing.ignoreDistanceSpacing!=='boolean')return false
    if(timing.hostOnly!==undefined&&(timing.version!==2||timing.hostOnly!==true||timing.rate!==0||timing.rateDynamics!==undefined))return false
    // Native UI caps the positive rate; zero is its disabled/sentinel value.
    // Nonzero paintop intervals must remain representable by native signed int.
    // hostRate never becomes an interval: the Krita host tick is always 1 ms.
    if(timing.version===2&&(!n(timing.hostRate,0,1000)||typeof timing.updateSpacingBetweenDabs!=='boolean'
      ||timing.rate!==0&&Math.floor(1000/Number(timing.rate))>2147483647))return false
    const factors=timing.rateDynamics
    const rateLeaf=(d:unknown):boolean=>obj(d)&&d.jitter===0&&(['pressure','off'].includes(String(d.control))||d.control==='random'&&obj(d.randomSource)&&d.randomSource.kind==='grafettoSourceTime-v1')
    const rateControl=(d:unknown):boolean=>obj(d)&&isBrushBehavior({version:2,dynamics:{size:d}})&&(obj(d.combine)?d.combine.absolute===undefined&&Array.isArray(d.combine.scaling)&&Array.isArray(d.combine.additive)&&[...d.combine.scaling,...d.combine.additive].every(rateLeaf)&&[...d.combine.scaling,...d.combine.additive].some(v=>obj(v)&&v.control==='random'&&obj(v.randomSource)&&v.randomSource.kind==='grafettoSourceTime-v1'):rateLeaf(d))
    if(factors!==undefined&&(!Array.isArray(factors)||factors.length<1||factors.length>4||!factors.every(timing.version===2?d=>isBrushBehavior({version:2,dynamics:{size:d}}):rateControl)))return false
  }
  const speed=value.speedInput
  if(speed!==undefined && (!obj(speed)||!keys(speed,['version','space','maximum','estimator'])||speed.version!==1||speed.space!=='view'||!n(speed.maximum,.001,1000)||speed.estimator!=='grafettoEMA30ms'))return false
  if (value.spacing !== undefined && (!obj(value.spacing) || !keys(value.spacing,['mode','coefficient','dynamics','isotropic','axisScale','angleOffset'])
    || !['kritaAuto','diameter'].includes(String(value.spacing.mode)) || !n(value.spacing.coefficient,value.spacing.mode==='diameter'||allowSmallMarkerAutoSpacing?0:.001,allowWideDeformSpacing&&value.spacing.mode==='diameter'?500:100)
    || (value.spacing.isotropic !== undefined && typeof value.spacing.isotropic !== 'boolean')
    || (value.spacing.axisScale !== undefined && (!obj(value.spacing.axisScale) || !keys(value.spacing.axisScale,['x','y']) || !n(value.spacing.axisScale.x,Number.MIN_VALUE,2) || !n(value.spacing.axisScale.y,Number.MIN_VALUE,2)))
    || (value.spacing.angleOffset !== undefined && !n(value.spacing.angleOffset,-Math.PI,Math.PI))
    || (value.spacing.dynamics !== undefined && !isBrushBehavior({version:2,modulations:{flow:value.spacing.dynamics}})))) return false
  if(value.erase !== undefined && typeof value.erase !== 'boolean') return false
  if(value.falloff !== undefined && !n(value.falloff)) return false
  if(value.softness !== undefined && !n(value.softness)) return false
  const color=value.colorAdjustment
  if(color!==undefined && (!obj(color) || !keys(color,['hue','saturation','value']) || !Object.entries(color).every(([key,v])=>key==='hue'&&obj(v)&&obj(v.combine)&&v.combine.policy==='native-hue-v1'?isCombinedBrushDynamic(v,true):key!=='hue'&&obj(v)&&obj(v.combine)&&v.combine.policy==='native-hsv-strength-v1'?isCombinedBrushDynamic(v,false,true):isBrushBehavior({version:2,dynamics:{size:v}})))) return false
  if(value.colorOrder!==undefined&&(value.colorOrder!=='darkenBeforeHsv'||color===undefined||!obj(value.dynamics)||value.dynamics.brightness===undefined))return false
  const mix=value.colorMix
  if(mix!==undefined&&(!obj(mix)||!n(mix.value)||!(mix.version===1&&keys(mix,['version','value','pressure'])&&isBrushCurve(mix.pressure,1,256,true)
    ||mix.version===2&&keys(mix,['version','value','dynamic'])&&obj(mix.dynamic)&&(obj(mix.dynamic.combine)?mix.dynamic.combine.policy===undefined&&isCombinedBrushDynamic(mix.dynamic):isBrushBehavior({version:2,dynamics:{size:mix.dynamic}})))))return false
  if(value.colorSource!==undefined&&!isBrushColorSource(value.colorSource))return false
  const mirror=value.mirror
  if(mirror!==undefined&&(!obj(mirror)||!keys(mirror,['horizontal','vertical','value','dynamics'])||typeof mirror.horizontal!=='boolean'||typeof mirror.vertical!=='boolean'||!mirror.horizontal&&!mirror.vertical||!n(mirror.value)||(mirror.dynamics!==undefined&&(!Array.isArray(mirror.dynamics)||mirror.dynamics.length>4||!mirror.dynamics.every(d=>isBrushBehavior({version:2,dynamics:{size:d}}))))))return false
  const r=value.rotation
  if (r !== undefined && (!obj(r) || !keys(r,['follow','random','flipX','flipY','azimuth','projection','composition']) || !n(r.follow,-1,1) || !['none','stroke','stamp'].includes(String(r.random)) || ['flipX','flipY','azimuth','projection'].some(k => r[k] !== undefined && typeof r[k] !== 'boolean'))) return false
  if(obj(r) && r.composition!==undefined) {
    const c=r.composition
    if(!obj(c)||!keys(c,['strength','additive','scaling','scalingMode','absolute'])||!n(c.strength,-1,1)||!Array.isArray(c.additive))return false
    if(c.scaling!==undefined&&!Array.isArray(c.scaling))return false
    const scaling=Array.isArray(c.scaling)?c.scaling:[],children=[...c.additive,...scaling]
    if((children.length<1&&c.absolute===undefined)||children.length>16||(c.scalingMode!==undefined&&!['product','sum','max','min','difference'].includes(String(c.scalingMode)))||!children.every(d=>isBrushBehavior({version:2,dynamics:{angle:d}})))return false
    const absolute=c.absolute
    if(absolute!==undefined&&(value.strokeInput===undefined||!obj(absolute)||!keys(absolute,['locked','angleOffset','curve'])||typeof absolute.locked!=='boolean'||!n(absolute.angleOffset,-360,360)||!isBrushCurve(absolute.curve,1,256,true)))return false
  }
  const s=value.scatter
  if (s !== undefined && (!obj(s) || !keys(s,['countJitter','bothAxes','roundnessJitter','placement']) || !n(s.countJitter) || typeof s.bothAxes !== 'boolean' || (s.roundnessJitter !== undefined && !n(s.roundnessJitter))
    || (s.placement !== undefined && (!['pathUniform','normalUniform','xyUniform'].includes(String(s.placement)) || s.bothAxes !== (s.placement === 'xyUniform'))))) return false
  const edge=value.edgeBleed
  if (edge !== undefined && (!obj(edge) || !keys(edge,['pressure','tilt','pressureCurve']) || !n(edge.pressure,-1,1) || !n(edge.tilt,-1,1) || (edge.pressureCurve !== undefined && !isBrushBehavior({version:2,dynamics:{size:{control:'pressure',minimum:0,jitter:0,curve:edge.pressureCurve}}})))) return false
  const d=value.dynamics
  if (d !== undefined && (!obj(d) || !keys(d,['size','angle','roundness','scatter','count','flow','opacity','hue','saturation','brightness','grainDepth','sharpness','softness','lightnessStrength']) || !Object.entries(d).every(([target,v]) => isCombinedBrushDynamic(v,false,false,target==='brightness') || obj(v) && keys(v,['control','randomStream','randomSource','period','periodic','jitter','minimum','fade','strength','curve']) && ['pressureIn','perspective','barrelRotation','tangentialPressure','off','pressure','tilt','speed','fade','direction','initialDirection','tiltElevation','kritaTiltElevation','tiltX','tiltY','kritaTiltX','kritaTiltY','kritaXTiltDegrees','kritaYTiltDegrees','kritaDeclination','azimuth','tiltDirection','random','strokeRandom','dabProgress','time','distance'].includes(String(v.control)) && (v.control==='strokeRandom' ? (v.randomSource===undefined ? n(v.randomStream,0,4294967295) && Number.isInteger(v.randomStream) : v.randomStream===undefined && obj(v.randomSource) && keys(v.randomSource,['kind','key']) && typeof v.randomSource.key==='string' && (v.randomSource.kind==='qt5Taus88' || v.randomSource.kind==='qt6Taus88' && v.randomSource.key.endsWith('FuzzyStroke')) && v.randomSource.key.length>=1 && v.randomSource.key.length<=128 && !v.randomSource.key.includes('\0')) : v.randomStream===undefined && (v.randomSource===undefined || v.control==='random' && obj(v.randomSource) && keys(v.randomSource,['kind','key']) && v.randomSource.kind==='grafettoSourceTime-v1' && typeof v.randomSource.key==='string' && v.randomSource.key.length>=1 && v.randomSource.key.length<=128 && !v.randomSource.key.includes('\0'))) && (v.control==='dabProgress'||v.control==='time'||v.control==='distance' ? n(v.period,1,2147483647) && Number.isInteger(v.period) && typeof v.periodic==='boolean' : v.period===undefined && v.periodic===undefined) && n(v.jitter) && n(v.minimum) && (v.fade === undefined || n(v.fade,0.001,100000)) && (v.strength === undefined || n(v.strength,-1,1)) && (v.curve === undefined || isBrushCurve(v.curve,1,256,true))))) return false
  const mod=value.modulations
  if (mod !== undefined && (!obj(mod) || !keys(mod,['size','angle','roundness','scatter','count','flow','opacity','hue','saturation','brightness','grainDepth','sharpness','softness','lightnessStrength']) || !Object.values(mod).every(list => Array.isArray(list) && list.length <= 4 && list.every(v => isBrushBehavior({version:2,dynamics:{size:v}}))))) return false
  const g=value.grain
  if (g !== undefined && (!obj(g) || !keys(g,['mode','movement','zoom','rotation','offsetJitter','brightness','contrast','depthMinimum','depthJitter','blendMode']) || !['canvas','moving'].includes(String(g.mode)) || !n(g.movement) || !n(g.zoom) || !n(g.rotation,-1,1) || typeof g.offsetJitter !== 'boolean' || !n(g.brightness,-1,1) || !n(g.contrast,-1,1) || !n(g.depthMinimum) || !n(g.depthJitter) || !blend(g.blendMode))) return false
  const render=value.rendering
  if (render !== undefined && (!obj(render) || !keys(render,['accumulation','pixelComposite','opacityCeiling','mode','blendMode','wetEdges','burntEdges','burntEdgesMode','luminance','gammaCorrect']) || (render.pixelComposite!==undefined&&!['greater','dissolve'].includes(String(render.pixelComposite))) || !['lightGlaze','uniformGlaze','intenseGlaze','heavyGlaze','uniformBlend','intenseBlend','buildUp'].includes(String(render.mode)) || (render.accumulation!==undefined && (!['over','directOver','alphaDarken','maxAlpha'].includes(String(render.accumulation)) || render.mode!=='buildUp' || value.taper!==undefined)) || (render.opacityCeiling!==undefined && !['shape','uniform'].includes(String(render.opacityCeiling))) || !(blend(render.blendMode)||isPixelModuloMode(render.blendMode)||isPixelBinaryMode(render.blendMode)||render.blendMode==='allanon'||render.blendMode==='grainMerge'||render.blendMode==='grainExtract'||render.blendMode==='negation'||render.blendMode==='additiveSubtractive'||render.blendMode==='arcTangent'||render.blendMode==='geometricMean'||render.blendMode==='parallel'||render.blendMode==='gammaDark'||render.blendMode==='gammaLight'||render.blendMode==='gammaIllumination'||render.blendMode==='glow'||render.blendMode==='reflect'||render.blendMode==='heat'||render.blendMode==='freeze'||render.blendMode==='glowHeat'||render.blendMode==='heatGlow'||render.blendMode==='reflectFreeze'||render.blendMode==='freezeReflect'||render.blendMode==='heatGlowFreezeReflectHybrid'||render.blendMode==='interpolation'||render.blendMode==='interpolation2x'||render.blendMode==='kritaHardMixSofter'||render.blendMode==='lambertLighting'||render.blendMode==='lambertLightingGamma22'||render.blendMode==='pixelGreater'||render.blendMode==='pixelDestinationIn'||render.blendMode==='pixelDestinationAtop'||render.blendMode==='pixelIn'||render.blendMode==='pixelOut'||render.blendMode==='pixelBumpmap'||render.blendMode==='pixelAlphaDarken'||render.blendMode==='pixelMarker'||render.blendMode==='pixelBehind'||render.blendMode==='pixelCopyRed'||render.blendMode==='pixelCopyGreen'||render.blendMode==='pixelCopyBlue'||render.blendMode==='pixelCombineNormal'||render.blendMode==='pixelTangentNormalMap'||render.blendMode==='pixelCopy'||render.blendMode==='hardOverlay'||render.blendMode==='penumbraA'||render.blendMode==='penumbraB'||render.blendMode==='penumbraC'||render.blendMode==='penumbraD'||render.blendMode==='softLightPhotoshop'||render.blendMode==='softLightIFS'||render.blendMode==='softLightPegtop'||render.blendMode==='shadeIFS'||render.blendMode==='fogDarkenIFS'||render.blendMode==='flatLight'||render.blendMode==='superLight'||render.blendMode==='tintIFS'||render.blendMode==='fogLightenIFS'||render.blendMode==='luminositySAI'||render.blendMode==='pNormA'||render.blendMode==='pNormB'||render.blendMode==='easyDodge'||render.blendMode==='easyBurn'||render.blendMode==='hsiColor'||render.blendMode==='hsiHue'||render.blendMode==='hsiSaturation'||render.blendMode==='hsiIncreaseSaturation'||render.blendMode==='hsiDecreaseSaturation'||render.blendMode==='hsiIntensity'||render.blendMode==='hsiIncreaseIntensity'||render.blendMode==='hsiDecreaseIntensity'||render.blendMode==='hsyTint'||render.blendMode==='hsyLuminize'||render.blendMode==='hsyIncreaseSaturation'||render.blendMode==='hsyDecreaseSaturation'||render.blendMode==='hsyIncreaseLuminosity'||render.blendMode==='hsyDecreaseLuminosity'||render.blendMode==='hslColor'||render.blendMode==='hslHue'||render.blendMode==='hslSaturation'||render.blendMode==='hslIncreaseSaturation'||render.blendMode==='hslDecreaseSaturation'||render.blendMode==='hslLightness'||render.blendMode==='hslIncreaseLightness'||render.blendMode==='hslDecreaseLightness'||render.blendMode==='hsvColor'||render.blendMode==='hsvHue'||render.blendMode==='hsvSaturation'||render.blendMode==='hsvIncreaseSaturation'||render.blendMode==='hsvDecreaseSaturation'||render.blendMode==='hsvValue'||render.blendMode==='hsvIncreaseValue'||render.blendMode==='hsvDecreaseValue') || !n(render.wetEdges) || !n(render.burntEdges) || !blend(render.burntEdgesMode) || (['luminance','gammaCorrect'].some(k => render[k] !== undefined && typeof render[k] !== 'boolean')))) return false
  const w=value.wetMix
  const wetKeys=['dilution','charge','attack','pull','grade','blur','blurJitter','wetnessJitter']
  if (w !== undefined && (!obj(w) || !keys(w,[...wetKeys,'dynamics']) || !wetKeys.every(k => n(w[k],k==='grade'?-1:0,1)))) return false
  if (obj(w) && w.dynamics !== undefined && (!obj(w.dynamics) || !keys(w.dynamics,['dilution','attack','pull','grade','blur']) || !Object.values(w.dynamics).every(list=>Array.isArray(list)&&list.length<=4&&list.every(v=>isBrushBehavior({version:2,dynamics:{size:v}}))))) return false
  const t=value.taper
  if (t !== undefined && (!obj(t) || !keys(t,['start','end','size','opacity','pressure']) || !n(t.start) || !n(t.end) || !n(t.size) || !n(t.opacity) || typeof t.pressure !== 'boolean')) return false
  if (value.dual !== undefined && (!obj(value.dual) || !keys(value.dual,['brush','blendMode','sampling','sizePolicy']) || !obj(value.dual.brush) || !(blend(value.dual.blendMode)||value.dual.blendMode==='hardMixSofterPhotoshop'||value.dual.blendMode==='hardMixPhotoshopAlpha') || (value.dual.sampling !== undefined && value.dual.sampling !== 'independent') || (value.dual.sizePolicy!==undefined&&(!obj(value.dual.sizePolicy)||!(value.dual.sizePolicy.kind==='resource'&&keys(value.dual.sizePolicy,['kind','diameter'])&&n(value.dual.sizePolicy.diameter,.01,10000)||value.dual.sizePolicy.kind==='master260'&&keys(value.dual.sizePolicy,['kind','coefficient','maxDiameter'])&&n(value.dual.sizePolicy.coefficient,.000001,100000)&&n(value.dual.sizePolicy.maxDiameter,1,15000)))))) return false
  return true
}

/** Nonrecursive expression contract; reject nested trees before validating leaves. */
function isCombinedBrushDynamic(value:unknown,allowHue=false,allowHSVStrength=false,allowDarken=false):boolean {
  const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
  const keys=(v:Record<string,unknown>,allowed:string[]):boolean=>Object.keys(v).every(k=>allowed.includes(k))
  if(!obj(value)||!keys(value,['control','minimum','jitter','combine'])||value.control!=='off'||value.minimum!==0||value.jitter!==0||!obj(value.combine))return false
  const c=value.combine
  if(!keys(c,['mode','scaling','additive','constant','absolute','policy'])||!['product','sum','max','min','difference'].includes(String(c.mode))||!Array.isArray(c.scaling)||!Array.isArray(c.additive))return false
  if(c.policy!==undefined&&c.policy!=='native-scatter-v1'&&!(allowHue&&c.policy==='native-hue-v1')&&!(allowHSVStrength&&c.policy==='native-hsv-strength-v1')&&!(allowDarken&&c.policy==='native-darken-v1'))return false
  if((c.policy==='native-hsv-strength-v1'||c.policy==='native-darken-v1')&&typeof c.constant!=='number')return false
  if(c.constant!==undefined&&(typeof c.constant!=='number'||!Number.isFinite(c.constant)||c.constant<0||c.constant>(c.policy==='native-scatter-v1'?5:1)))return false
  const absolute=c.absolute
  if(absolute!==undefined&&(!obj(absolute)||!keys(absolute,['locked','angleOffset','curve'])||typeof absolute.locked!=='boolean'||typeof absolute.angleOffset!=='number'||!Number.isFinite(absolute.angleOffset)||Math.abs(absolute.angleOffset)>360||!isBrushCurve(absolute.curve,1,256,true)))return false
  const children=[...c.scaling,...c.additive]
  // Darken without a curve is the constant DarkenValue alone.
  return (children.length>=1||absolute!==undefined||c.policy==='native-darken-v1')&&children.length<=16&&children.every(child=>obj(child)&&child.combine===undefined&&isBrushBehavior({version:2,dynamics:{size:child}}))
}

/** Closed checked native Rate shared by the special-family author clocks.
 * Generic Pixel timing retains its wider existing validator above. */
export function isNativePressureRateTiming(value:unknown,allowFactors=false):value is NonNullable<BrushBehavior['timing']>{
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!obj(value)||Object.keys(value).some(k=>!['version','rate','ignoreDistanceSpacing','rateDynamics'].includes(k))||value.version!==1||typeof value.rate!=='number'||!Number.isFinite(value.rate)||value.rate<=0||value.rate>1000||value.ignoreDistanceSpacing!==false)return false
 if(!('rateDynamics'in value))return true
 const controls=value.rateDynamics
 return allowFactors&&Array.isArray(controls)&&controls.length>=1&&controls.length<=4&&controls.every(control=>obj(control)&&['pressure','off'].includes(String(control.control))&&control.jitter===0&&control.combine===undefined)&&isBrushBehavior({version:2,timing:value})
}

/** Krita ColorSource kinds other than plain; gradient Mix 1.0 is the end colour. */
export type BrushColorSource=
  | { version: 1; kind: 'uniformRandom' | 'totalRandom' | 'pattern' | 'lockedPattern' }
  | { version: 1; kind: 'gradient'; mix?: { value: number } & ({ pressure?: never; dynamic?: never } |
    { pressure: BrushCurve; dynamic?: never } | { pressure?: never; dynamic: BrushDynamic }) }
export function isBrushColorSource(value:unknown):value is BrushColorSource {
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const v=value as Record<string,unknown>
  if(v.version!==1)return false
  if(['uniformRandom','totalRandom','pattern','lockedPattern'].includes(String(v.kind)))return Object.keys(v).length===2
  if(v.kind!=='gradient'||Object.keys(v).some(k=>!['version','kind','mix'].includes(k)))return false
  const m=v.mix
  if(m===undefined)return true
  if(!m||typeof m!=='object'||Array.isArray(m))return false
  const mix=m as Record<string,unknown>
  if (typeof mix.value !== 'number' || !(mix.value >= 0 && mix.value <= 1)) return false
  if (Object.keys(mix).length === 1) return true
  if (Object.keys(mix).length !== 2) return false
  if ('pressure' in mix) return isBrushCurve(mix.pressure,1,256,true)
  const dynamic = mix.dynamic
  if (!dynamic || typeof dynamic !== 'object' || Array.isArray(dynamic)) return false
  if ('combine' in dynamic) {
    const combine = dynamic.combine
    return !!combine && typeof combine === 'object' && !('policy' in combine) && isCombinedBrushDynamic(dynamic)
  }
  return isBrushBehavior({version:2,dynamics:{size:dynamic}})
}
