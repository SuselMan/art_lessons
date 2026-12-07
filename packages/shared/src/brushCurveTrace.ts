import {isExperimentComposite,type ExperimentComposite} from './brushExperiment.js'
import {isStationary195Structure,type BrushStructurePolicy} from './brushStructurePolicy.js'
import {BRUSH_BLEND_MODES,isBrushBehavior,type BrushBlendMode,type BrushDynamic}from'./brushBehavior.js'
/** History-derived quadratic/cubic paths, distinct from scalar sensor curves. */
export interface BrushCurveTrace {
 version:1|2|3
 history:number
 smoothing:boolean
 connect:boolean
 opacity:number
 cap?:'square'
 composite?:ExperimentComposite
 dynamics?:{width?:BrushDynamic[];opacity?:BrushDynamic[]}
}
export function isBrushCurveTrace(value:unknown):value is BrushCurveTrace{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const v=value as Record<string,unknown>
 if(Object.keys(v).some(k=>!['version','history','smoothing','connect','opacity','dynamics','composite','cap'].includes(k))||(v.cap!==undefined&&(v.version===1||v.cap!=='square'))||(v.composite!==undefined&&(v.version===1||!isExperimentComposite(v.composite)))||(v.version!==1&&v.version!==2&&v.version!==3)||!Number.isInteger(v.history)||(v.history as number)<(v.version===3?1:2)||(v.history as number)>300||typeof v.smoothing!=='boolean'||typeof v.connect!=='boolean'||typeof v.opacity!=='number'||!Number.isFinite(v.opacity)||v.opacity<0||v.opacity>1)return false
 if(v.dynamics!==undefined){
  if(!v.dynamics||typeof v.dynamics!=='object'||Array.isArray(v.dynamics))return false
  for(const [key,controls]of Object.entries(v.dynamics))if(!['width','opacity'].includes(key)||!isBrushBehavior({version:2,modulations:{size:controls}}))return false
 }
 return true
}

/** Native Curve consumes host callbacks, not effectiveTiming/checked Rate. */
export function hasCurveHostTimer167Scope(v:unknown,policy?:BrushStructurePolicy):boolean{
 void policy
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(v)||!Number.isInteger(v.version)||Number(v.version)<167||v.model!=='stamp'||v.paperInteraction!==0||v.flow!==1||v.flowPer!=='stamp'||!obj(v.tip)||!obj(v.behavior)||!isBrushCurveTrace(v.curveTrace)||v.curveTrace.version===1||(v.curveTrace.dynamics!==undefined||v.curveTrace.composite!==undefined))return false
 const t=v.tip,b=v.behavior,c=b.timing,r=b.rendering
 const one=(x:unknown)=>Array.isArray(x)&&x.length>=2&&x.every(p=>Array.isArray(p)&&p.length===2&&typeof p[0]==='number'&&Number.isFinite(p[0])&&p[0]>=0&&p[0]<=1&&p[1]===1)
 return ['mixer','spray','bristle','sketch','particle','hatching','grid','experiment','deform','filter','clone','mypaint','tangentNormal','scatter','texture','wet'].every(k=>v[k]===undefined)&&one(v.sizeByPressure)&&one(v.flowByPressure)&&one(v.opacityByPressure)
 &&Object.keys(t).every(k=>['kind','hardness','aspect','rotation','angle'].includes(k))&&t.kind==='round'&&t.aspect===1&&t.hardness===1&&t.rotation==='fixed'&&t.angle===0
 &&b.version===2&&Object.keys(b).every(k=>['version',...(v.version===227?['erase']:[]),'rendering','timing','speedInput'].includes(k))&&(b.speedInput===undefined||obj(b.speedInput)&&Object.keys(b.speedInput).length===4&&b.speedInput.version===1&&b.speedInput.space==='view'&&b.speedInput.maximum===30&&b.speedInput.estimator==='grafettoEMA30ms')&&obj(r)&&r.mode==='buildUp'&&r.blendMode==='normal'&&r.accumulation===(v.version===227?'alphaDarken':'directOver')&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0&&!r.gammaCorrect&&!r.luminance
 &&obj(c)&&Object.keys(c).length===3&&c.version===1&&c.ignoreDistanceSpacing===true&&typeof c.rate==='number'&&Number.isFinite(c.rate)&&c.rate>0&&c.rate<=1000&&1000/c.rate<=320000000000&&Math.abs(1000/c.rate-Math.round(1000/c.rate))<1e-7
}
export function curveHostInterval167(nativeRate:number):number{if(!Number.isFinite(nativeRate)||nativeRate<=0||nativeRate>1000)throw RangeError('Curve167 native rate');const interval=Math.max(1,Math.floor(500/nativeRate));if(!Number.isSafeInteger(interval)||interval>320000000000)throw RangeError('Curve167 interval outside existing81 clock bound');return interval}

