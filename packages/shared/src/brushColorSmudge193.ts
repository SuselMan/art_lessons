import {isStationary195Structure,STATIONARY195_STRUCTURE,type BrushStructurePolicy} from './brushStructurePolicy.js'
import {BRUSH_BLEND_MODES,isBrushBehavior,type BrushBlendMode} from './brushBehavior.js'
import {isMarkerComposite,type MarkerComposite} from './brushRgbComposite.js'
import {isPixelModuloMode,type PixelModuloMode} from './brushPixelModulo.js'
/** #872: other RGBA8 GenericSC/HSL/binary ops reused from the Pixel brushBlend bank.
 * Modulo (lookup table) and SAI (GenericSCAlpha) stay Wash merge ops only. */
const channelAndNormalModes = [
  'pixelCopyRed', 'pixelCopyGreen', 'pixelCopyBlue', 'pixelCombineNormal', 'pixelTangentNormalMap',
] as const
type ColorSmudgeRgbTransfer = typeof channelAndNormalModes[number]
export function isColorSmudgeRgbTransfer(value: unknown): value is ColorSmudgeRgbTransfer {
  return (channelAndNormalModes as readonly unknown[]).includes(value)
}
export type ColorSmudgeForeground872 = ColorSmudgeRgbTransfer | Exclude<MarkerComposite, PixelModuloMode | 'luminositySAI' | 'softLightPhotoshop' | 'copy' | 'behind' | 'greater' | 'dissolve'>
const NOT_FOREGROUND872:readonly string[]=['luminositySAI','softLightPhotoshop','copy','behind','greater','dissolve']
export function isColorSmudgeForeground872(v:unknown):v is ColorSmudgeForeground872 { return isColorSmudgeRgbTransfer(v)||isMarkerComposite(v)&&!isPixelModuloMode(v)&&!NOT_FOREGROUND872.includes(v) }
/** 'alphaDarken' is the Wash-only colour-rate op (Krita's indirect painter op). */
export type ColorSmudgeComposite193 = BrushBlendMode | 'dodge' | 'burn' | 'grainMerge' | 'grainExtract' | 'negation' | 'erase' | 'parallel' | 'behind' | 'alphaDarken' | ColorSmudgeForeground872
export const COLOR_SMUDGE193_COMPOSITES:readonly ColorSmudgeComposite193[]=[...BRUSH_BLEND_MODES,'dodge','burn','grainMerge','grainExtract','negation','erase','parallel','behind']
/** Wash merge ops outside BrushBlendMode; rendering.blendMode stays 'normal'. */
export type ColorSmudgeWashComposite193=ColorSmudgeRgbTransfer|'grainMerge'|'grainExtract'|'negation'|'parallel'|'behind'|'erase'|Exclude<MarkerComposite,'copy'|'softLightPhotoshop'>
/** Krita Copy merges whole temporary cells; the smudge scratch has no cell model. */
export function isColorSmudgeWashComposite193(v:unknown):v is ColorSmudgeWashComposite193 { return isColorSmudgeRgbTransfer(v)||(COLOR_SMUDGE193_WASH_COMPOSITES as readonly unknown[]).includes(v)||isMarkerComposite(v)&&v!=='copy'&&v!=='softLightPhotoshop' }
export const COLOR_SMUDGE193_WASH_COMPOSITES:readonly ColorSmudgeWashComposite193[]=['grainMerge','grainExtract','negation','parallel','behind','erase']
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const keys=(v:Record<string,unknown>,allowed:readonly string[])=>Object.keys(v).every(k=>allowed.includes(k))
const unit=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1
/** Whole native Smudge role. Numeric/resource primitives remain validated by
 * isBrushLibrary. No foreign engine, independent mask or carried reservoir can
 * acquire this capability merely by choosing a version or composite alias. */
