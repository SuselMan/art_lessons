import type{Dab,BrushSourceContext}from'@grafetto/shared'
import type{WorldRect}from'../buffers/tileMath'
/** qt/qtbase v5.15.2 qglobal.h qRound, also existing Bristle139 baseline.
 * Negative half ties go toward +infinity; Qt6 half-away is not claimed. */
export function cloneSourceRound152(v:number):number{if(!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER-1)throw RangeError('Healing source coordinate exceeds exact integer domain');return Math.floor(v+.5)}
export function cloneSourceOffset152(rect:WorldRect,dab:Pick<Dab,'x'|'y'>,source:NonNullable<BrushSourceContext['clone']>,aligned:boolean):{x:number;y:number}{const dx=aligned?source.offsetX:source.x-dab.x,dy=aligned?source.offsetY:source.y-dab.y;return{x:cloneSourceRound152(rect.minX+dx)-rect.minX,y:cloneSourceRound152(rect.minY+dy)-rect.minY}}

// KisDabCache anchors the destination at floor(cursor - hotSpot). The native
// fixed-source branch rounds position - hotSpot independently of that anchor.
export function nativeCloneSourceOffset(footprint:WorldRect,source:NonNullable<BrushSourceContext['clone']>,aligned:boolean):{x:number;y:number}{
 const width=footprint.maxX-footprint.minX, height=footprint.maxY-footprint.minY
 const halfWidth=Math.max(1,width)/2, halfHeight=Math.max(1,height)/2
 const x=Math.floor(footprint.minX+width/2-halfWidth), y=Math.floor(footprint.minY+height/2-halfHeight)
 return preciseCloneSourceOffset({minX:x,minY:y},{x:halfWidth,y:halfHeight},source,aligned)
}

/** DuplicateOp uses the placed dab rect's origin but takes a fixed source's
 * hotspot from the current requested shape, even if its dab hits the cache. */
export function preciseCloneSourceOffset(rect:Pick<WorldRect,'minX'|'minY'>,hotspot:{x:number;y:number},source:NonNullable<BrushSourceContext['clone']>,aligned:boolean):{x:number;y:number}{
 return {
  x:cloneSourceRound152(aligned?rect.minX+source.offsetX:source.x-hotspot.x)-rect.minX,
  y:cloneSourceRound152(aligned?rect.minY+source.offsetY:source.y-hotspot.y)-rect.minY,
 }
}
