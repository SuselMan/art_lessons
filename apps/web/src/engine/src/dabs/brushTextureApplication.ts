import {textureAlphaApplicationCode} from '../raster/textureAlphaModes'
import type { BrushDescriptor } from '@grafetto/shared'
import { importedAssetPixels, isBrushAssetReady } from '../presets/importedBrushes'
import { TIP_MASK_SIZE } from '../presets/tipMasks'
import { brushDabRandom } from '../presets/digitalBrushPresets'

/** The scalar grid shader already wraps within its declared dimensions. A
 * nearest-sampled upload can omit unused CAS padding without changing texels. */
export function compactStampPatternSide(texture: BrushDescriptor['texture'], id: string | undefined): number | undefined {
  const grid = texture?.patternSize
  if (!texture?.application || texture.material || !grid || !id?.startsWith('asset:') || !isBrushAssetReady(id)) return
  const side = Math.sqrt(importedAssetPixels(id).length)
  const extent = Math.max(grid.width, grid.height)
  // The original padded texture by itself would fill the preparation budget.
  if (side === 2048 && extent < side && grid.width > 0 && grid.height > 0 && Number.isInteger(grid.width) && Number.isInteger(grid.height)) return extent
}

/** Per-gesture phase, reduced in world space before float uniforms cross GL. */
export function brushTextureApplication(texture: BrushDescriptor['texture'], seed: number, originX: number, originY: number, stream = 0, compactSide?: number): { application: [number,number,number,number]; mapping: [number,number,number,number] } {
  if (!texture?.application&&!texture?.material) return {application:[0,0,1,1],mapping:[1,1,0,0]}
  const size=texture.id.startsWith('asset:') ? Math.sqrt(importedAssetPixels(texture.id).length) : TIP_MASK_SIZE
  const width=texture.patternSize?.width ?? size, height=texture.patternSize?.height ?? size
  const periodX=texture.periodPx, periodY=periodX*height/width
  const offset=texture.offset
  const x=offset?.randomX ? Math.floor(brushDabRandom(seed,0x70000+stream*16)*periodX) : offset?.x ?? 0
  const y=offset?.randomY ? Math.floor(brushDabRandom(seed,0x70001+stream*16)*periodY) : offset?.y ?? 0
  const wrap=(value:number,period:number)=>((value%period)+period)%period
  return {application:[texture.material?108:texture.application?textureAlphaApplicationCode(texture.application.mode):0,texture.application?.soft?1:0,width,height],mapping:[periodX,compactSide ?? size,wrap(originX-x,periodX),wrap(originY-y,periodY)]}
}
