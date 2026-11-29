import {hatchingMask265Binding} from './hatchingMask265'
import{hasHatchingOpaqueWash263Scope,hasHatchingMaskWash265Candidate,hasHatchingNoisyWash266Candidate,hasHatchingTextureWash267Candidate,hasHatchingTimedWash195Scope,type BrushDescriptor}from'@grafetto/shared'

/** WIP guard: bind a gesture to its original opaque Wash descriptor. */
export function hatchingWash263Binding(brush:BrushDescriptor,erase:boolean,previous?:string):string{
 if(brush.version===265)return hatchingMask265Binding(brush,erase,previous)
 if(!(hasHatchingOpaqueWash263Scope(brush)||hasHatchingMaskWash265Candidate(brush)||hasHatchingNoisyWash266Candidate(brush)||hasHatchingTextureWash267Candidate(brush)||hasHatchingTimedWash195Scope(brush))||(brush.version===267||brush.version===265?erase!==!!brush.behavior?.erase:erase))throw Error('Invalid Hatching opaque Wash263 scope')
 const signature=JSON.stringify(brush.version===267||brush.version===265?{brush,erase}:brush,(_key,value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value)
 if(previous!==undefined&&previous!==signature)throw Error('Hatching opaque Wash263 descriptor changed during gesture')
 return signature
}
