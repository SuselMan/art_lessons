// Equations adapted from KisTangentTiltOption, Wolthera van Hövell tot Westerflier (2015).
// SPDX-License-Identifier: LGPL-2.0-or-later
import type {BrushTangentNormal,Dab} from '@grafetto/shared'

/** Krita KisTangentTiltOption: angular interpolation (including its wrap seam),
 * integer elevation, six channel swizzles, RGB8 output. No foreground colour. */
export function tangentNormalColor(option:BrushTangentNormal,dab:Dab,canvasRotation:number):[number,number,number] {
  const x=Math.max(-1,Math.min(1,dab.tiltX/60)),y=Math.max(-1,Math.min(1,dab.tiltY/60))
  const divisor=Math.sqrt(1+Math.min(x*x,y*y))
  let elevation=Math.acos(Math.min(1,Math.hypot(x,y)/divisor))*180/Math.PI
  const neutral=Math.abs(dab.tiltX)<=1e-12&&Math.abs(dab.tiltY)<=1e-12
  const neutralDirection=(dab.tiltX<0)===(dab.tiltY<0)?-Math.PI/2:Math.PI/2
  const tilt=(Math.PI+(neutral?neutralDirection:Math.atan2(-dab.tiltX,dab.tiltY)))*180/Math.PI
  const path=270+(dab.sourceAngle??dab.angle)*180/Math.PI
  if(option.direction==='rotation' && (typeof dab.sourceTwist!=='number'||!Number.isFinite(dab.sourceTwist)))throw Error('Missing recorded Tangent twist')
  let direction=option.direction==='rotation'?dab.sourceTwist!:option.direction==='direction'?path:option.direction==='mix'?tilt*(1-option.mix)+path*option.mix:tilt
  if(option.direction==='direction')elevation=0
  else direction-=(dab.normalRotation??canvasRotation)*180/Math.PI
  elevation=Math.trunc(elevation*option.elevationSensitivity+90*(1-option.elevationSensitivity))*Math.PI/180
  direction*=Math.PI/180
  const mirror=dab.normalMirror??0
  const horizontal=.5+.5*Math.cos(elevation)*Math.sin(direction)
  const vertical=.5+.5*Math.cos(elevation)*Math.cos(direction)
  const values=[mirror&1?1-horizontal:horizontal,mirror&2?1-vertical:vertical,Math.sin(elevation)]
  return option.channels.map(channel=>{
    const value=values[Math.floor(channel/2)]!,swizzled=channel%2?1-value:value
    return Math.round(Math.max(0,Math.min(1,swizzled))*255)/255
  }) as [number,number,number]
}
