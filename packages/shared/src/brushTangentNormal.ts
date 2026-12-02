import {TEXTURE191_APPLICATIONS} from './brushTextureCombinations191.js'
import {isBrushCurve} from './brushCurves.js'
import {isStationary195Structure,STATIONARY195_STRUCTURE,type BrushStructurePolicy} from './brushStructurePolicy.js'
/** RGB normal-vector encoding over the ordinary brush mask. */
export interface BrushTangentNormal {
  version:1|274
  alphaDarken?:'creamy'|'hard'
  direction:'tilt'|'direction'|'mix'|'rotation'
  channels:[number,number,number]
  elevationSensitivity:number
  mix:number
  /** Native checked option retained by whole root195; allocation selects the1x1 shortcut. */
  sharpnessChecked?:boolean
}
export function isTangentNormalDescriptor(d:Record<string,unknown>,policy?:BrushStructurePolicy):boolean {
 const stationary=isStationary195Structure(d,policy)
  if(d.tangentNormal===undefined)return true
  const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
  const t=d.tangentNormal,b=d.behavior
  if(d.version===273||record(t)&&t.version===274)return hasTangentNormalWash136Scope(d,policy)
  const rotation=d.version===216||d.version===217
  const textured=d.version===295||stationary&&d.texture!==undefined
  const tip=d.tip
  const material=record(tip)?tip.material:undefined
  const animation=record(tip)?tip.animation:undefined
  const lightness=record(material)&&material.kind==='lightness'&&material.strength===1&&d.texture===undefined
    &&record(tip)&&tip.kind==='bitmap'&&tip.imageSampling===undefined
    &&(animation===undefined||record(animation)&&['incremental','random','pressure','velocity','angular','xtilt','ytilt','dimensions'].includes(String(animation.mode)))
    &&record(b)&&record(b.rendering)&&b.rendering.accumulation==='directOver'&&b.rendering.blendMode==='normal'
  return isTangentNormalOptions(t,stationary||d.version===209,rotation||textured)
    &&(textured|| (rotation ? record(t)&&t.direction==='rotation' : !record(t)||t.direction!=='rotation'))
    &&(!textured||hasTangentTexture295Scope(d))&&d.model==='stamp'&&d.paperInteraction===0
    &&['mypaint','clone','filter','deform','experiment','particle','grid','hatching','sketch','spray','bristle','curveTrace','mixer','wet'].every(k=>d[k]===undefined)
    &&record(tip)&&tip.color===undefined&&(material===undefined||lightness)
    &&record(b)&&b.version===2&&b.dual===undefined&&b.wetMix===undefined&&b.colorAdjustment===undefined
    &&['hue','saturation','brightness'].every(k=>!record(b.dynamics)||b.dynamics[k]===undefined)
    &&['hue','saturation','brightness'].every(k=>!record(b.modulations)||b.modulations[k]===undefined)
    &&record(b.rendering)&&(d.version===216 ? b.rendering.accumulation==='directOver' : d.version===217 ? hasTangentNormalWash136Scope(d,policy) : b.rendering.accumulation==='directOver'||hasTangentNormalWash136Scope(d,policy))
}

export function hasTangentTexture295Scope(value:unknown):boolean {
 const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!record(value)||!record(value.texture))return false
 if(value.version===273||value.version===195&&record(value.tangentNormal)&&value.tangentNormal.version===274)
   return hasTangentNormalWash136Scope(value,STATIONARY195_STRUCTURE)
 const timed=value.version===195
 if(value.version!==295&&!timed||value.model!=='stamp'||value.paperInteraction!==0
   ||!isTangentNormalOptions(value.tangentNormal,timed,true)||!record(value.behavior))return false
 const b=value.behavior,r=b.rendering
 if(timed ? !record(b.timing)||b.timing.version!==2 : b.timing!==undefined)return false
 return isTangentScalarTexture(value.texture)
  &&b.version===2&&['dual','wetMix','colorAdjustment'].every(k=>b[k]===undefined)
  &&record(r)&&r.accumulation==='directOver'&&r.blendMode==='normal'
}

