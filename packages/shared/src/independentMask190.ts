import {hasPixelColorSource290Scope} from './brushColorSource290.js'
import {hasPixelAlignmentTip} from './brushPixelAlignment.js'
import {isStationary195Structure,type BrushStructurePolicy} from './brushStructurePolicy.js'
import {isBrushBehavior} from './brushBehavior.js'
import {isBrushCurve} from './brushCurves.js'
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const keys=(v:Record<string,unknown>,names:readonly string[])=>Object.keys(v).every(k=>names.includes(k))
export const INDEPENDENT_MASK190_MODES=['multiply','darken','overlay','colorDodge','colorBurn','linearBurn','add','hardMixPhotoshopAlpha','hardMixSofterPhotoshop','subtract'] as const
const otherEngines=['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'] as const
/** Pressure-in requires the native masking role; perspective defaults to one
 * without a perspective assistant and is also valid for ordinary Pixel roots.
 * Inspect only this component's behavior; dual children have their own admission.
 * Never scan descriptor resources, numeric arrays or unrelated metadata. */
export function usesNativeMask190Controls(value:unknown):boolean {
 const seen=new Set<object>()
 const visit=(v:unknown):boolean=>{if(!record(v)&&!Array.isArray(v)||seen.has(v as object))return false;seen.add(v as object);if(record(v)&&v.control==='pressureIn')return true;return Object.entries(v).some(([k,child])=>k!=='dual'&&visit(child))}
 return visit(value)
}
/** Native Pixel mask components only. Asset references/planes/profile parameters
 * are validated by the full library validator; this establishes execution role,
 * not an alternative permissive schema or a version-downgrade proxy. */
export function nativeMaskComponentStructure(value:unknown,root:boolean,revision:190|191|195|202|260=190,policy?:BrushStructurePolicy):value is Record<string,unknown>{
 const stationary=isStationary195Structure(value,policy)
 if(revision===195&&!stationary)return false
 if(!record(value)||value.version!==revision||value.model!=='stamp'||!record(value.tip)||!record(value.behavior)||otherEngines.some(k=>value[k]!==undefined))return false
 const tip=value.tip,b=value.behavior
 const alignment=record(tip.alphaThreshold)&&tip.alphaThreshold.alignment!==undefined
 if(alignment&&(revision!==190||!hasPixelAlignmentTip(tip)))return false
 // Canvas texture materials with masking have a separate feedback contract.
 // Tip Lightness/Gradient resources below remain ordinary mask resources.
 if((revision===190||revision===260)&&root&&record(value.texture)&&value.texture.material!==undefined)return false
 if(typeof tip.kind!=='string'||!['round','procedural','bitmap'].includes(tip.kind)||!stationary&&record(tip.profile)&&tip.profile.kind==='circleBand')return false
 if(!isBrushBehavior(b,false,stationary&&record(tip.profile)&&tip.profile.kind==='circleBand'))return false
 if(b.colorMix!==undefined&&(revision!==190||['color','material','animation','imageSampling'].some(k=>tip[k]!==undefined)))return false
 if(root&&b.colorSource!==undefined){
  const pigment={...b}
  delete pigment.dual
  delete pigment.strokeInput
  delete pigment.sequentialRandom
  if(revision!==190||!hasPixelColorSource290Scope({...value,version:290,behavior:pigment}))return false
 }
 if(!root&&b.colorSource!==undefined&&(revision!==190||!record(b.colorSource)
   ||!['uniformRandom','totalRandom'].includes(String(b.colorSource.kind))||b.colorMix!==undefined
   ||['color','material','animation','imageSampling'].some(k=>tip[k]!==undefined)))return false
 if(root){if((revision===190||revision===260)&&(!record(b.dual)||b.dual.sampling!=='independent'))return false}
 else {
  const texture=value.texture
  if(value.wet!==undefined||value.paperInteraction!==0)return false
  if(texture!==undefined&&(revision===260||!record(texture)||(!record(texture.material)&&!record(texture.application))))return false
  if(!keys(b,['version','rendering','spacing','rotation','strokeInput','speedInput','sequentialRandom','clockRead','dynamics','modulations','mirror','scatter','softness','falloff','erase','precision','colorMix','colorSource']))return false
  if(b.dual!==undefined||b.timing!==undefined||b.erase===true)return false
  const targets=['size','angle','roundness','scatter','flow','opacity']
  if(texture!==undefined)targets.push('grainDepth')
  if(record(tip.alphaThreshold))targets.push('sharpness')
  if(record(tip.profile)&&['standard','radialCurveSoftness','curveRectangleSoftness'].includes(String(tip.profile.kind)))targets.push('softness')
  if(record(tip.material)&&tip.material.kind==='lightness')targets.push('lightnessStrength')
  for(const k of ['dynamics','modulations'])if(record(b[k])&&!keys(b[k],targets))return false
 }
 const strictControls=(v:unknown):boolean=>{
  if(Array.isArray(v))return v.every(strictControls)
  if(!record(v))return true
  if('control'in v&&typeof v.control!=='string')return false
  return Object.entries(v).every(([key,child])=>key==='dual'||strictControls(child))
 }
 if(!strictControls(b))return false
 return true
}
/** Whole native190 pair. No orphan190 or other paint engine gains admission.
 * Existing <=189 descriptor and sensor laws remain versioned separately. */
