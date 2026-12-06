import {isStationary195Structure,type BrushStructurePolicy} from './brushStructurePolicy.js'
import{BRUSH_BLEND_MODES,isBrushBehavior,isNativePressureRateTiming,type BrushBlendMode}from'./brushBehavior.js'
import{isExperimentComposite,type ExperimentComposite}from'./brushExperiment.js'
export type DeformComposite=BrushBlendMode|ExperimentComposite
export interface BrushDeform{version:1;sourcePolicy?:'canonical-begin-v1';mode:1|2|3|4|5|6|7|8;amount:number;counter:boolean;bilinear:boolean;density:number;jitter:number;baseScale:number;nativeAspect?:number;rotationBase?:number;rotationConstant?:true;composite?:DeformComposite}
export function isBrushDeform(value:unknown):value is BrushDeform{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const v=value as Record<string,unknown>,n=(x:unknown,a:number,b:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b
 return Object.keys(v).every(k=>['version','sourcePolicy','mode','amount','counter','bilinear','density','jitter','baseScale','nativeAspect','rotationBase','rotationConstant','composite'].includes(k))&&(v.composite===undefined||v.composite!=='normal'&&v.composite!=='pixelCopy'&&(BRUSH_BLEND_MODES.includes(v.composite as BrushBlendMode)||isExperimentComposite(v.composite)))&&v.version===1&&(v.sourcePolicy===undefined||v.sourcePolicy==='canonical-begin-v1')&&Number.isInteger(v.mode)&&n(v.mode,1,8)&&n(v.amount,0,1)&&n(v.density,0,1)&&n(v.jitter,0,10)&&n(v.baseScale,.01,10)&&(v.nativeAspect===undefined||n(v.nativeAspect,.01,2))&&(v.rotationBase===undefined||n(v.rotationBase,-2*Math.PI,2*Math.PI))&&(v.rotationConstant===undefined||(v.rotationConstant===true&&v.rotationBase!==undefined))&&typeof v.counter==='boolean'&&typeof v.bilinear==='boolean'
}
export function usesDeformErase(value:unknown):boolean {
 const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!record(value)||!record(value.deform))return false
 const d=value
 if(!record(d.behavior)||d.behavior.erase!==true||!record(d.mixer)||d.mixer.smearAlpha!==false)return false
 const spacing=d.behavior.spacing
 if(!record(spacing)||spacing.mode!=='diameter'||spacing.isotropic!==true||typeof spacing.coefficient!=='number')return false
 if(spacing.coefficient>100)return (d.version===195||d.version===214||d.version===270)&&spacing.coefficient<=500
 return spacing.coefficient>0&&[51,145,160,165,195].some(version=>version===d.version)
}
export function isDeformDescriptor(d:Record<string,unknown>,policy?:BrushStructurePolicy):boolean{
 const stationary=isStationary195Structure(d,policy)
 if(d.deform===undefined)return true
 const b=d.behavior,m=d.mixer,record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(isBrushDeform(d.deform)&&d.deform.rotationBase!==undefined){
  if(!record(b)||!record(d.tip)||typeof d.tip.angle!=='number'||!Number.isFinite(d.tip.angle))return false
  const r=b.rotation
  if(r===undefined){
   if(d.deform.rotationConstant!==true)return false
   const delta=d.tip.angle-d.deform.rotationBase
   if(Math.abs(Math.cos(delta)+1)>1e-9||Math.abs(Math.sin(delta))>1e-9)return false
  }else{
   if(d.deform.rotationConstant!==undefined)return false
   const delta=d.tip.angle-d.deform.rotationBase
   if(Math.abs(Math.cos(delta)-1)>1e-9||Math.abs(Math.sin(delta))>1e-9)return false
   if(!record(r)||r.follow!==0||r.random!=='none'||!record(r.composition)||Object.keys(r).some(key=>!['follow','random','composition'].includes(key)))return false
   const input=b.strokeInput
   if(input!==undefined&&(!record(input)||input.fanCorners!==undefined))return false
   if(!isBrushBehavior({version:2,rotation:r,...(input===undefined?{}:{strokeInput:input})}))return false
  }
 }
 return isBrushDeform(d.deform)&&(d.deform.nativeAspect===undefined||record(d.tip)&&d.tip.kind==='round'&&d.tip.aspect===1)&&(d.deform.sourcePolicy===undefined||stationary||(d.version===145||d.version===214)||hasDeformTimer160Scope(d,policy))&&(d.deform.composite===undefined||record(b)&&b.erase===undefined&&record(m)&&m.smearAlpha===false)&&d.model==='mixer'&&record(m)&&m.source==='previousCanvas'&&m.algorithm===undefined&&m.sampling===undefined&&m.foreground===undefined&&m.paintThickness===undefined&&['experiment','particle','grid','hatching','sketch','spray','bristle','curveTrace','scatter','texture','wet'].every(k=>d[k]===undefined)&&d.paperInteraction===0&&record(b)&&b.version===2&&(d.deform.sourcePolicy===undefined||b.erase===undefined||usesDeformErase(d))&&b.dual===undefined&&((stationary||b.timing===undefined)||hasDeformTimer160Scope(d,policy))&&b.wetMix===undefined&&b.taper===undefined&&record(b.rendering)&&b.rendering.accumulation==='directOver'&&b.rendering.blendMode==='normal'&&b.rendering.wetEdges===0&&b.rendering.burntEdges===0
}

