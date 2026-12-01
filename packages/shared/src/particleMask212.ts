import { INDEPENDENT_MASK190_MODES, nativeMaskComponentStructure } from './independentMask190.js'
import { hasParticleWash134Scope } from './brushParticle.js'
import { isBrushBehavior } from './brushBehavior.js'

const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
/** Candidate only: not yet an admission to the library or renderer. */
export function hasParticleMask212Candidate(value:unknown):boolean {
 if(!record(value)||value.version!==212||!record(value.behavior)||!record(value.behavior.dual))return false
 const b=value.behavior,dual=b.dual
 if(!record(dual))return false
 if(Object.keys(dual).some(k=>!['brush','blendMode','sampling','sizePolicy'].includes(k))||Object.keys(dual).length!==4||dual.sampling!=='independent'||typeof dual.blendMode!=='string'||!(INDEPENDENT_MASK190_MODES as readonly string[]).includes(dual.blendMode)||!record(dual.brush)||!record(dual.brush.behavior)||!isBrushBehavior(dual.brush.behavior)||!record(dual.sizePolicy))return false
 const {taper:_taper,...childBehavior}=dual.brush.behavior
 if(!nativeMaskComponentStructure({...dual.brush,behavior:childBehavior},false))return false
 // WIP cannot capture the child's gradient source yet.
 const child=dual.brush as Record<string,unknown>,tip=child.tip as Record<string,unknown>
 if(record(tip.color)&&'gradient' in tip.color)return false
 const size=dual.sizePolicy
 if(Object.keys(size).length!==2||size.kind!=='resource'||typeof size.diameter!=='number'||!Number.isFinite(size.diameter)||size.diameter<.01||size.diameter>10000)return false
 const {dual:_dual,...rootBehavior}=b
 return hasParticleWash134Scope({...value,version:rootBehavior.erase===true?293:134,behavior:rootBehavior})
}
