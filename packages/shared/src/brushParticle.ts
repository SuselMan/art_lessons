import {isMarkerComposite,type MarkerComposite} from './brushRgbComposite.js'
import {isStationary195Structure,type BrushStructurePolicy} from './brushStructurePolicy.js'
import{BRUSH_BLEND_MODES,isBrushBehavior,isNativePressureRateTiming}from'./brushBehavior.js'
export const particleBlendModes: ReadonlySet<unknown> = new Set(
  BRUSH_BLEND_MODES.filter(mode => mode !== 'hardMix' && mode !== 'hardMixPhotoshop' && mode !== 'kritaHardMix'),
)
const particleRequestOperators = [
 'hardMixPhotoshop', 'kritaHardMix', 'pixelBehind', 'pixelGreater', 'pixelAlphaDarken', 'pixelMarker',
 'pixelCopy', 'pixelDestinationIn', 'pixelDestinationAtop',
 'pixelCopyRed', 'pixelCopyGreen', 'pixelCopyBlue', 'pixelCombineNormal', 'pixelTangentNormalMap',
] as const
export type ParticleComposite = Exclude<MarkerComposite,'copy'|'behind'|'greater'> | typeof particleRequestOperators[number]
export function isParticleComposite(value:unknown):value is ParticleComposite {
 return particleRequestOperators.some(mode=>mode===value)||
   isMarkerComposite(value)&&value!=='copy'&&value!=='behind'&&value!=='greater'
}
function validParticleBlend(particle:BrushParticle,behavior:Record<string,unknown>,render:Record<string,unknown>):boolean{
 return particleBlendModes.has(render.blendMode)&&(particle.composite===undefined||render.blendMode==='normal'&&behavior.erase===undefined)
}
export interface BrushParticle{version:1;count:number;iterations:number;gravity:number;weight:number;scaleX:number;scaleY:number;composite?:ParticleComposite}
export function isBrushParticle(v:unknown,maximum=16384,signed=false):v is BrushParticle{
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 const p=v as Record<string,unknown>,n=(x:unknown,a:number,b:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b
 return Object.keys(p).every(k=>['version','count','iterations','gravity','weight','scaleX','scaleY','composite'].includes(k))&&(p.composite===undefined||isParticleComposite(p.composite))&&p.version===1&&Number.isInteger(p.count)&&n(p.count,1,500)&&Number.isInteger(p.iterations)&&n(p.iterations,1,300)&&(p.count as number)*(p.iterations as number)<=maximum&&n(p.gravity,signed?-1:0,1)&&n(p.weight,0,1)&&n(p.scaleX,signed?-10:0,10)&&n(p.scaleY,signed?-10:0,10)
}
/** Root wide populations use a separately versioned ordered request renderer. */
export function hasParticleWideScope(value:unknown):boolean {
 if(!value||typeof value!=='object')return false
 const d=value as Record<string,unknown>
 const b=d.behavior,r=b&&typeof b==='object'?Reflect.get(b,'rendering'):undefined
 const native=d.version===195
 if(native?(!isBrushBehavior(b)||b.timing?.version!==2):d.version!==271&&d.version!==272)return false
 if(!b||typeof b!=='object'||!r||!['directOver','alphaDarken'].includes(r.accumulation))return false
 if(!isBrushParticle(d.particle,150000,native||d.version===272))return false
 const p=d.particle,signed=Math.min(p.gravity,p.scaleX,p.scaleY)<0
 if(native ? !signed&&p.count*p.iterations<=16384 : d.version===272 ? !signed : p.count*p.iterations<=16384)return false
 const {erase,timing,...behavior}=b as Record<string,unknown>
 if(!native&&timing!==undefined||erase!==undefined&&(erase!==true||p.composite!==undefined))return false
 return hasParticleWash134Scope({...d,version:134,behavior:{...behavior,rendering:{...r,accumulation:'alphaDarken'}}},undefined,150000,signed)
}
export function isParticleDescriptor(d:Record<string,unknown>,policy?:BrushStructurePolicy):boolean{
 const stationary=isStationary195Structure(d,policy)
 if(d.version===271||d.version===272)return hasParticleWideScope(d)
 if(stationary&&hasParticleWideScope(d))return true
 if(d.particle===undefined)return true
 const b=d.behavior,t=d.tip,record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(record(b)&&record(b.rendering)&&b.rendering.accumulation==='alphaDarken')return hasParticleWash134Scope(d,policy)
 return isBrushParticle(d.particle)&&d.model==='stamp'&&['mixer','grid','hatching','sketch','spray','bristle','curveTrace','scatter','texture','wet'].every(k=>d[k]===undefined)&&d.paperInteraction===0&&record(t)&&t.kind==='round'&&t.aspect===1&&t.profile===undefined&&record(b)&&b.version===2&&b.dual===undefined&&((stationary||b.timing===undefined)||hasParticleTimer157Scope(d,policy))&&b.wetMix===undefined&&record(b.rendering)&&b.rendering.accumulation==='directOver'&&validParticleBlend(d.particle,b,b.rendering)
}

export function hasParticleErase232Scope(value:unknown):boolean{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const d=value as Record<string,unknown>,b=d.behavior
 if(d.version!==232||!b||typeof b!=='object'||Array.isArray(b))return false
 const behavior=b as Record<string,unknown>,r=behavior.rendering
 if(behavior.erase!==true||!r||typeof r!=='object'||Array.isArray(r)||(r as Record<string,unknown>).accumulation!=='directOver')return false
 const {erase:_,...rest}=behavior
 return hasParticleWash134Scope({...d,version:134,behavior:{...rest,rendering:{...r as Record<string,unknown>,accumulation:'alphaDarken'}}})
}

/** New native Particle request Wash. Whole library still validates every field. */
export function hasParticleWash134Scope(value:unknown,policy?:BrushStructurePolicy,maximum=16384,signed=false):boolean{
 const stationary=isStationary195Structure(value,policy)
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!obj(value)||!obj(value.tip)||!obj(value.behavior)||!isBrushParticle(value.particle,maximum,signed))return false
 const t=value.tip,b=value.behavior,r=b.rendering
 const erase=value.version===293||stationary&&b.erase===true
 if(value.version===293&&(b.erase!==true||b.timing!==undefined))return false
 if(!stationary&&b.timing!==undefined)return Number(value.version)>=166&&r!==null&&typeof r==='object'&&Reflect.get(r,'accumulation')==='alphaDarken'&&hasParticleTimer157Scope(value,policy)
 const one=(v:unknown)=>Array.isArray(v)&&v.length>=2&&v.every(p=>Array.isArray(p)&&p.length===2&&typeof p[0]==='number'&&Number.isFinite(p[0])&&p[0]>=0&&p[0]<=1&&p[1]===1)
 return Number.isInteger(value.version)&&Number(value.version)>=134&&value.model==='stamp'&&value.paperInteraction===0&&value.flow===1&&one(value.flowByPressure)&&one(value.opacityByPressure)
 &&['mixer','spray','bristle','sketch','curveTrace','hatching','grid','experiment','deform','filter','clone','mypaint','tangentNormal','scatter','texture','wet','screentonePx'].every(k=>value[k]===undefined)
 &&t.kind==='round'&&t.aspect===1&&t.hardness===1&&t.rotation==='fixed'&&t.angle===0&&Object.keys(t).every(k=>['kind','hardness','aspect','rotation','angle'].includes(k))
 &&b.version===2&&Object.keys(b).every(k=>['version',...(stationary?['timing']:[]),'rendering',...(erase?['erase']:[])].includes(k))&&obj(r)&&r.mode==='buildUp'&&validParticleBlend(value.particle,b,r)&&r.accumulation==='alphaDarken'&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0&&!r.gammaCorrect&&!r.luminance
}

