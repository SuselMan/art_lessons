import type {BrushDescriptor,BrushPattern} from '@grafetto/shared'
import {brushDabRandom,brushDabSeed} from './digitalBrushPresets'

export type PixelColorSource='pattern'|'lockedPattern'|'totalRandom'
export const COLOR_SOURCE_NOISE_SIDE=256

/** Pattern kinds read the canvas pattern captured with the gesture. */
export function brushCapturesColorSourcePattern(brush:BrushDescriptor):boolean {
  const kind=brush.behavior?.colorSource?.kind
  return kind==='pattern'||kind==='lockedPattern'
}
/** Krita falls back to the plain colour when no canvas pattern is set. */
export function brushPixelColorSource(brush:BrushDescriptor,pattern:BrushPattern|undefined):PixelColorSource|undefined {
  const kind=brush.behavior?.colorSource?.kind
  if(kind==='totalRandom')return kind
  return (kind==='pattern'||kind==='lockedPattern')&&pattern?.kind==='rgba'?kind:undefined
}

let noise:Uint8Array|undefined
/** Krita total_random draws each pixel from std::random_device; replay needs a fixed tile instead. */
export function colorSourceNoisePixels():Uint8Array {
  if(noise)return noise
  const side=COLOR_SOURCE_NOISE_SIDE,pixels=new Uint8Array(side*side*4)
  for(let i=0;i<side*side;i++){
    for(let c=0;c<3;c++)pixels[i*4+c]=Math.floor(brushDabRandom(0x7c5e0,i*3+c)*256)
    pixels[i*4+3]=255
  }
  return noise=pixels
}

/** Offset added to tile-local pixel indices before wrapping into the source rect. */
export function colorSourceOrigin(kind:PixelColorSource,stamp:{x:number;y:number;radius:number;aspect:number;angle:number},originX:number,originY:number):[number,number] {
  if(kind==='totalRandom'){
    const seed=brushDabSeed(stamp.x,stamp.y,0)
    return [originX+Math.floor(brushDabRandom(seed,0xc2000)*COLOR_SOURCE_NOISE_SIDE),originY+Math.floor(brushDabRandom(seed,0xc2001)*COLOR_SOURCE_NOISE_SIDE)]
  }
  const c=Math.abs(Math.cos(stamp.angle)),s=Math.abs(Math.sin(stamp.angle)),rx=stamp.radius*stamp.aspect,ry=stamp.radius
  const left=Math.floor(stamp.x-(c*rx+s*ry)),top=Math.floor(stamp.y-(s*rx+c*ry))
  // Krita anchors a locked pattern at the dab rect; unlocked also shifts by the rounded dab position.
  return kind==='lockedPattern'?[originX-left,originY-top]:[originX-left+Math.round(stamp.x),originY-top+Math.round(stamp.y)]
}
