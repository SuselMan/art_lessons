import type{CurveInputState}from'./curveInput'
import type {BrushDescriptor,Dab}from'@grafetto/shared'
import type {SketchStamp}from'./brushSketch'
interface Point{x:number;y:number}
export type CurvePathBounds={minX:number;minY:number;maxX:number;maxY:number}
export interface CurveTraceState{points:Point[];previous?:Point;ordinal:number;input?:CurveInputState}
export interface CurveTraceStamp extends SketchStamp{cosmeticPen?:boolean;curveStart?:boolean;curveEnd?:boolean;requestGroup:number;pathOpacity:number;curvePathBounds?:CurvePathBounds}
const mid=(a:Point,b:Point):Point=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
/** Adaptive de Casteljau: bounded depth8/256 segments, <=.25px flatness
 * whenever that budget admits it. Control-polygon distance detects loops. */
export function flattenTrace(points:Point[],depth=0):Point[]{
 const a=points[0],b=points.at(-1)!,dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)
 const flat=points.slice(1,-1).every(p=>length?Math.abs((p.x-a.x)*dy-(p.y-a.y)*dx)/length<=.25&&((p.x-a.x)*dx+(p.y-a.y)*dy)>=0&&((p.x-b.x)*dx+(p.y-b.y)*dy)<=0:Math.hypot(p.x-a.x,p.y-a.y)<=.25)
 if(flat||depth===8)return[a,b]
 let row=points;const left=[row[0]],right=[row.at(-1)!]
 while(row.length>1){row=row.slice(1).map((p,i)=>mid(row[i],p));left.push(row[0]);right.unshift(row.at(-1)!)}
 return[...flattenTrace(left,depth+1).slice(0,-1),...flattenTrace(right,depth+1)]
}
function bezierAxisBounds(values: number[]): [number, number] {
 const start=values[0], end=values.at(-1)!
 const candidates=[start,end]
 if(values.length===2)return [Math.min(...candidates),Math.max(...candidates)]
 const [p0,p1,p2,p3]=values
 const a=values.length===4 ? -p0+3*p1-3*p2+p3 : 0
 const b=values.length===4 ? 2*(p0-2*p1+p2) : p0-2*p1+p2
 const c=p1-p0
 const discriminant=b*b-4*a*c
 const roots=a===0 ? (b===0?[]:[-c/b]) : discriminant<0 ? [] : [
  (-b-Math.sqrt(discriminant))/(2*a),(-b+Math.sqrt(discriminant))/(2*a),
 ]
 for(const t of roots){
  if(t<=0||t>=1)continue
  let row=values
  while(row.length>1)row=row.slice(1).map((value,index)=>row[index]*(1-t)+value*t)
  candidates.push(row[0])
 }
 return [Math.min(...candidates),Math.max(...candidates)]
}

function pathBounds(points: Point[]): CurvePathBounds {
 const [minX,maxX]=bezierAxisBounds(points.map(point=>point.x))
 const [minY,maxY]=bezierAxisBounds(points.map(point=>point.y))
 return {minX,minY,maxX,maxY}
}

export function curveTraceStamps(brush:BrushDescriptor,dab:Dab,state:CurveTraceState,color:[number,number,number],controls:{width:number;opacity:number}):CurveTraceStamp[]{
 const c=brush.curveTrace!,previous=state.previous,point={x:dab.x,y:dab.y};state.previous=point
 // Native paintLine appends pi2, not the initial pi1.
 if(!previous)return[]
 const ordinal=state.ordinal++;state.points.push(point);if(state.points.length>c.history)state.points.shift()
 // Curve v3 records integral authored pen widths. A half pixel in the
 // existing positive F32 size field represents the native cosmetic zero.
 const nativeWidth=(dab.size===.5?0:dab.size)*controls.width
 const width=c.version===3?(nativeWidth===0?1:nativeWidth):Math.max(.01,dab.size*controls.width)
 const out:CurveTraceStamp[]=[]
 if(c.version!==3&&width<.5)return out
 const usesAllocatedExtent=c.composite==='pixelCopy'||c.composite==='pixelDestinationIn'||c.composite==='pixelDestinationAtop'
 const segment=(a:Point,b:Point,path:number,opacity:number,curvePathBounds?:CurvePathBounds,start=false,end=false)=>{const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);out.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,size:width,...(c.version===3&&nativeWidth===0?{cosmeticPen:true}:{}),aspect:(length+width)/width,angle:Math.atan2(dy,dx),flowScale:1,color:[...color],segmentLength:length,...(c.cap==='square'&&length>0?{curveStart:start,curveEnd:end}:{}),group:ordinal*2+path,groupOpacity:1,requestGroup:ordinal,pathOpacity:opacity,...(curvePathBounds?{curvePathBounds}:{})})}
 if(c.connect)segment(previous,point,0,1,usesAllocatedExtent?pathBounds([previous,point]):undefined,true,true)
 if(c.history>1&&state.points.length===c.history&&c.opacity*controls.opacity>0){const p=state.points,n=p.length,step=Math.floor(n/3),control=c.smoothing?[p[0],p[Math.floor(n/2)],p[n-1]]:[p[0],p[step],p[step*2],p[n-1]],segments=flattenTrace(control),flat=c.cap!=='square'?segments:segments.filter((point,i,points)=>i===0||point.x!==points[i-1].x||point.y!==points[i-1].y)
  const bounds=usesAllocatedExtent?pathBounds(control):undefined
  for(let i=1;i<flat.length;i++)segment(flat[i-1],flat[i],1,c.opacity*controls.opacity,bounds,i===1,i===flat.length-1)
 }
 return out
}
