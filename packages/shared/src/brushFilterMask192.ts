import {isMarkerComposite, rgbBlendCode} from './brushRgbComposite.js'
import { FIXED_FILTER_KERNELS } from './brushFilter.js'
import {isStationary195Structure,type BrushStructurePolicy} from './brushStructurePolicy.js'
import { BRUSH_BLEND_MODES, isBrushBehavior, type BrushBlendMode } from './brushBehavior.js'

const integer=(value:unknown,min:number,max:number)=>Number.isInteger(value)&&number(value,min,max)

function validDither(d:unknown):boolean {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false
  const data = d as Record<string,unknown>
    if (!number(data.spread,0,1) || data.spread === 0) return false
    if ('seed' in data) return keys(data,['spread','seed']) && integer(data.seed,-2147483648,2147483647)
    return keys(data,['spread','width','height','values']) && typeof data.width === 'number' && typeof data.height === 'number'
      && integer(data.width,1,256) && integer(data.height,1,256)
      && Array.isArray(data.values) && data.values.length === data.width * data.height
      && data.values.every(value => integer(value,0,510))
}

export type FilterComposite192 = 'copy' | 'erase' | 'dissolve' | BrushBlendMode
export interface FilterMask192Policy {
  maskPolicy: 'native-dab-v1'
  sourcePolicy: 'canonical-begin-v1'
  smudgeMode: boolean
  composite: FilterComposite192
}
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const keys = (v: Record<string, unknown>, names: readonly string[]) => Object.keys(v).every(k => names.includes(k))
const number = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
const flat = (v: unknown) => Array.isArray(v) && v.length >= 2 && v.every(p => Array.isArray(p) && p.length === 2 && number(p[0], 0, 1) && p[1] === 1)
const FILTER_EXTENDED_MODES = [
  'pixelAlphaDarken', 'pixelMarker', 'pixelBehind', 'pixelGreater', 'pixelDestinationIn', 'pixelDestinationAtop',
  'pixelCopyRed', 'pixelCopyGreen', 'pixelCopyBlue', 'pixelCombineNormal', 'pixelTangentNormalMap',
] as const
export function isFilterComposite192(v: unknown): v is FilterComposite192 {
  return v === 'copy' || v === 'erase' || v === 'dissolve' || (BRUSH_BLEND_MODES as readonly unknown[]).includes(v)
    || (FILTER_EXTENDED_MODES as readonly unknown[]).includes(v)
    || (isMarkerComposite(v) && rgbBlendCode(v) > 0)
}
/** One filter payload for the existing five kernels. COPY/OVER source updates
 * and destination compositing are independent; neither changes the kernel. */
