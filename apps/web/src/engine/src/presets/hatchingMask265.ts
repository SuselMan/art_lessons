import {hasHatchingMaskWash265Candidate,validateHatchingMask265Child,type BrushDescriptor} from '@grafetto/shared'

/** Private capability prototype; the public paint paths still reject 265. */
export interface HatchingMask265Capability { readonly root:BrushDescriptor; readonly signature:string }
export function prepareHatchingMask265Capability(root:BrushDescriptor,assets:unknown,erase:boolean):HatchingMask265Capability {
 const signature=hatchingMask265Binding(root,erase)
 if(!validateHatchingMask265Child(root,assets))throw Error('Invalid Hatching mask265 child or resources')
 return Object.freeze({root,signature})
}
export function requireHatchingMask265Child(capability:HatchingMask265Capability,child:BrushDescriptor):void {
 assertHatchingMask265Child(capability.root,child,capability.signature)
}

/** Private WIP preflight. This does not authorize rendering or library admission. */
export function hatchingMask265Binding(root:BrushDescriptor,erase:boolean,previous?:string):string {
 if(erase||!hasHatchingMaskWash265Candidate(root))throw Error('Invalid Hatching mask265 candidate')
 const signature=JSON.stringify(root,(_key,value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value)
 if(previous!==undefined&&previous!==signature)throw Error('Hatching mask265 descriptor changed during gesture')
 return signature
}

/** The execution owner must still contain the very child being painted. */
export function assertHatchingMask265Child(root:BrushDescriptor,child:BrushDescriptor,signature:string):void {
 if(root.behavior?.dual?.brush!==child||hatchingMask265Binding(root,false,signature)!==signature)throw Error('Invalid Hatching mask265 child')
}
