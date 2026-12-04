import type {BrushDescriptor} from './brushes.js'
import {isBrushSequentialOpacityFlowCompatible} from './brushSequentialOpacityFlow.js'
import {isBrushBehavior} from './brushBehavior.js'
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const keys=(v:Record<string,unknown>,allowed:readonly string[])=>Object.keys(v).every(k=>allowed.includes(k))
/** Inspect one behavior control graph, excluding dual descriptors. Children are
 * validated separately by the existing recursive library/portable walker. */
export function usesRecordedPen188Controls(value:unknown):boolean{
 const seen=new Set<object>();const visit=(v:unknown):boolean=>{if(!v||typeof v!=='object'||seen.has(v))return false;seen.add(v);if(obj(v)&&(v.control==='barrelRotation'||v.control==='tangentialPressure'))return true;return Object.entries(v).some(([key,child])=>key!=='dual'&&visit(child))};return visit(value)
}
/** #872: root adapted paintops read pen twist/tangential pressure and PressureIn
 * from the same paint information as Pixel; no dual pairs. */
export function hasAdapterSensor872Scope(value:unknown):boolean{
 return obj(value)&&obj(value.behavior)&&value.behavior.dual===undefined&&['clone','tangentNormal','bristle','curveTrace','hatching','deform','filter','sketch','spray'].some(k=>value[k]!==undefined)
}
/** Exact root Pixel first slice; no implied admission for other engines/children. */
export function hasRecordedPen188Scope(value:unknown):boolean{
 if(!obj(value)||value.version!==188||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.tip)||!obj(value.behavior)||!usesRecordedPen188Controls(value.behavior))return false
 if(['mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>value[k]!==undefined))return false
 const tip=value.tip,b=value.behavior,r=b.rendering
 if(!['round','procedural','bitmap'].includes(typeof tip.kind==='string'?tip.kind:'')||['animation','color','material','autoNoise','autoShape','alphaThreshold'].some(k=>tip[k]!==undefined))return false
 if(tip.profile!==undefined&&(!obj(tip.profile)||tip.profile.kind!=='standard'||tip.profile.shape!=='ellipse'))return false
 if(!keys(b,['version','rendering','spacing','rotation','modulations','speedInput','colorAdjustment','precision','strokeInput','sequentialRandom'])||!obj(r)||!keys(r,['mode','accumulation','blendMode','wetEdges','burntEdges','burntEdgesMode','opacityCeiling'])||r.mode!=='buildUp'||r.accumulation!=='directOver'||r.blendMode!=='normal'||(r.wetEdges??0)!==0||(r.burntEdges??0)!==0||(r.burntEdgesMode??'multiply')!=='multiply'||r.opacityCeiling!==undefined&&r.opacityCeiling!=='uniform')return false
 if(b.speedInput!==undefined&&(!obj(b.speedInput)||!keys(b.speedInput,['version','space','maximum','estimator'])||b.speedInput.version!==1||b.speedInput.space!=='view'||b.speedInput.maximum!==30||b.speedInput.estimator!=='grafettoEMA30ms'))return false
 const ordered = b.sequentialRandom !== undefined
 if (ordered && (!obj(b.sequentialRandom) || b.sequentialRandom.policy !== 'opacityFlow')) return false
 const leaf=(v:unknown,additive:boolean,pressureHistory=false):boolean=>{
   if(!obj(v)||!keys(v,['control','minimum','jitter','curve','randomSource','period','periodic'])||v.minimum!==0||v.jitter!==0||typeof v.control!=='string')return false
   if(!additive&&(v.control==='dabProgress'||v.control==='distance'||v.control==='time'))return isBrushBehavior({version:2,dynamics:{size:v}})
   if(v.period!==undefined||v.periodic!==undefined)return false
   if(additive&&v.control==='strokeRandom')return v.randomSource!==undefined&&isBrushBehavior({version:2,dynamics:{size:v}})
   if(v.randomSource!==undefined)return false
   if (v.control === 'random') return (additive || pressureHistory) && ordered && isBrushBehavior({version:2,dynamics:{size:v}})
   const supported=additive?['barrelRotation','tiltDirection']:['pressure','off','tangentialPressure','perspective','kritaXTiltDegrees','kritaYTiltDegrees','kritaDeclination',...(b.speedInput===undefined?[]:['speed'])]
   return (supported.includes(v.control)||!additive&&pressureHistory&&v.control==='pressureIn')&&isBrushBehavior({version:2,dynamics:{size:v}})
 }
 const response=(v:unknown):boolean=>{if(!obj(v))return false;if(v.combine===undefined)return leaf(v,false,true);const c=v.combine;return keys(v,['control','minimum','jitter','combine'])&&v.control==='off'&&v.minimum===0&&v.jitter===0&&obj(c)&&keys(c,['mode','scaling','additive','constant','absolute'])&&typeof c.mode==='string'&&['product','sum','max','min','difference'].includes(c.mode)&&Array.isArray(c.scaling)&&Array.isArray(c.additive)&&(c.scaling.length+c.additive.length>=1||c.absolute!==undefined)&&c.scaling.length+c.additive.length+Number(c.absolute!==undefined)<=16&&c.scaling.every(x=>leaf(x,false,true))&&c.scaling.filter(x=>obj(x)&&x.control==='pressureIn').length<=1&&c.additive.every(x=>leaf(x,true))&&(c.constant===undefined||typeof c.constant==='number'&&Number.isFinite(c.constant)&&c.constant>=0&&c.constant<=1)}
 const hsv=(k:string,v:unknown):boolean=>{if(!obj(v)||!obj(v.combine))return false;const c=v.combine;return keys(v,['control','minimum','jitter','combine'])&&v.control==='off'&&v.minimum===0&&v.jitter===0&&keys(c,['mode','scaling','additive','constant','policy'])&&c.policy===(k==='hue'?'native-hue-v1':'native-hsv-strength-v1')&&typeof c.mode==='string'&&['product','sum','max','min','difference'].includes(c.mode)&&Array.isArray(c.scaling)&&Array.isArray(c.additive)&&c.scaling.length+c.additive.length>=1&&c.scaling.length+c.additive.length<=10&&c.scaling.every(x=>leaf(x,false))&&c.additive.every(x=>leaf(x,true))&&typeof c.constant==='number'&&c.constant>=0&&c.constant<=1}
 if(b.colorAdjustment!==undefined&&(!obj(b.colorAdjustment)||!Object.entries(b.colorAdjustment).every(([k,v])=>hsv(k,v))))return false
 if(b.spacing!==undefined&&(!obj(b.spacing)||b.spacing.dynamics!==undefined))return false
 if(b.modulations!==undefined&&(!obj(b.modulations)||!keys(b.modulations,['size','opacity','flow'])||!Object.values(b.modulations).every(v=>Array.isArray(v)&&v.length>=1&&v.length<=3&&v.every(response))))return false
 if(b.rotation!==undefined){const rot=b.rotation;if(!obj(rot)||!keys(rot,['follow','random','composition'])||rot.follow!==0||rot.random!=='none')return false;if(rot.composition!==undefined){const c=rot.composition;if(!obj(c)||!keys(c,['strength','additive','scaling','scalingMode','absolute'])||!Array.isArray(c.additive)||!c.additive.every(x=>leaf(x,true))||c.scaling!==undefined&&(!Array.isArray(c.scaling)||!c.scaling.every(x=>leaf(x,false,true))||c.scaling.filter(x=>obj(x)&&x.control==='pressureIn').length>1))return false}}
 const rotationAbsolute = obj(b.rotation) && obj(b.rotation.composition)
   && b.rotation.composition.absolute !== undefined
 const sizeLikeAbsolute = obj(b.modulations) && Object.values(b.modulations)
   .some(controls => Array.isArray(controls)
     && controls.some(control => obj(control) && obj(control.combine) && control.combine.absolute !== undefined))
 if ((b.strokeInput !== undefined) !== (rotationAbsolute || sizeLikeAbsolute)
   || obj(b.strokeInput) && b.strokeInput.fanCorners !== undefined && !rotationAbsolute) return false
 return isBrushBehavior(b) && (!ordered || isBrushSequentialOpacityFlowCompatible(value as unknown as BrushDescriptor))
}