export function isFilterMask192Payload(v: unknown): boolean {
  if (!obj(v) || v.maskPolicy !== 'native-dab-v1' || v.sourcePolicy !== 'canonical-begin-v1' || typeof v.smudgeMode !== 'boolean' || !isFilterComposite192(v.composite)) return false
  const common = ['version', 'kind', 'maskPolicy', 'sourcePolicy', 'smudgeMode', 'composite']
  if (v.kind==='oilPaint') return v.version===3 && keys(v,[...common,'brushSize','smooth']) && integer(v.brushSize,0,5) && integer(v.smooth,0,255)
  if (v.kind==='pixelize') return v.version===3 && keys(v,[...common,'pixelWidth','pixelHeight']) && integer(v.pixelWidth,1,512) && integer(v.pixelHeight,1,512)
  if (v.kind === 'colorTransfer') {
    const triple = (value: unknown, maximum: number) => Array.isArray(value) && value.length === 3 &&
      value.every(c => typeof c === 'number' && c >= 0 && c <= maximum)
    return v.version === 3 && keys(v,[...common,'mean','secondMoment']) &&
      triple(v.mean,65535) && triple(v.secondMoment,65535**2)
  }
  if (v.kind === 'propagateColors') return v.version === 3 && keys(v,[...common,'metric','bounded','amount','expandAlpha']) &&
    (v.metric === 'chessboard' || v.metric === 'cityBlock' || v.metric === 'euclidean') && typeof v.bounded === 'boolean' &&
    typeof v.expandAlpha === 'boolean' && typeof v.amount === 'number' && v.amount >= 0 && v.amount <= 500
  if (v.kind === 'raindrops') return v.version === 3 && keys(v,[...common,'dropSize','number','fishEyes','seed']) &&
    integer(v.dropSize,5,200) && integer(v.number,0,500) && integer(v.fishEyes,1,100) && integer(v.seed,-2147483648,2147483647)
  if (v.kind === 'indexColors') {
    const triple = (value: unknown, channel: (c: unknown) => boolean) =>
      Array.isArray(value) && value.length === 3 && value.every(channel)
    return v.version === 3 && keys(v,[...common,'palette','weights','alphaSteps']) &&
      Array.isArray(v.palette) && v.palette.length <= 6400 &&
      v.palette.every(c => triple(c,value => integer(value,0,65535))) &&
      triple(v.weights,c => typeof c === 'number' && Math.abs(c) <= 3.402823466e38) &&
      integer(v.alphaSteps,0,65535)
  }
  if (v.kind === 'autoContrast') return v.version === 3 && keys(v,common)
  if (v.kind === 'waveletNoiseReducer') return v.version === 3 && keys(v,[...common,'threshold']) &&
    typeof v.threshold === 'number' && v.threshold >= 0 && v.threshold <= 256
  if (v.kind === 'gaussianNoiseReducer') return v.version === 3 && keys(v,[...common,'threshold','windowsize']) && integer(v.threshold,0,255) && integer(v.windowsize,0,10)
  if (v.kind === 'roundCorners') return v.version === 3 && keys(v,[...common,'radius']) && integer(v.radius,1,2147483647)
  if (v.kind === 'variableEmboss') return v.version === 3 && keys(v,[...common,'depth']) && integer(v.depth,0,300)
  if (v.kind === 'wave') {
    const axis = (value: unknown) => {
      if (!obj(value)) return false
      const a = value
      return keys(a, ['wavelength','shift','amplitude','shape']) && integer(a.wavelength, 0, 99999) &&
        integer(a.shift, 0, 99999) && integer(a.amplitude, 0, 99999) && integer(a.shape, 0, 1)
    }
    return v.version === 3 && keys(v,[...common,'horizontal','vertical']) && axis(v.horizontal) && axis(v.vertical)
  }
  if (v.kind==='smallTiles') return v.version===3 && keys(v,[...common,'numberOfTiles']) && integer(v.numberOfTiles,1,5)
  if (v.kind==='randomPick') return v.version===3 && keys(v,[...common,'level','opacity','windowsize','seeds'])
    && integer(v.level,0,100) && integer(v.opacity,0,100) && number(v.windowsize,0,100)
    && Array.isArray(v.seeds) && v.seeds.length===3 && v.seeds.every(seed=>seed===null||integer(seed,-2147483648,2147483647))
  if (v.kind === 'motionBlur') return v.version === 3 && keys(v,[...common,'length','angle'])
    && integer(v.length,0,200) && integer(v.angle,0,179)
  if (v.kind === 'lensBlur') return v.version === 3 && keys(v,[...common,'sides','radius','angle','halfWidth','halfHeight'])
    && (v.sides === 0 || integer(v.sides,3,8)) && integer(v.radius,0,100) && integer(v.angle,0,359)
    && integer(v.halfWidth,0,100) && integer(v.halfHeight,0,100)
  if (v.kind === 'nativeBlur') return v.version === 3 && keys(v,[...common,'radiusX','radiusY','strength','angle','shape'])
    && integer(v.radiusX,0,100) && integer(v.radiusY,0,100) && integer(v.strength,0,100) && integer(v.angle,0,179)
    && (v.shape === 'ellipse' || v.shape === 'rectangle')
  if (v.kind === 'softBlur' || v.kind === 'hardBlur') return v.version === 3 && keys(v,[...common,'radiusX','radiusY']) && Number.isInteger(v.radiusX) && number(v.radiusX,1,64) && v.radiusY===v.radiusX && (v.kind!=='hardBlur'||v.radiusX===10)
  if (v.kind === 'fastColorOverlay') return v.version === 3 && keys(v,[...common,'color','opacity','blend']) &&
    Array.isArray(v.color) && v.color.length === 4 && v.color.every(value => integer(value,0,255)) &&
    integer(v.opacity,0,100) && (v.blend === 'dissolve' || BRUSH_BLEND_MODES.includes(v.blend as BrushBlendMode) ||
      isMarkerComposite(v.blend) && !['copy','behind','greater','dissolve'].includes(v.blend) ||
      typeof v.blend === 'string' && [115,116,117,118,119,120,121,122,123,124,125,126].includes(rgbBlendCode(v.blend)))
  if (v.kind === 'threshold') return v.version === 3 && keys(v,[...common,'threshold']) && Number.isInteger(v.threshold) && number(v.threshold,-1,255)
  if (v.kind === 'maximize' || v.kind === 'minimize' || v.kind === 'resetTransparent' || v.kind === 'normalize') return v.version === 3 && keys(v, common)
  if (v.kind === 'noise') return (v.version === 3 || v.version === 280) && keys(v,[...common,'level','opacity','grayscale','seeds']) && Number.isInteger(v.level) && number(v.level,0,100) && Number.isInteger(v.opacity) && number(v.opacity,0,100) && typeof v.grayscale==='boolean' && Array.isArray(v.seeds) && v.seeds.length===4 && v.seeds.every(x=>v.version===280&&x===null||Number.isInteger(x)&&number(x,v.version===280?-2147483648:0,2147483647))
  if (v.kind === 'heightToNormal') return v.version === 3
    && keys(v,[...common,'radiusX','radiusY','operator','defaultHaloX','defaultHaloY','channel','swizzle'])
    && number(v.radiusX,0,100) && number(v.radiusY,0,100) && integer(v.channel,0,3)
    && typeof v.defaultHaloX === 'boolean' && typeof v.defaultHaloY === 'boolean'
    && ['sobel','prewitt','simple'].some(mode=>mode===v.operator)
    && Array.isArray(v.swizzle) && v.swizzle.length===3 && v.swizzle.every(value=>integer(value,0,5))
  if (v.kind === 'phongBumpmap') return v.version === 3
    && keys(v,[...common,'channel','normalMap','ambient','diffuse','specular','shininess','lights'])
    && (v.channel===null||integer(v.channel,0,3)) && typeof v.normalMap==='boolean'
    && [v.ambient,v.diffuse,v.specular].every(value=>number(value,0,1)) && integer(v.shininess,0,10000)
    && Array.isArray(v.lights) && v.lights.length<=4 && v.lights.every(light=>
      obj(light) && keys(light,['azimuth','inclination','color']) && integer(light.azimuth,-360,360)
      && integer(light.inclination,-360,360) && Array.isArray(light.color) && light.color.length===3 && light.color.every(value=>integer(value,0,255)))
  if (v.kind === 'fixedConvolution') return v.version === 3 && keys(v,[...common,'kernel']) && FIXED_FILTER_KERNELS.some(id => id === v.kernel)
  if (v.kind === 'sharpen') return v.version === 3 && keys(v,common)
  if (v.kind === 'edgeDetection') return v.version === 3
    && keys(v,[...common,'radiusX','radiusY','operator','output','transparency','defaultHaloX','defaultHaloY'])
    && number(v.radiusX,0,100) && number(v.radiusY,0,100)
    && typeof v.transparency === 'boolean' && typeof v.defaultHaloX === 'boolean' && typeof v.defaultHaloY === 'boolean'
    && ['sobel','prewitt','simple'].some(mode => mode === v.operator)
    && ['pythagorean','radian','xGrowth','xFall','yGrowth','yFall'].some(mode => mode === v.output)
  if (v.kind === 'gaussianHighPass') return v.version === 3 && keys(v,[...common,'blurAmount','defaultHalo'])
    && number(v.blurAmount,0,250) && typeof v.defaultHalo === 'boolean'
  if (v.kind === 'channelCurves') {
    const {rows,drivers,relative} = v
    return v.version === 3 && keys(v,[...common,'rows','drivers','relative']) && typeof relative === 'boolean'
      && Array.isArray(rows) && rows.length === 8 && Array.isArray(drivers) && drivers.length === 8
      && drivers.every(driver => integer(driver,0,7))
      && rows.every((row,index) => row === null || (!relative || drivers[index] > 0)
        && Array.isArray(row) && row.length === 256 && row.every(value => integer(value,0,65535)))
  }
  if (v.kind === 'levels') return v.version === 3 && keys(v,[...common,'curves','logarithmic'])
    && typeof v.logarithmic === 'boolean' && Array.isArray(v.curves) && v.curves.length === 8
    && v.curves.every(curve => Array.isArray(curve) && curve.length === 5
      && curve.every((value,index) => number(value,0,index === 2 ? 100 : 1)))
  if (v.kind === 'halftone') {
    const rgba = (data:unknown) => Array.isArray(data) && data.length === 4 && data.every(c => integer(c,0,255))
    const channelKeys = ['enabled','hardness','invert','solid','screen','pattern','gradient','simplex','multigrid','seexpr']
    const validTemplate = (value:unknown) => obj(value)
      && keys(value,['width','height','values','forward','cells','origin','aligned'])
      && integer(value.width,1,256) && integer(value.height,1,256)
      && Array.isArray(value.values) && value.values.length === Number(value.width) * Number(value.height)
      && value.values.every(c => integer(c,0,65535))
      && Array.isArray(value.forward) && value.forward.length === 4 && value.forward.every(c => number(c,-256,256))
      && Array.isArray(value.cells) && value.cells.length === 2 && value.cells.every(c => integer(c,1,1024))
      && Array.isArray(value.origin) && value.origin.length === 2 && value.origin.every(c => integer(c,1,256))
      && typeof value.aligned === 'boolean'
    const validChannel = (channel:Record<string,unknown>) => {
      if (typeof channel.enabled !== 'boolean' || typeof channel.invert !== 'boolean'
          || !number(channel.hardness,0,1) || !rgba(channel.solid)) return false
      const {screen,pattern} = channel
      if ('seexpr' in channel) {
        const {seexpr}=channel
        return screen===null && channel.enabled && !('pattern' in channel) && !('gradient' in channel)
          && !('simplex' in channel) && !('multigrid' in channel) && typeof seexpr==='string'
          && !seexpr.includes('\0') && !/[\uD800-\uDFFF]/u.test(seexpr) && new TextEncoder().encode(seexpr).length<=16384
      }
      if ('multigrid' in channel) {
        const {multigrid}=channel
        const rgb=(value:unknown)=>Array.isArray(value) && value.length===3 && value.every(c=>integer(c,0,255))
        return screen===null && !('pattern' in channel) && !('gradient' in channel) && !('simplex' in channel)
          && channel.enabled && obj(multigrid)
          && keys(multigrid,['rgba','divisions','dimensions','offset','ratios','lineColor','lineWidth','connector','connectorColor','connectorWidth'])
          && Array.isArray(multigrid.rgba) && multigrid.rgba.length===1024 && multigrid.rgba.every(c=>integer(c,0,255))
          && integer(multigrid.divisions,0,100) && integer(multigrid.dimensions,3,36) && number(multigrid.offset,0,.5)
          && Array.isArray(multigrid.ratios) && multigrid.ratios.length===3 && multigrid.ratios.every(c=>number(c,-2,2))
          && rgb(multigrid.lineColor) && rgb(multigrid.connectorColor) && integer(multigrid.connector,0,5)
          && integer(multigrid.lineWidth,0,10000) && integer(multigrid.connectorWidth,0,10000)
      }
      if ('simplex' in channel) {
        const {simplex}=channel
        return screen===null && !('pattern' in channel) && !('gradient' in channel) && channel.enabled && obj(simplex)
          && keys(simplex,['permutation','frequency','ratioX','ratioY','looping'])
          && Array.isArray(simplex.permutation) && simplex.permutation.length===256
          && simplex.permutation.every(c=>integer(c,0,255)) && new Set(simplex.permutation).size===256
          && number(simplex.frequency,0,1e5) && number(simplex.ratioX,0,1e5) && number(simplex.ratioY,0,1e5)
          && typeof simplex.looping==='boolean'
      }
      if ('gradient' in channel) {
        const {gradient}=channel
        const coordinates=(v:unknown)=>Array.isArray(v) && v.length===2 && v.every(pair =>
          Array.isArray(pair) && pair.length===2 && number(pair[0],-1e6,1e6) && integer(pair[1],0,4))
        return screen===null && !('pattern' in channel) && channel.enabled && obj(gradient)
          && keys(gradient,['rgba','start','end','relative','polar','shape','repeat','reverse','dither','antialias'])
          && Array.isArray(gradient.rgba) && gradient.rgba.length===1024 && gradient.rgba.every(c=>integer(c,0,255))
          && coordinates(gradient.start) && coordinates(gradient.end)
          && Array.isArray(gradient.relative) && gradient.relative.length===2 && gradient.relative.every(c=>typeof c==='boolean')
          && typeof gradient.polar==='boolean' && typeof gradient.reverse==='boolean' && typeof gradient.dither==='boolean'
          && integer(gradient.shape,0,8) && integer(gradient.repeat,0,2) && number(gradient.antialias,0,1e5)
      }
      if ('pattern' in channel) {
        return screen === null && channel.enabled && obj(pattern) && keys(pattern,['matrix','denominator','width','height','values'])
          && (!('denominator' in pattern) || Array.isArray(pattern.denominator) && pattern.denominator.length === 2
            && pattern.denominator.every(c => number(c,-1e10,1e10)))
          && Array.isArray(pattern.matrix) && pattern.matrix.length === 6 && pattern.matrix.every(c => number(c,-1e10,1e10))
          && integer(pattern.width,1,256) && integer(pattern.height,1,256)
          && Array.isArray(pattern.values) && pattern.values.length === 2 * Number(pattern.width) * Number(pattern.height)
          && pattern.values.every(c => integer(c,0,255))
      }
      return screen === null || (channel.enabled && obj(screen)
        && keys(screen,['matrix','shape','template','interpolation','equalize','brightness','contrast','invert','foreground','background'])
        && Array.isArray(screen.matrix) && screen.matrix.length === 6 && screen.matrix.every(c => number(c,-1e10,1e10))
        && (!('template' in screen) || screen.equalize === true && validTemplate(screen.template))
        && (!('shape' in screen) || integer(screen.shape,0,9)) && integer(screen.interpolation,0,1) && typeof screen.equalize === 'boolean' && typeof screen.invert === 'boolean'
        && number(screen.brightness,0,1) && number(screen.contrast,0,1) && rgba(screen.foreground) && rgba(screen.background))
    }
    const hasChannels = Object.prototype.hasOwnProperty.call(v,'channels')
    return v.version === 3 && keys(v,[...common,...channelKeys,'alpha','foreground','background',...(hasChannels?['channels']:[])])
      && typeof v.alpha === 'boolean' && rgba(v.foreground) && rgba(v.background) && validChannel(v)
      && (!hasChannels || Array.isArray(v.channels) && v.channels.length === 3
        && v.channels.every(channel => obj(channel) && keys(channel,channelKeys) && validChannel(channel)))
  }
  if (v.kind === 'palettize') {
    const hasOrdered = Object.prototype.hasOwnProperty.call(v,'ordered')
    const ordered = v.ordered as Record<string,unknown> | undefined
    return v.version === 3 && keys(v,[...common,'colors','lab','alphaMode','alphaClip','alphaIndex',...(hasOrdered ? ['ordered'] : [])])
    && (!hasOrdered || !!ordered && typeof ordered === 'object'
      && keys(ordered,['mode','scale','color','alpha']) && integer(ordered.mode,0,1)
      && number(ordered.scale,0,1) && (ordered.color === null || validDither(ordered.color))
      && (ordered.alpha === null || v.alphaMode === 3 && validDither(ordered.alpha)))
    && typeof v.lab === 'boolean' && integer(v.alphaMode,0,hasOrdered ? 3 : 2) && number(v.alphaClip,0,1) && integer(v.alphaIndex,0,65535)
    && Array.isArray(v.colors) && v.colors.length <= 256
    && v.colors.every(color => Array.isArray(color) && color.length === 4
      && color.every((value,index) => integer(value,0,index === 3 ? 65535 : 255)))
  }
  if (v.kind === 'gradientMap') {
    const hasDither = Object.prototype.hasOwnProperty.call(v,'dither')
    if (v.version !== 3 || !keys(v,[...common,'rgba','nearest',...(hasDither ? ['dither'] : [])])
        || typeof v.nearest !== 'boolean' || !Array.isArray(v.rgba)
        || v.rgba.length !== 256 * 4 * (hasDither ? 3 : 1)
        || !v.rgba.every(channel => integer(channel,0,255))) return false
    if (!hasDither) return true
    return v.nearest && validDither(v.dither)
  }
  if (v.kind === 'dodgeBurn') return v.version === 3 && keys(v,[...common,'burn','exposure','tone'])
    && typeof v.burn === 'boolean' && number(v.exposure,0,1) && integer(v.tone,0,2)
  if (v.kind === 'ascCDL' || v.kind === 'colorToAlpha') {
    const colors = v.kind === 'ascCDL' ? ['slope','offset','power'] : ['target']
    const extra = v.kind === 'ascCDL' ? [] : ['threshold','targetVisible']
    return v.version === 3 && keys(v,[...common,...colors,...extra])
      && colors.every(key => {
        const color = v[key]
        return Array.isArray(color) && color.length === 3 && color.every(channel => integer(channel,0,255))
      })
      && (v.kind === 'ascCDL' || integer(v.threshold,-2147483648,2147483647) && typeof v.targetVisible === 'boolean')
  }
  if (v.kind === 'hsvAdjustment') {
    const hueLimit = v.model === 4 ? 100 : v.colorize ? 360 : 180
    return v.version === 3 && keys(v,[...common,'model','hue','saturation','value','colorize','legacy'])
      && integer(v.model,0,4) && typeof v.colorize === 'boolean' && typeof v.legacy === 'boolean'
      && integer(v.hue,v.colorize ? 0 : -hueLimit,hueLimit) && integer(v.saturation,v.colorize ? 0 : -100,100)
      && integer(v.value,-100,100)
  }
  if (v.kind === 'hsvSaturation') return v.version === 3 && keys(v,[...common,'amount']) && number(v.amount,-1,1)
  if (v.kind === 'colorBalance') return v.version === 3 && keys(v,[...common,'shadows','midtones','highlights','preserveLuminosity']) && typeof v.preserveLuminosity==='boolean' && ['shadows','midtones','highlights'].every(k=>Array.isArray(v[k]) && (v[k] as unknown[]).length===3 && (v[k] as unknown[]).every(x=>number(x,-1,1)))
  if (v.kind === 'invert') return v.version === 2 && keys(v, common)
  if (v.kind === 'desaturate') return v.version === 2 && keys(v, [...common, 'type']) && Number.isInteger(v.type) && number(v.type, 0, 5)
  if (v.kind === 'posterize') return v.version === 2 && keys(v, [...common, 'steps']) && Number.isInteger(v.steps) && number(v.steps, 2, 128)
  if (v.version !== 1 || !keys(v, [...common, 'radiusX', 'radiusY', 'amount', 'threshold', 'lightnessOnly', 'spatialPolicy']) || !number(v.radiusX, 0, v.kind==='gaussian'?100:99.99) || !number(v.radiusY, 0, v.kind==='gaussian'?100:99.99)) return false
  if (v.kind === 'gaussian') return v.spatialPolicy === 'gaussian-halo-v1' && v.amount === .5 && v.threshold === 0 && v.lightnessOnly === true
  return v.kind === 'unsharp' && v.spatialPolicy === 'unsharp-lab-halo-v1' && v.radiusY === v.radiusX && number(v.amount, 0, 99.99) && Number.isInteger(v.threshold) && number(v.threshold, 0, 255) && typeof v.lightnessOnly === 'boolean'
}
/** Native FilterOp exposes Size/Rotation/Mirror and static painter opacity.
 * Its alpha8 dab is baked by the importer: IMAGE uses GrayA * alpha, never RGB
 * paint. Pixel-only Flow/Dual/Scatter/Softness/Sharpness are not inherited.
 * Full library validation still owns every asset/profile/GIH numeric field. */
