import {brushAssetIds,hasHatchingMaskWash265Candidate,validateHatchingMask265Child,type BrushDescriptor} from '@grafetto/shared'
import {importedAssetPixels} from './importedBrushes'

/** Validated root and child capability for Hatching's independent mask. */
export interface HatchingMask265Capability { readonly root:BrushDescriptor; readonly signature:string }
export function prepareHatchingMask265Capability(root:BrushDescriptor,assets:unknown,erase:boolean):HatchingMask265Capability {
 const signature=hatchingMask265Binding(root,erase)
 if(!validateHatchingMask265Child(root,assets))throw Error('Invalid Hatching mask265 child or resources')
 if(root.texture){
  if(!Array.isArray(assets))throw Error('Missing Hatching mask265 texture resources')
  const texture=root.texture,main=assets.find(a=>a?.id===texture.id),other=texture.eraseId?assets.find(a=>a?.id===texture.eraseId):undefined
  if(!main||!Number.isInteger(main.size)||texture.patternSize&&(texture.patternSize.width>main.size||texture.patternSize.height>main.size)||texture.eraseId&&(!other||other.size!==main.size))throw Error('Invalid Hatching mask265 texture resources')
 }
 return Object.freeze({root,signature})
}
export function requireHatchingMask265Child(capability:HatchingMask265Capability,child:BrushDescriptor):void {
 assertHatchingMask265Child(capability.root,child,capability.signature)
}
/** Build the same asset metadata proof from the immutable local pixel registry.
 * This is still private preflight; callers must not treat it as paint admission. */
export function prepareLoadedHatchingMask265(root:BrushDescriptor,erase:boolean):HatchingMask265Capability {
 const assets=brushAssetIds(root).filter(id=>id.startsWith('asset:')).map(id=>({id,size:Math.sqrt(importedAssetPixels(id).length),file:id.slice(6)+'.bin'}))
 const texture=root.texture
 if(texture){
  const side=Math.sqrt(importedAssetPixels(texture.id).length),size=texture.patternSize
  if(!Number.isInteger(side)||size&&(size.width>side||size.height>side))throw Error('Invalid Hatching mask265 texture dimensions')
  if(texture.eraseId&&importedAssetPixels(texture.eraseId).length!==side*side)throw Error('Invalid Hatching mask265 erase texture dimensions')
 }
 return prepareHatchingMask265Capability(root,assets,erase)
}

/** Private WIP preflight. This does not authorize rendering or library admission. */
export function hatchingMask265Binding(root:BrushDescriptor,erase:boolean,previous?:string):string {
 if(erase!==!!root.behavior?.erase||!hasHatchingMaskWash265Candidate(root))throw Error('Invalid Hatching mask265 candidate')
 const signature=JSON.stringify(root,(_key,value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value)
 if(previous!==undefined&&previous!==signature)throw Error('Hatching mask265 descriptor changed during gesture')
 return signature
}

/** The execution owner must still contain the very child being painted. */
export function assertHatchingMask265Child(root:BrushDescriptor,child:BrushDescriptor,signature:string):void {
 if(root.behavior?.dual?.brush!==child||hatchingMask265Binding(root,!!root.behavior?.erase,signature)!==signature)throw Error('Invalid Hatching mask265 child')
}
