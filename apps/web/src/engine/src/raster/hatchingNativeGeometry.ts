/**
 * Inputs are Krita's original integer brush dimensions and normalized
 * shape scale/ratio/rotation.
 *
 * Mirrors KisQImagePyramid::baseBrushTransform/roundRect/imageSize at pinned
 * Krita bd6e8d061d2f0388c5b10278786cf0fe62e3135f.
 */
export function hatchingNativeImageSize(
  width: number, height: number, scale: number, ratio: number, angle: number,
  subpixelX: number, subpixelY: number,
): {width: number; height: number} {
  if (![width,height,scale,ratio,angle,subpixelX,subpixelY].every(Number.isFinite) ||
      !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      scale < 0 || ratio <= 0 || subpixelX < 0 || subpixelX >= 1 || subpixelY < 0 || subpixelY >= 1) {
    throw new RangeError('Invalid native Hatching geometry')
  }
  const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle))
  const x = width * scale, y = height * scale * ratio
  const w = x*c + y*s, h = x*s + y*c
  if (!(w > 0 && h > 0)) return {width:1,height:1}
  // roundRect snaps dimensions near an integer before toAlignedRect; its
  // position is also snapped to zero below 1e-6.
  const axis = (n:number, subpixel:number):number => {
    const origin = subpixel < 1e-6 ? 0 : subpixel
    // QRectF::setLeft(0) preserves the right edge.
    const adjusted = n + (origin === 0 ? subpixel : 0)
    const rounded = Math.floor(adjusted + .5)
    const length = Math.abs(adjusted-rounded) < 1e-6 ? rounded : adjusted
    return Math.max(1,Math.ceil(origin + length))
  }
  return {width:axis(w,subpixelX),height:axis(h,subpixelY)}
}

/** Native allocation and the background fill QRect(x,y,width-1,height-1).
 * Cursor and geometry are document coordinates; mirrored coordinates are not
 * handled here and must be rejected by the caller before using this helper. */
export function hatchingNativeBackgroundRect(width:number,height:number,scale:number,ratio:number,angle:number,x:number,y:number) {
  if (!Number.isFinite(x)||!Number.isFinite(y)) throw new RangeError('Invalid native Hatching cursor')
  const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle))
  const hotspotX=Math.max(1,width*scale*c+height*scale*ratio*s)/2
  const hotspotY=Math.max(1,width*scale*s+height*scale*ratio*c)/2
  const left=Math.floor(x-hotspotX),top=Math.floor(y-hotspotY)
  const size=hatchingNativeImageSize(width,height,scale,ratio,angle,x-hotspotX-left,y-hotspotY-top)
  return {x:left,y:top,width:Math.max(0,size.width-1),height:Math.max(0,size.height-1)}
}

/** KisScalingSizeBrush sets scale to userEffectiveSize / longest source side. */
export function hatchingPredefinedScale(width:number,height:number,sourceSize:number,shapeScale:number):number {
  return sourceSize / Math.max(width,height) * shapeScale
}