export function hasFilterMask192Scope(v:unknown):boolean { return filterMask192Structure(v) }
export function filterMask192Structure(v:unknown,policy?:BrushStructurePolicy):boolean {
 const stationary=isStationary195Structure(v,policy)
  if (!obj(v) || v.version !== (stationary?195:192) || v.model !== 'mixer' || v.category !== 'wet' || v.paperInteraction !== 0 || !isFilterMask192Payload(v.filter) || !obj(v.tip) || !obj(v.behavior) || !obj(v.mixer)) return false
  if (['wet', 'scatter', 'spray', 'sketch', 'bristle', 'curveTrace', 'hatching', 'grid', 'particle', 'experiment', 'deform', 'clone', 'mypaint', 'tangentNormal'].some(k => v[k] !== undefined)) return false
  const t = v.tip, b = v.behavior, m = v.mixer
  if (!['round', 'procedural', 'bitmap'].includes(String(t.kind)) || !keys(t, ['kind', 'mask', 'maskBounds', 'hardness', 'aspect', 'rotation', 'angle', 'profile', 'animation', 'imageSampling', 'autoNoise', 'autoShape', 'alphaThreshold'])) return false
  if (!isBrushBehavior(b) || !keys(b, ['version', ...(stationary?['timing']:[]), 'rendering', 'spacing', 'rotation', 'strokeInput', 'speedInput', 'sequentialRandom', 'clockRead', 'dynamics', 'modulations', 'mirror', 'precision'])) return false
  for (const field of ['dynamics', 'modulations']) if (b[field] !== undefined && (!obj(b[field]) || !keys(b[field], ['size', 'angle', 'grainDepth']))) return false
  const r = b.rendering
  if (!obj(r) || !keys(r, ['mode', 'accumulation', 'blendMode', 'wetEdges', 'burntEdges', 'burntEdgesMode', 'opacityCeiling']) || r.mode !== 'buildUp' || r.accumulation !== 'directOver' || r.blendMode !== 'normal' || r.wetEdges !== 0 || r.burntEdges !== 0 || r.burntEdgesMode !== 'multiply') return false
  if (!keys(m, ['load', 'pickup', 'strength', 'initialLoad', 'source']) || m.load !== 0 || m.initialLoad !== 0 || m.pickup !== 1 || m.strength !== 1 || m.source !== 'previousCanvas') return false
  if (v.flow !== 1 || v.flowPer !== 'stamp' || !flat(v.flowByPressure) || !flat(v.opacityByPressure)) return false
  if (v.texture !== undefined) {
    const x = v.texture
    if (!obj(x) || x.material !== undefined || x.eraseId !== undefined || !obj(x.application) || !keys(x.application, ['mode', 'soft']) || typeof x.application.soft !== 'boolean' || !['multiply', 'subtract', 'darken', 'overlay', 'linearDodge', 'linearBurn', 'colorDodge', 'colorBurn', 'hardMixPhotoshop', 'hardMixSofterPhotoshop', 'height', 'linearHeight', 'heightPhotoshop', 'linearHeightPhotoshop'].includes(String(x.application.mode))) return false
  }
  return true
}
