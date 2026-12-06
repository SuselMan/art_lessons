import type{BrushHatching}from'@grafetto/shared'
export interface HatchingPlacement{angles:number[];separation:number;thickness:number}
function spinHatchingAngle(angle: number, offset: number): number {
 const wrapped = (angle + offset) % 180
 if (wrapped > 90) return wrapped - 180
 if (wrapped < -90) return wrapped + 180
 return wrapped || 0
}

function hatchingSeparation(h: BrushHatching, control: number): number {
 if (!h.dynamics?.separation || h.intervals < 2 || h.intervals > 7) return h.separation
 const middle = Math.floor((h.intervals - 1) / 2)
 const interval = 1 / h.intervals
 let upper = 0
 for (let bin = 0; bin < h.intervals; bin++) {
  const lower = upper
  upper = bin === h.intervals - 1 ? 1 : upper + interval
  if (control >= lower && control <= upper) return h.separation * 2 ** (middle - bin)
 }
 return h.separation
}

/** Native cross passes and spacing in document pixels (Krita paint LOD 0). */
export function hatchingPlacement(h:BrushHatching,controls:{angle:number;cross:number;separation:number;thickness:number}):HatchingPlacement{
 const angles:number[]=[],spin=(degrees:number)=>spinHatchingAngle(h.angle,degrees),checked=h.dynamics?.cross!==undefined,value=controls.cross
 if(h.style==='perpendicular'&&(!checked||value>.5))angles.push(spin(90))
 if(h.style==='minusPlus'||h.style==='plusMinus'){const sign=h.style==='minusPlus'?-1:1;if(!checked||value>.33)angles.push(spin(45*sign));if(!checked||value>.67)angles.push(spin(-45*sign))}
 if(h.style==='moire')angles.push(spin(checked?value*360:-10))
 if(h.dynamics?.angle)angles.push(spin(controls.angle*360+h.angle));else if(h.style!=='moire')angles.push(h.angle)
 return{angles:angles.map(a=>a*Math.PI/180),separation:hatchingSeparation(h,controls.separation),thickness:Math.max(1,Math.floor(h.thickness*controls.thickness+.5))}
}
/** Reduce world phase on CPU, preserving tile seams even far from origin. */
export function hatchingPlane(angle:number,separation:number,origin:readonly[number,number],tileX:number,tileY:number,subpixel:boolean):[number,number,number,number]{
 // Native fmod(offset, 0) yields no intersections in either line iterator.
 // A disabled plane keeps the background pass and avoids a NaN on the GPU.
 if(separation===0)return[0,0,0,0]
 const nx=-Math.sin(angle),ny=Math.cos(angle)
 const period=subpixel||Math.abs(ny)<1e-8?separation:Math.floor(separation/Math.abs(ny))*Math.abs(ny)
 if(period===0)return[0,0,0,0]
 const phase=nx*(tileX-origin[0])+ny*(tileY-origin[1])
 return[nx,ny,((phase%period)+period)%period,period]
}
