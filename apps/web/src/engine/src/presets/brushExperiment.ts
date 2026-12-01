import type{BrushExperiment,Dab}from'@grafetto/shared'
import type{BrushStamp}from'./digitalBrushPresets'
import{flattenTrace}from'./brushCurveTrace'
export interface PolygonPoint{x:number;y:number}
interface ExperimentPathPoint extends PolygonPoint{controls?:[PolygonPoint,PolygonPoint]}
interface Bounds{minX:number;minY:number;maxX:number;maxY:number}
export interface ExperimentState{points:ExperimentPathPoint[];previous?:PolygonPoint;firstLine:boolean;speedPoint?:PolygonPoint;speedCoeff:number;smoothPoint?:PolygonPoint;smoothDistance:number;bounds?:Bounds}
export interface PolygonGeometry{points:PolygonPoint[];winding:boolean;hardEdge:boolean}
export interface ExperimentStamp extends BrushStamp{polygon:PolygonGeometry;color:[number,number,number]}
const pointLimit=8192

function quadraticEndpoint(start:PolygonPoint, control:PolygonPoint, end:PolygonPoint):ExperimentPathPoint{
 const bezierControl=(p:PolygonPoint)=>({x:p.x+(control.x-p.x)*2/3,y:p.y+(control.y-p.y)*2/3})
 return {...end,controls:[bezierControl(start),bezierControl(end)]}
}

function displacePath(points:ExperimentPathPoint[],speed:number):ExperimentPathPoint[]{
 const last=points.at(-1)!
 const move=(point:PolygonPoint):PolygonPoint=>{
  const dx=point.x-last.x,dy=point.y-last.y,distance=Math.hypot(dx,dy)
  return distance>.5?{x:point.x+dx*speed/distance,y:point.y+dy*speed/distance}:{x:point.x,y:point.y}
 }
 return points.map(point=>{
  if(!point.controls)return move(point)
  const [first,second]=point.controls
  // Krita's applyDisplace reads the first QPainterPath cubic element as
  // the new endpoint, then uses the remaining two elements as controls.
  return {...move(first),controls:[move(second),move(point)]}
 })
}

function flattenPath(points:ExperimentPathPoint[]):PolygonPoint[]{
 let path:PolygonPoint[]=[{x:points[0].x,y:points[0].y}]
 for(let i=1;i<points.length;i++){
  const point=points[i],end={x:point.x,y:point.y}
  if(point.controls)path.push(...flattenTrace([points[i-1],...point.controls,end]).slice(1))
  else path.push(end)
  if(path.length>pointLimit)path=path.filter((_,k)=>k%2===0||k===path.length-1)
 }
 return path
}

export function experimentStamps(e:BrushExperiment,dab:Dab,s:ExperimentState,color:[number,number,number]):ExperimentStamp[]{
 const point={x:Math.fround(dab.x),y:Math.fround(dab.y)},previous=s.previous;s.previous=point
 if(!previous){s.points=[point];s.speedPoint=point;s.smoothPoint=point;return[]}
 if(s.firstLine){s.points.push(point);s.firstLine=false}
 else{
  let next=point
  if(e.speedEnabled){const dx=point.x-previous.x,dy=point.y-previous.y,length=Math.hypot(dx,dy);if(length>=.1){s.speedCoeff=.6*s.speedCoeff+.4*(.5*length*(e.speed*.01*35));const p=s.speedPoint!;next={x:.6*p.x+.4*(previous.x+dx*s.speedCoeff/length),y:.6*p.y+.4*(previous.y+dy*s.speedCoeff/length)};s.speedPoint=next}}
  const length=Math.trunc(Math.abs(next.x-previous.x)+Math.abs(next.y-previous.y))
  if(e.smoothingEnabled){s.smoothDistance+=length;if(s.smoothDistance>e.smoothing){const p=s.smoothPoint!,end={x:(p.x+next.x)/2,y:(p.y+next.y)/2};s.points.push(quadraticEndpoint(s.points.at(-1)!,p,end));s.smoothPoint=next;s.smoothDistance=0}}
  else s.points.push(next)
  if(e.displaceEnabled)s.points=displacePath(s.points,Math.trunc((e.displace*.01*14+1)-length))
 }
 // Deterministic decimation bounds long gestures while keeping endpoints.
 if(s.points.length>pointLimit)s.points=s.points.flatMap((p,i)=>{
  if(i===0)return[p]
  if(i%2!==0&&i!==s.points.length-1)return[]
  return i%2===0? [{x:p.x,y:p.y}]:[p]
 })
 const points=e.smoothingEnabled?flattenPath(s.points):s.points.slice()
 const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity}
 for(const p of points){bounds.minX=Math.min(bounds.minX,p.x);bounds.minY=Math.min(bounds.minY,p.y);bounds.maxX=Math.max(bounds.maxX,p.x);bounds.maxY=Math.max(bounds.maxY,p.y)}
 const old=s.bounds;s.bounds=bounds
 const union=old?{minX:Math.min(old.minX,bounds.minX),minY:Math.min(old.minY,bounds.minY),maxX:Math.max(old.maxX,bounds.maxX),maxY:Math.max(old.maxY,bounds.maxY)}:bounds
 return[{x:(union.minX+union.maxX)/2,y:(union.minY+union.maxY)/2,size:Math.max(1,union.maxX-union.minX,union.maxY-union.minY)+2,aspect:1,angle:0,flowScale:1,color:[...color],polygon:{points,winding:e.winding,hardEdge:e.hardEdge}}]
}
