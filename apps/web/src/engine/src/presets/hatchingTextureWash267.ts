import {brushAssetIds,hasHatchingTextureWash267Candidate,type BrushDescriptor} from '@grafetto/shared'
import {importedAssetPixels} from './importedBrushes'

/** Resource preflight only. It does not grant library or paint admission. */
export function prepareLoadedHatchingTextureWash267(brush:BrushDescriptor):void {
 if(!hasHatchingTextureWash267Candidate(brush)||!brush.texture)throw Error('Invalid Hatching texture Wash267 candidate')
 for(const id of brushAssetIds(brush))if(id.startsWith('asset:'))importedAssetPixels(id)
 const side=Math.sqrt(importedAssetPixels(brush.texture.id).length),size=brush.texture.patternSize
 if(!Number.isInteger(side)||size&&(size.width>side||size.height>side))throw Error('Invalid Hatching texture Wash267 pattern dimensions')
 if(brush.texture.eraseId&&importedAssetPixels(brush.texture.eraseId).length!==side*side)throw Error('Invalid Hatching texture Wash267 erase dimensions')
}