function isTangentScalarTexture(value:unknown):boolean {
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const {material,application}=value as Record<string,unknown>
 if(material!==undefined||!application||typeof application!=='object'||Array.isArray(application))return false
 const {mode,soft}=application as Record<string,unknown>
 return Object.keys(application).length===2&&TEXTURE191_APPLICATIONS.some(candidate=>candidate===mode)&&typeof soft==='boolean'
}

function isTangentNormalOptions(t:unknown,stationary=false,rotation=false):boolean {
 const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 return record(t)&&Object.keys(t).every(k=>['version','direction','channels','elevationSensitivity','mix',...(stationary?['sharpnessChecked']:[])].includes(k))&&Object.keys(t).length===(stationary?6:5)&&(!stationary||typeof t.sharpnessChecked==='boolean')&&t.version===1&&['tilt','direction','mix',...(rotation?['rotation']:[])].includes(String(t.direction))
    &&Array.isArray(t.channels)&&t.channels.length===3&&t.channels.every(x=>Number.isInteger(x)&&x>=0&&x<=5)
    &&typeof t.elevationSensitivity==='number'&&Number.isFinite(t.elevationSensitivity)&&t.elevationSensitivity>=0&&t.elevationSensitivity<=1
    &&typeof t.mix==='number'&&Number.isFinite(t.mix)&&t.mix>=0&&t.mix<=1

}

