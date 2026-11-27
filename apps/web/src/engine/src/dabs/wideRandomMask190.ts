import {hasIndependentMask190Scope,type BrushDescriptor} from '@grafetto/shared'
import {importedAssetPixels} from '../presets/importedBrushes'
import {BRUSH_PREPARATION_BYTES,brushPreparationBytes,brushPreparationResources,brushPreparationTransientBytes} from './BrushPreparation'

/** Preflight a full root/child bank before a wide Mask190 can touch GPU state. */
export function assertWideRandomMask190(root:BrushDescriptor,maximumTextureSide?:()=>number):boolean {
 const children=[root,root.behavior?.dual?.brush].filter((d):d is BrushDescriptor=>!!d)
 const wide=children.filter(d=>d.tip.animation?.mode==='random'&&(d.tip.animation.frames.length>256))
 if(!wide.length)return false
 if(!hasIndependentMask190Scope(root))throw Error('Invalid wide random Mask190 scope')
 for(const component of wide){
  const tip=component.tip,animation=tip.animation!,frames=animation.frames
  const sizes=frames.map(id=>Math.sqrt(importedAssetPixels(id).length))
  if(tip.color||tip.material||tip.imageSampling||animation.geometry||sizes.some(n=>!Number.isInteger(n)||n<2||n>2048||(n&(n-1))!==0||n!==sizes[0])||frames.length>1024||frames.length*sizes[0]**2>1024*1024)throw Error('Invalid wide random Mask190 frame bank')
 }
 const resources=brushPreparationResources(root)
 const size=(id:string)=>id.startsWith('asset:')?Math.sqrt(importedAssetPixels(id).length):256
 if(brushPreparationBytes(resources,size)+brushPreparationTransientBytes(resources)>BRUSH_PREPARATION_BYTES)throw Error('Wide random Mask190 bank exceeds texture budget')
 if(maximumTextureSide){
  const maximum=maximumTextureSide()
  if(!Number.isFinite(maximum)||maximum<1||resources.some(r=>{
   const side=r.nativeImage?Math.max(r.nativeImage.width,r.nativeImage.height):r.materialGroup?r.materialGroup.size:r.bristleSaturation?1024:r.gradientPalette?256:r.lookup32?size(r.id)/2:size(r.id)
   return !Number.isFinite(side)||side>maximum
  }))throw Error('Wide random Mask190 bank exceeds GPU texture dimensions')
 }
 return true
}