function isCurveBlend(blend: unknown, erase: unknown): boolean {
 return blend === 'normal' || erase === undefined &&
  BRUSH_BLEND_MODES.includes(blend as BrushBlendMode) &&
  !['hardMix', 'hardMixPhotoshop', 'kritaHardMix'].includes(String(blend))
}

/** Shared family structure; only explicit195 mode lifts its timing clause. */
export function isCurveTraceDescriptor(d:Record<string,unknown>,policy?:BrushStructurePolicy):boolean {
 const stationary=isStationary195Structure(d,policy)
 const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(d.curveTrace===undefined)return d.version!==259
 if(record(d.curveTrace)&&d.curveTrace.version===3&&![167,195,215,225,227,259].includes(Number(d.version)))return false
 if(d.version===259&&(!record(d.curveTrace)||d.curveTrace.version!==3))return false
 if(!record(d.tip))return false
 return !(!isBrushCurveTrace(d.curveTrace)||d.model!=='stamp'||d.spray!==undefined||d.sketch!==undefined||d.bristle!==undefined||d.scatter!==undefined||d.mixer!==undefined||!record(d.behavior)||d.behavior.version!==2||d.behavior.dual!==undefined||(!stationary&&d.behavior.timing!==undefined&&!hasCurveHostTimer167Scope(d,policy))||d.behavior.wetMix!==undefined||d.behavior.taper!==undefined||d.texture!==undefined||d.wet!==undefined||d.paperInteraction!==0||d.tip.kind!=='round'||d.tip.profile!==undefined||!record(d.behavior.rendering)||(d.curveTrace.composite!==undefined&&(d.behavior.erase!==undefined||d.behavior.rendering.blendMode!=='normal'))||d.behavior.rendering.accumulation!=='directOver'&&!hasCurveWash227Scope(d)||!isCurveBlend(d.behavior.rendering.blendMode,d.behavior.erase))
}

/** Curve source-over request coverage can be composited as an eraser. */
export function hasCurveErase225Scope(v:unknown):boolean {
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(v)||v.version!==225||!isCurveTraceDescriptor(v)||!obj(v.behavior)||!obj(v.behavior.rendering))return false
 const b=v.behavior,r=v.behavior.rendering as Record<string,unknown>
 return b.erase===true&&!['dual','timing','wetMix','taper','grain','edgeBleed','colorAdjustment','colorMix','mirror'].some(k=>b[k]!==undefined)&&r.mode==='buildUp'&&r.blendMode==='normal'&&r.accumulation==='directOver'&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0
}

/** Ordinary Curve request-level Wash. */
export function hasCurveWash227Scope(v:unknown):boolean {
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(v)||(v.version!==227&&v.version!==195)||v.model!=='stamp'||v.paperInteraction!==0||!isBrushCurveTrace(v.curveTrace)||v.curveTrace.version===1||!obj(v.tip)||v.tip.kind!=='round'||v.tip.profile!==undefined||!obj(v.behavior)||!obj(v.behavior.rendering))return false
 const b=v.behavior,r=b.rendering as Record<string,unknown>
 if(v.version===195&&(!obj(b.timing)||b.timing.version!==2))return false
 if(v.version===227&&b.timing!==undefined&&!hasCurveHostTimer167Scope(v))return false
 return !['spray','sketch','bristle','scatter','mixer','texture','wet','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>v[k]!==undefined)&&!['dual','wetMix','taper','grain','edgeBleed','colorAdjustment','colorMix','mirror'].some(k=>b[k]!==undefined)&&r.mode==='buildUp'&&isCurveBlend(r.blendMode,b.erase)&&r.accumulation==='alphaDarken'&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0
}