export function hasIndependentMask190Scope(value:unknown):boolean {
 const revision=record(value)&&value.version===260?260:190
 if(!nativeMaskComponentStructure(value,true,revision)||!record(value.behavior)||!record(value.behavior.dual))return false
 const dual=value.behavior.dual
 if(!nativeMaskComponentStructure(dual.brush,false,revision)||typeof dual.blendMode!=='string'||!(INDEPENDENT_MASK190_MODES as readonly string[]).includes(dual.blendMode))return false
 if(revision===260&&(!record(dual.sizePolicy)||dual.sizePolicy.kind!=='master260'||dual.sizePolicy.maxDiameter!==3000))return false
 if(revision===260){
  const child=dual.brush
  if(!record(child)||!record(value.tip)||!record(child.tip)||value.tip.animation!==undefined||child.tip.animation!==undefined||value.texture!==undefined||value.wet!==undefined||value.scatter!==undefined||child.scatter!==undefined)return false
  if(!record(child.behavior)||!keys(value.behavior,['version','rendering','spacing','speedInput','dual','precision'])||!keys(child.behavior,['version','rendering','spacing','speedInput','precision']))return false
  if(!isBrushCurve(value.sizeByPressure,1)||!isBrushCurve(child.sizeByPressure,1))return false
  for(const tip of [value.tip,child.tip])if(!keys(tip,['kind','hardness','aspect','angle','rotation','profile'])||tip.kind!=='procedural'||tip.aspect!==1||tip.angle!==0||tip.rotation!=='fixed'||!record(tip.profile)||tip.profile.kind!=='standard'||tip.profile.shape!=='ellipse')return false
  const rootRendering=value.behavior.rendering,childRendering=child.behavior.rendering
  if(!record(rootRendering)||!record(childRendering)||rootRendering.blendMode!=='normal'||rootRendering.accumulation!=='alphaDarken'||childRendering.blendMode!=='normal'||childRendering.accumulation!=='alphaDarken')return false
 }
 return revision===260||validNativeMaskSize(dual.sizePolicy,dual.brush)
}
export function validNativeMaskSize(size:unknown,child:unknown):boolean {
 if(size===undefined)return true
 if(!record(size))return false
 if(size.kind==='resource')return keys(size,['kind','diameter'])&&typeof size.diameter==='number'&&size.diameter>=.01&&size.diameter<=10000
 return size.kind==='master260'&&keys(size,['kind','coefficient','maxDiameter'])
  &&size.maxDiameter===3000&&typeof size.coefficient==='number'&&size.coefficient>=.01&&size.coefficient<=8
  &&record(child)&&record(child.tip)&&child.tip.generatorSize===undefined
}
/** Private validator/engine role proof: actual node identity under a valid root,
 * never a cloned descriptor, permissive public child scope or mutable cache. */
export function isIndependentMask190Component(root:unknown,node:unknown):boolean {
 return hasIndependentMask190Scope(root)&&record(root)&&record(root.behavior)&&record(root.behavior.dual)&&(node===root||node===root.behavior.dual.brush)
}