/** Closed new native Wash. Existing56 directOver is never reinterpreted. */
export function hasTangentNormalWash136Scope(value:unknown,policy?:BrushStructurePolicy):boolean {
 const stationary=isStationary195Structure(value,policy)
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v),n=(v:unknown,a:number,b:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b
 if(obj(value)&&obj(value.tangentNormal)&&(value.version===273||value.tangentNormal.version===274)){
   const options={...value.tangentNormal},tip=value.tip,behavior=value.behavior
   const timed=stationary&&options.version===274
   if(!(timed||value.version===273&&options.version===1)||!obj(tip)||!obj(behavior)
     ||!['creamy','hard'].includes(String(options.alphaDarken))||typeof options.alphaDarken!=='string'
     ||!n(value.flow,0,1)||!isBrushCurve(value.flowByPressure,1,256,true))return false
   const textured=value.texture!==undefined
   if(textured&&!isTangentScalarTexture(value.texture))return false
   const {material, color, animation}=tip
   const colored=material!==undefined||color!==undefined
   if(colored&&(timed||textured||tip.alphaThreshold!==undefined||tip.imageSampling!==undefined
     ||(color===undefined
       ? !obj(material)||material.kind!=='lightness'||material.strength!==1
       : material!==undefined||!obj(color)||(!Array.isArray(color.planes)&&(!obj(color.gradient)||color.gradient.sampling!=='filteredGray-v1'))||color.adjustmentPolicy!==undefined)
     ||animation!==undefined&&(!obj(animation)
       ||!['incremental','random','pressure','velocity','angular','xtilt','ytilt','dimensions'].includes(String(animation.mode)))))return false
   const projected={...behavior}
   if(projected.erase!==undefined&&projected.erase!==true)return false
   delete projected.erase
   for(const key of ['modulations','dynamics']){
     const controls=behavior[key]
     if(controls!==undefined){
       if(!obj(controls))return false
       const copy={...controls};delete copy.flow;delete copy.sharpness;if(textured)delete copy.grainDepth;projected[key]=copy
     }
   }
   if((timed||options.sharpnessChecked!==undefined)&&typeof options.sharpnessChecked!=='boolean')return false
   if(timed)delete projected.timing
   const threshold=tip.alphaThreshold
   if(threshold!==undefined&&(options.sharpnessChecked!==true||!obj(threshold)
     ||Object.keys(threshold).some(k=>!['value','softness'].includes(k))
     ||!n(threshold.value,0,1)||!n(threshold.softness,0,1)))return false
   delete options.sharpnessChecked
   const geometry=tip.kind==='bitmap'?207:tip.aspect!==1?206:136
   delete options.alphaDarken
   options.version=1
   if(options.direction==='rotation')options.direction='tilt'
   const projectedTip={...tip}
   delete projectedTip.alphaThreshold
   if(colored){
     delete projectedTip.color
     delete projectedTip.material
     delete projectedTip.animation
     // Validate the same bitmap fields using the ordinary alpha mask contract.
     projectedTip.imageSampling={kind:'integer-pyramid',signal:'inverse-gray'}
   }
   return hasTangentNormalWash136Scope({...value,tip:projectedTip,texture:undefined,version:geometry,behavior:projected,tangentNormal:options,flow:1,flowByPressure:[[0,1],[1,1]]})
 }
 if(!obj(value)||!obj(value.tip)||!obj(value.behavior)||!obj(value.tangentNormal)||typeof value.tangentNormal.direction!=='string'||!isTangentNormalOptions(value.tangentNormal,stationary||value.version===209,value.version===217))return false
 const t=value.tip,b=value.behavior,g=t.profile,r=b.rendering
 const bitmap=value.version===207,point=value.version===209
 const maskOk=bitmap?t.kind==='bitmap'&&typeof t.mask==='string'&&obj(t.maskBounds)&&obj(t.imageSampling)&&t.imageSampling.kind==='integer-pyramid'&&(t.imageSampling.signal==='inverse-gray'||t.imageSampling.signal==='inverse-gray-qt')&&Object.keys(t).every(k=>['kind','aspect','hardness','rotation','angle','mask','maskBounds','imageSampling'].includes(k)):t.kind==='procedural'&&obj(g)&&Object.keys(g).every(k=>['kind','shape','horizontalFade','verticalFade','antialias'].includes(k))&&g.kind==='standard'&&g.shape==='ellipse'&&n(g.horizontalFade,0,1)&&n(g.verticalFade,0,1)&&typeof g.antialias==='boolean'&&Object.keys(t).every(k=>['kind','aspect','hardness','rotation','angle','profile',...(point?['alphaThreshold']:[])].includes(k))&&(!point||obj(t.alphaThreshold)&&t.alphaThreshold.value===1&&t.alphaThreshold.softness===0&&value.tangentNormal.sharpnessChecked===true)
 const one=(v:unknown)=>Array.isArray(v)&&v.length>=2&&v.every(p=>Array.isArray(p)&&p.length===2&&n(p[0],0,1)&&p[1]===1)
 return Number.isInteger(value.version)&&Number(value.version)>=136&&value.model==='stamp'&&value.paperInteraction===0&&value.flow===1&&one(value.flowByPressure)
 &&['mypaint','clone','filter','deform','experiment','particle','grid','hatching','sketch','spray','bristle','curveTrace','mixer','wet','texture','scatter'].every(k=>value[k]===undefined)
 &&(!point||one(value.sizeByPressure))&&maskOk&&([206,207].includes(Number(value.version))?n(t.aspect,1,value.version===206?100:16):t.aspect===1)&&n(t.hardness,0,1)&&t.rotation==='fixed'&&typeof t.angle==='number'&&Number.isFinite(t.angle)
 &&b.version===2&&Object.keys(b).every(k=>['version',...(stationary?['timing']:[]),'speedInput','rendering','spacing','rotation','modulations','dynamics','strokeInput','precision'].includes(k))
 &&(b.modulations===undefined||obj(b.modulations)&&Object.keys(b.modulations).every(k=>['size','opacity','angle'].includes(k)))
 &&(b.dynamics===undefined||obj(b.dynamics)&&Object.keys(b.dynamics).every(k=>['size','opacity','angle'].includes(k)))
 &&(b.strokeInput===undefined||obj(b.strokeInput)&&b.strokeInput.fanCorners===undefined)
 &&obj(r)&&r.mode==='buildUp'&&r.blendMode==='normal'&&r.accumulation==='alphaDarken'&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0&&!r.gammaCorrect&&!r.luminance
}
