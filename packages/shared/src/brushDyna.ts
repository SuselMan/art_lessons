import { BRUSH_BLEND_MODES, type BrushBlendMode } from './brushBehavior.js'
import type { BrushDescriptor } from './brushes.js'

/** Interval of the historical freehand QTimer. Source dabs record its callbacks. */
export function dynaHostInterval(brush: BrushDescriptor | null | undefined): number | undefined {
 const timing=brush?.behavior?.timing
 if(brush?.version!==278||!brush.dyna||!timing||timing.rate<1000/2147483647||timing.rate>1000)return undefined
 return Math.max(1,Math.round(1000/timing.rate))
}

/** Portable legacy DynaDraw geometry; historical circle records retain their sampling. */
export interface BrushDynaSingle{version:1;mass:number;drag:number;diameter:number}
export interface BrushDynaPair{version:2;mass:number;drag:number;diameter:number;twoCircles:boolean}
export interface BrushDynaActions {
 version:3;mass:number;drag:number;diameter:number;action:0|1|2|3;enableLine:boolean;twoCircles:boolean
 width:number;widthRange:number;fixedAngle:boolean;angle:number;lineCount:number;lineSpacing:number
}
export type BrushDyna=BrushDynaSingle|BrushDynaPair|BrushDynaActions
export function hasDyna210Scope(value:unknown):boolean{
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v),n=(v:unknown,a:number,b:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b,one=(v:unknown)=>Array.isArray(v)&&v.length>=2&&v.every(p=>Array.isArray(p)&&p.length===2&&n(p[0],0,1)&&p[1]===1)
 if(!obj(value)||(value.version!==210&&value.version!==278)||!obj(value.dyna)||!obj(value.tip)||!obj(value.behavior))return false
 const d=value.dyna,t=value.tip,b=value.behavior,r=b.rendering
 const base=['version','mass','drag','diameter']
 // version 1 admits exactly one circle; version 2 carries the native second circle flag.
 const shape=d.version===1?Object.keys(d).every(k=>base.includes(k)):d.version===2?Object.keys(d).every(k=>[...base,'twoCircles'].includes(k))&&typeof d.twoCircles==='boolean':
 d.version===3&&Object.keys(d).every(k=>[...base,'action','enableLine','twoCircles','width','widthRange','fixedAngle','angle','lineCount','lineSpacing'].includes(k))
 &&Number.isInteger(d.action)&&n(d.action,0,3)&&typeof d.enableLine==='boolean'&&typeof d.twoCircles==='boolean'&&typeof d.fixedAngle==='boolean'
 &&n(d.width,0,15)&&n(d.widthRange,-99,99.99)&&n(d.angle,0,360)&&Number.isInteger(d.lineCount)&&n(d.lineCount,0,99)&&n(d.lineSpacing,0,99.99)
 const timing=b.timing
 const validTiming=value.version===278&&obj(timing)&&Object.keys(timing).every(k=>['version','rate','ignoreDistanceSpacing'].includes(k))
  &&timing.version===1&&n(timing.rate,1000/2147483647,1000)&&timing.ignoreDistanceSpacing===true
 return (d.version===3)===(value.version===278)&&shape&&n(d.mass,0,1)&&n(d.drag,0,1)&&Number.isInteger(d.diameter)&&n(d.diameter,0,d.version===3?1000:32)
 &&value.model==='stamp'&&value.paperInteraction===0&&value.flow===1&&value.opacity===1&&one(value.sizeByPressure)&&one(value.flowByPressure)&&one(value.opacityByPressure)
 &&['mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].every(k=>value[k]===undefined)
 &&Object.keys(t).every(k=>['kind','hardness','aspect','rotation','angle'].includes(k))&&t.kind==='round'&&t.hardness===1&&t.aspect===1&&t.rotation==='fixed'&&t.angle===0
 &&b.version===2&&Object.keys(b).every(k=>['version','rendering'].includes(k)||k==='erase'&&value.version===278&&b.erase===true||k==='timing'&&validTiming)&&obj(r)&&Object.keys(r).every(k=>['mode','blendMode','accumulation','wetEdges','burntEdges','burntEdgesMode'].includes(k))&&r.mode==='buildUp'&&(r.blendMode==='normal'||(value.version===278&&!b.erase&&r.blendMode!=='hardMix'
  &&(BRUSH_BLEND_MODES.includes(r.blendMode as BrushBlendMode)||['softLightPhotoshop','pixelBehind','parallel','grainMerge','grainExtract'].includes(String(r.blendMode)))))&&(r.accumulation==='directOver'||value.version===278&&r.accumulation==='alphaDarken')&&r.wetEdges===0&&r.burntEdges===0&&r.burntEdgesMode==='multiply'
}