/** The host timer keeps its literal v195 payload, including the source policy. */
export function hasWideStationaryDeformSpacing(d:Record<string,unknown>):boolean {
 const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(d.version!==195||!isBrushDeform(d.deform)||!record(d.behavior))return false
 const {spacing,erase,dual,timing}=d.behavior
 return (erase===undefined||usesDeformErase(d))&&dual===undefined&&record(timing)&&timing.version===2&&record(spacing)
   &&Object.keys(spacing).length===3&&spacing.mode==='diameter'&&spacing.isotropic===true
   &&typeof spacing.coefficient==='number'&&spacing.coefficient>100&&spacing.coefficient<=500
}

/** Root current-source Deform with native spacing beyond the old100 bound. */
export function hasDeformWide214Scope(value:unknown):boolean {
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!obj(value)||value.version!==214||!isDeformDescriptor(value)||!obj(value.deform)||(value.deform.sourcePolicy!==undefined&&value.deform.sourcePolicy!=='canonical-begin-v1')||!obj(value.tip)||value.tip.kind!=='round'||!obj(value.behavior))return false
 const b=value.behavior,s=b.spacing
 return ['clone','filter','mypaint','tangentNormal'].every(k=>value[k]===undefined)&&b.timing===undefined&&(b.erase===undefined||usesDeformErase(value))&&obj(s)&&Object.keys(s).every(k=>['mode','coefficient','isotropic'].includes(k))&&s.mode==='diameter'&&s.isotropic===true&&typeof s.coefficient==='number'&&Number.isFinite(s.coefficient)&&s.coefficient>100&&s.coefficient<=500
}

/** Transaction-source opt-in; old current-data Deform remains unchanged. */
export function hasDeformOldData145Scope(value:unknown,policy?:BrushStructurePolicy):boolean{
 const stationary=isStationary195Structure(value,policy)
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const d=value as Record<string,unknown>
 if(stationary)return ['clone','mypaint','tangentNormal','filter'].every(k=>d[k]===undefined)&&isDeformDescriptor(d,policy)&&!!d.deform&&(d.deform as BrushDeform).sourcePolicy==='canonical-begin-v1'
 if(d.version===214)return hasDeformWide214Scope(d)&&!!d.deform&&(d.deform as BrushDeform).sourcePolicy==='canonical-begin-v1'
 if(d.version!==145)return hasDeformTimer160Scope(d,policy)
 return ['clone','mypaint','tangentNormal','filter'].every(k=>d[k]===undefined)&&d.version===145&&isDeformDescriptor(d,policy)&&!!d.deform&&(d.deform as BrushDeform).sourcePolicy==='canonical-begin-v1'
}

/** Existing canonical source145 plus static native airbrush scheduler. */
export function hasDeformTimer160Scope(value:unknown,_policy?:BrushStructurePolicy):boolean{
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!obj(value)||!Number.isInteger(value.version)||Number(value.version)<160||!obj(value.tip)||!obj(value.behavior)||!obj(value.mixer))return false
 const b=value.behavior,c=b.timing,t=value.tip,m=value.mixer,r=b.rendering,spacing=b.spacing
 if(!isNativePressureRateTiming(c,Number(value.version)>=165))return false
 if(t.kind!=='round'||['profile','animation','color','material','imageSampling','autoNoise','autoShape'].some(k=>t[k]!==undefined)||!obj(r)||r.mode!=='buildUp'||!obj(spacing)||spacing.mode!=='diameter'||spacing.isotropic!==true||typeof spacing.coefficient!=='number'||!Number.isFinite(spacing.coefficient)||spacing.coefficient<=0||spacing.coefficient>(value.version===270?500:100)||Object.keys(spacing).some(k=>!['mode','coefficient','isotropic'].includes(k)))return false
 if(m.load!==0||m.initialLoad!==0||m.pickup!==1||m.strength!==1||typeof m.smearAlpha!=='boolean'||Object.keys(m).some(k=>!['load','initialLoad','pickup','strength','source','smearAlpha'].includes(k)))return false
 const behavior={...b};delete behavior.timing
 if(value.version===270)return hasDeformWide214Scope({...value,version:214,behavior})&&obj(value.deform)&&value.deform.sourcePolicy==='canonical-begin-v1'
 return hasDeformOldData145Scope({...value,version:145,behavior})
}
