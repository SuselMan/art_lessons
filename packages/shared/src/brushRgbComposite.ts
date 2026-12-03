import { BRUSH_BLEND_MODES } from './brushBehavior.js'
import { isPixelBinaryMode, PIXEL_BINARY_MODES, type PixelBinaryMode } from './brushPixelBinary.js'
import { isPixelModuloMode, type PixelModuloMode } from './brushPixelModulo.js'

/** Numeric ABI of createBrushBlendGLSL, shared by final layer composites. */
const rgbCodes = {
  softLightPhotoshop: 93,
  kritaHardMixSofter: 111,
  hardOverlay: 112,
  lambertLighting: 113,
  lambertLightingGamma22: 114,
  shadeIFS: 94,
  fogDarkenIFS: 95,
  flatLight: 96,
  superLight: 97,
  tintIFS: 98,
  fogLightenIFS: 99,
  luminositySAI: 100,
  grainMerge: 28,
  grainExtract: 29,
  negation: 30,
  allanon: 31,
  additiveSubtractive: 34,
  arcTangent: 35,
  geometricMean: 36,
  parallel: 37,
  gammaDark: 38,
  gammaLight: 39,
  gammaIllumination: 40,
  glow: 41,
  reflect: 42,
  heat: 43,
  freeze: 44,
  glowHeat: 45,
  heatGlow: 46,
  reflectFreeze: 47,
  freezeReflect: 48,
  heatGlowFreezeReflectHybrid: 49,
  interpolation: 50,
  interpolation2x: 51,
  penumbraA: 52,
  penumbraB: 53,
  penumbraC: 54,
  penumbraD: 55,
  softLightIFS: 56,
  softLightPegtop: 57,
  pNormA: 58,
  pNormB: 59,
  easyDodge: 60,
  easyBurn: 61,
  hsvColor: 62,
  hsvHue: 63,
  hsvSaturation: 64,
  hsvIncreaseSaturation: 65,
  hsvDecreaseSaturation: 66,
  hsvValue: 67,
  hsvIncreaseValue: 68,
  hsvDecreaseValue: 69,
  hsiColor: 70,
  hsiHue: 71,
  hsiSaturation: 72,
  hsiIncreaseSaturation: 73,
  hsiDecreaseSaturation: 74,
  hsiIntensity: 75,
  hsiIncreaseIntensity: 76,
  hsiDecreaseIntensity: 77,
  hslColor: 78,
  hslHue: 79,
  hslSaturation: 80,
  hslIncreaseSaturation: 81,
  hslDecreaseSaturation: 82,
  hslLightness: 83,
  hslIncreaseLightness: 84,
  hslDecreaseLightness: 85,
  hsyTint: 86,
  hsyLuminize: 87,
  hsyIncreaseSaturation: 88,
  hsyDecreaseSaturation: 89,
  hsyIncreaseLuminosity: 90,
  hsyDecreaseLuminosity: 91,
} as const

export type MarkerComposite = keyof typeof rgbCodes | PixelModuloMode | PixelBinaryMode | 'copy' | 'behind' | 'greater' | 'dissolve'

export function isMarkerComposite(value: unknown): value is MarkerComposite {
  return typeof value === 'string' && (Object.prototype.hasOwnProperty.call(rgbCodes,value) || isPixelModuloMode(value) || isPixelBinaryMode(value) ||
    value === 'copy' || value === 'behind' || value === 'greater' || value === 'dissolve')
}

export function markerCompositeProgram(mode: MarkerComposite) {
  if (mode === 'copy' || mode === 'behind' || mode === 'grainMerge' || mode === 'grainExtract' || mode === 'negation') return 'native194'
  if (mode === 'greater' || mode === 'dissolve') return 'greater198'
  return 'compositeEffects'
}

export function rgbBlendCode(name: string | undefined): number {
  if (name === 'pixelBehind') return 115
  if (name === 'pixelGreater') return 116
  if (name === 'pixelDestinationIn') return 117
  if (name === 'pixelDestinationAtop') return 118
  if (name === 'pixelAlphaDarken') return 119
  if (name === 'pixelMarker') return 120
  if (name === 'pixelCopyRed') return 121
  if (name === 'pixelCopyGreen') return 122
  if (name === 'pixelCopyBlue') return 123
  if (name === 'pixelCombineNormal') return 124
  if (name === 'pixelTangentNormalMap') return 125
  if (name === 'pixelCopy') return 126
  if (name === 'pixelIn') return 127
  if (name === 'pixelOut') return 128
  if (name === 'pixelBumpmap') return 129
  if (isPixelBinaryMode(name)) return 101 + PIXEL_BINARY_MODES.indexOf(name)
  if (isPixelModuloMode(name)) return 92
  if (name && Object.prototype.hasOwnProperty.call(rgbCodes,name)) return rgbCodes[name as keyof typeof rgbCodes]
  return Math.max(0, BRUSH_BLEND_MODES.findIndex(mode => mode === name))
}