export function hasColorSmudge193Scope(v:unknown):boolean { return colorSmudge193Structure(v) }
/** Krita saved Wash (airbrushed 195 included): dabs smudge an empty stroke scratch, merged once with the preset composite. */
export function isColorSmudge193Wash(v:unknown):boolean { return (hasColorSmudge193Scope(v)||colorSmudge193Structure(v,STATIONARY195_STRUCTURE))&&obj(v)&&obj(v.behavior)&&obj(v.behavior.rendering)&&v.behavior.rendering.accumulation==='alphaDarken' }
export function colorSmudge193Structure(v:unknown,policy?:BrushStructurePolicy):boolean {
 const stationary=isStationary195Structure(v,policy)
 if(!obj(v)||v.version!==(stationary?195:193)||v.model!=='mixer'||v.paperInteraction!==0||!obj(v.mixer)||!obj(v.tip)||!obj(v.behavior)||!isBrushBehavior(v.behavior))return false
 if(['wet','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>v[k]!==undefined))return false
 const m=v.mixer,t=v.tip,b=v.behavior,r=b.rendering
 if(!keys(m,['load','pickup','strength','initialLoad','smearAlpha','source','pickupDynamics','sampling','foreground','colorRateComposite','algorithm','paintThickness','washComposite'])||m.load!==0||m.initialLoad!==0||m.strength!==1||!unit(m.pickup)||typeof m.smearAlpha!=='boolean'||!['previousCanvas','projectionCanvas'].includes(String(m.source)))return false
 const wash=obj(r)&&r.accumulation==='alphaDarken'
 if(typeof m.colorRateComposite!=='string'||!(wash?m.colorRateComposite==='alphaDarken':(COLOR_SMUDGE193_COMPOSITES as readonly string[]).includes(m.colorRateComposite)||isColorSmudgeForeground872(m.colorRateComposite)))return false
 // Lightness stays out: Krita drops interstroke data for indirect strokes.
 if(wash&&(t.material!==undefined||m.paintThickness!==undefined||b.erase===true))return false
 if(m.washComposite!==undefined&&(!wash||!isColorSmudgeWashComposite193(m.washComposite)||!obj(r)||r.blendMode!=='normal'))return false
 if(!keys(b,['version',...(stationary?['timing']:[]),'rendering','colorAdjustment','spacing','rotation','strokeInput','speedInput','sequentialRandom','clockRead','dynamics','modulations','mirror','scatter','erase','falloff','precision'])||!obj(r)||r.mode!=='buildUp'||(wash?!(BRUSH_BLEND_MODES as readonly string[]).includes(String(r.blendMode)):r.accumulation!=='directOver'||r.blendMode!=='normal')||r.wetEdges!==0||r.burntEdges!==0||r.gammaCorrect===true||r.luminance===true)return false
 if(v.flow!==1||v.flowPer!=='stamp'||!Array.isArray(v.flowByPressure)||v.flowByPressure.length<2||!v.flowByPressure.every(p=>Array.isArray(p)&&p.length===2&&unit(p[0])&&p[1]===1))return false
 if(!['round','procedural','bitmap'].includes(String(t.kind))||t.alphaThreshold!==undefined)return false
 if(t.sourceGeometry!==undefined){const g=t.sourceGeometry;if(t.kind!=='bitmap'||t.animation!==undefined||t.imageSampling!==undefined||!obj(g)||!keys(g,['version','width','height'])||g.version!==1||!['width','height'].every(k=>typeof g[k]==='number'&&Number.isInteger(g[k])&&Number(g[k])>=1&&Number(g[k])<=2048))return false}
 for(const k of ['dynamics','modulations']){const controls=b[k];if(obj(controls)&&['flow','softness','sharpness'].some(target=>target in controls))return false}
 if((m.colorRateComposite==='erase')!==(b.erase===true))return false
 const modern=m.algorithm!==undefined
 if(modern&&!['krita-mask','krita-stamp'].includes(String(m.algorithm)))return false
 if(!modern&&(t.color!==undefined||t.material!==undefined||m.paintThickness!==undefined))return false
 if(modern&&(m.algorithm==='krita-stamp')!==(t.color!==undefined))return false
 if(t.material!==undefined&&(m.algorithm!=='krita-mask'||m.source!=='previousCanvas'||!obj(m.paintThickness)))return false
 if(m.paintThickness!==undefined&&t.material===undefined)return false
 if(m.sampling!==undefined){
  const sampling=m.sampling
  if(!obj(sampling)||sampling.mode!==(modern?'maskMean':'adaptiveMean'))return false
  const hasDynamics=Array.isArray(sampling.radiusDynamics)&&sampling.radiusDynamics.length>0
  const maximum=modern&&!hasDynamics?1:3
  if(typeof sampling.radius!=='number'||!Number.isFinite(sampling.radius)||sampling.radius<0||sampling.radius>maximum)return false
 }
 if(v.texture!==undefined&&(!obj(v.texture)||v.texture.material!==undefined||!obj(v.texture.application)))return false
 return true
}