/** Closed ordinary Particle timer; whole library validates the remaining descriptor schema. */
export function hasParticleTimer157Scope(value:unknown,policy?:BrushStructurePolicy):boolean{
 const stationary=isStationary195Structure(value,policy)
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!obj(value)||!obj(value.tip)||!obj(value.behavior)||!isBrushParticle(value.particle))return false
 const t=value.tip,b=value.behavior,r=b.rendering,c=b.timing
 const one=(v:unknown)=>Array.isArray(v)&&v.length>=2&&v.every(p=>Array.isArray(p)&&p.length===2&&typeof p[0]==='number'&&Number.isFinite(p[0])&&p[0]>=0&&p[0]<=1&&p[1]===1)
 return Number.isInteger(value.version)&&Number(value.version)>=157&&value.model==='stamp'&&value.paperInteraction===0&&value.flow===1&&value.flowPer==='stamp'&&one(value.flowByPressure)&&one(value.opacityByPressure)
 &&['mixer','spray','bristle','sketch','curveTrace','hatching','grid','experiment','deform','filter','clone','mypaint','tangentNormal','scatter','texture','wet','screentonePx'].every(k=>value[k]===undefined)
 &&t.kind==='round'&&t.aspect===1&&t.hardness===1&&t.rotation==='fixed'&&t.angle===0&&Object.keys(t).every(k=>['kind','hardness','aspect','rotation','angle'].includes(k))
 &&b.version===2&&Object.keys(b).every(k=>['version',...(stationary?['timing']:[]),'rendering','timing'].includes(k))&&obj(r)&&r.mode==='buildUp'&&validParticleBlend(value.particle,b,r)&&(r.accumulation==='directOver'||Number(value.version)>=166&&r.accumulation==='alphaDarken')&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0&&!r.gammaCorrect&&!r.luminance
 &&isNativePressureRateTiming(c,Number(value.version)>=163)
}
