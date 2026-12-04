import{areaPathsD,FillRule,getBoundsPathsD,rectClipD,unionD,xorD}from'clipper2-ts'
import{isExperimentCellComposite,type BrushExperiment,type Dab}from'@grafetto/shared'
import type{BrushStamp}from'./digitalBrushPresets'
import{flattenTrace}from'./brushCurveTrace'
export interface PolygonPoint{x:number;y:number}
interface ExperimentPathPoint extends PolygonPoint{controls?:[PolygonPoint,PolygonPoint]}
interface Bounds{minX:number;minY:number;maxX:number;maxY:number}
export interface ExperimentState{points:ExperimentPathPoint[];previous?:PolygonPoint;firstLine:boolean;speedPoint?:PolygonPoint;speedCoeff:number;smoothPoint?:PolygonPoint;smoothDistance:number;bounds?:Bounds;updateDistance?:number;lastPaintTime?:number;pendingEdges?:[PolygonPoint,PolygonPoint][];paintedPoints?:PolygonPoint[]}
export interface PolygonGeometry{points:PolygonPoint[];winding:boolean;hardEdge:boolean;washRects?:Bounds[]}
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

function pathBounds(points:ReadonlyArray<PolygonPoint>):Bounds{
 const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity}
 for(const point of points){
  bounds.minX=Math.min(bounds.minX,point.x)
  bounds.minY=Math.min(bounds.minY,point.y)
  bounds.maxX=Math.max(bounds.maxX,point.x)
  bounds.maxY=Math.max(bounds.maxY,point.y)
 }
 return bounds
}

// Krita splits the aligned triangle bounds at the edges of its 64-pixel
// temporary-device cells. The outer patches end at the dirty bounds.
function triangleWashRects(center:PolygonPoint,edges:readonly [PolygonPoint,PolygonPoint][]):Bounds[]{
 const rects=new Map<string,Bounds>()
 const total=pathBounds([center,...edges.flat()])
 for(const [a,b] of edges){
  const triangle=[center,a,b]
  if((a.x-center.x)*(b.y-center.y)===(a.y-center.y)*(b.x-center.x))continue
  const bounds=pathBounds(triangle)
  for(let y=Math.floor(bounds.minY/64)*64;y<bounds.maxY;y+=64){
   for(let x=Math.floor(bounds.minX/64)*64;x<bounds.maxX;x+=64){
    const key=x+','+y
    if(rects.has(key))continue
    const rect={minX:Math.max(x,Math.floor(total.minX)),minY:Math.max(y,Math.floor(total.minY)),
     maxX:Math.min(x+64,Math.ceil(total.maxX)),maxY:Math.min(y+64,Math.ceil(total.maxY))}
    // The X and Y separating axes are covered by the cell loops above.
    const corners=[{x:rect.minX,y:rect.minY},{x:rect.minX,y:rect.maxY},{x:rect.maxX,y:rect.minY},{x:rect.maxX,y:rect.maxY}]
    const overlaps=triangle.every((point,i)=>{
     const next=triangle[(i+1)%3],opposite=triangle[(i+2)%3]
     const side=(p:PolygonPoint)=>(next.x-point.x)*(p.y-point.y)-(next.y-point.y)*(p.x-point.x)
     return corners.some(corner=>side(corner)*side(opposite)>0)
    })
    if(overlaps)rects.set(key,rect)
   }
  }
 }
 return [...rects.values()]
}

function displacedWashRects(points:PolygonPoint[],previous:PolygonPoint[],bounds:Bounds,size:number,winding:boolean):Bounds[]{
 const precision=3
 // applyDisplace builds a new Qt path with OddEvenFill. The old path
 // already has the selected winding rule from its last paintRegion call.
 let difference:ReturnType<typeof xorD>|undefined
 if(size>=128){
  const old=previous.length===0?[]:winding?unionD([previous],FillRule.NonZero,precision):[previous]
  difference=xorD([points],old,FillRule.EvenOdd,precision)
 }
 if(difference?.length===0)return []
 const changed=difference?getBoundsPathsD(difference):undefined
 const left=(changed?Math.floor(changed.left):Math.round(bounds.minX))-1
 const top=(changed?Math.floor(changed.top):Math.round(bounds.minY))-1
 const right=(changed?Math.ceil(changed.right):Math.round(bounds.maxX))+1
 const bottom=(changed?Math.ceil(changed.bottom):Math.round(bounds.maxY))+1
 const rects:Bounds[]=[]
 for(let y=top;y<bottom;){
  const nextY=Math.min(Math.floor(y/64)*64+64,bottom)
  for(let x=left;x<right;){
   const nextX=Math.min(Math.floor(x/64)*64+64,right)
   if(!difference||areaPathsD(rectClipD({left:x,top:y,right:nextX,bottom:nextY},difference,precision))>0){
    rects.push({minX:x,minY:y,maxX:nextX,maxY:nextY})
   }
   x=nextX
  }
  y=nextY
 }
 return rects
}

function simplifyDisplacedPath(points:ExperimentPathPoint[],threshold:number):ExperimentPathPoint[]{
 const start=points[0],result=[start]
 const manhattan=(a:PolygonPoint,b:PolygonPoint)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
 let distance=0
 for(let i=1;i<points.length;i++){
  const point=points[i]
  // Krita measures the first cubic element, even though Qt stores the
  // segment endpoint in its third element.
  const current=point.controls?.[0]??point
  const previous=points[i-1].controls?.[0]??points[i-1]
  const length=manhattan(previous,current)
  const lastLine=i===points.length-1&&!point.controls
  if(lastLine&&(length<threshold||manhattan(start,current)<threshold))continue
  if(lastLine||length>threshold){
   result.push(point)
   distance=0
  }else{
   distance+=length
   if(distance>threshold){
    result.push(current)
    distance=0
   }
  }
 }
 return result
}

export function experimentStamps(e:BrushExperiment,dab:Dab,s:ExperimentState,color:[number,number,number]):ExperimentStamp[]{
 const point={x:Math.fround(dab.x),y:Math.fround(dab.y)},previous=s.previous;s.previous=point
 if(!previous){s.points=[point];s.speedPoint=point;s.smoothPoint=point;return[]}
 if(s.firstLine){s.points.push(point);s.firstLine=false;return[]}
 let next=point
 if(e.speedEnabled){const dx=point.x-previous.x,dy=point.y-previous.y,length=Math.hypot(dx,dy);if(length>=.1){s.speedCoeff=.6*s.speedCoeff+.4*(.5*length*(e.speed*.01*35));const p=s.speedPoint!;next={x:.6*p.x+.4*(previous.x+dx*s.speedCoeff/length),y:.6*p.y+.4*(previous.y+dy*s.speedCoeff/length)};s.speedPoint=next}}
 const cellComposite=isExperimentCellComposite(e.composite)
 const edges=cellComposite&&!e.displaceEnabled?(s.pendingEdges??=[]):undefined
 const length=Math.trunc(Math.abs(next.x-previous.x)+Math.abs(next.y-previous.y))
 s.updateDistance=(s.updateDistance??0)+length
 if(e.smoothingEnabled){s.smoothDistance+=length;if(s.smoothDistance>e.smoothing){const p=s.smoothPoint!,end={x:(p.x+next.x)/2,y:(p.y+next.y)/2};const start=s.points.at(-1)!;edges?.push([start,p],[p,end]);s.points.push(quadraticEndpoint(start,p,end));s.smoothPoint=next;s.smoothDistance=0}}
 else {s.points.push(next);edges?.push([previous,next])}
 if(e.displaceEnabled){
  const elementCount=s.points.reduce((count,point)=>count+(point.controls?3:1),0)
  const displaced=displacePath(s.points,Math.trunc((e.displace*.01*14+1)-length))
  if(elementCount%16===0){
   const before=pathBounds(flattenPath(s.points)),after=pathBounds(flattenPath(displaced))
   const width=Math.max(before.maxX,after.maxX)-Math.min(before.minX,after.minX)
   const height=Math.max(before.maxY,after.maxY)-Math.min(before.minY,after.minY)
   s.points=simplifyDisplacedPath(displaced,Math.max(1,.01*Math.max(width,height)))
  }else{
   s.points=displaced
  }
 }
 // Deterministic decimation bounds long gestures while keeping endpoints.
 if(s.points.length>pointLimit)s.points=s.points.flatMap((p,i)=>{
  if(i===0)return[p]
  if(i%2!==0&&i!==s.points.length-1)return[]
  return i%2===0? [{x:p.x,y:p.y}]:[p]
 })
 const points=e.smoothingEnabled?flattenPath(s.points):s.points.slice()
 const bounds=pathBounds(points)
 const time=dab.sourceTime??dab.t
 const distanceMetric=Math.max(Math.round(bounds.maxX-bounds.minX),Math.round(bounds.maxY-bounds.minY))
 const distanceRefresh=!e.displaceEnabled&&(s.updateDistance??0)>Math.floor(distanceMetric/8)
 if(time-(s.lastPaintTime??0)<=40&&!distanceRefresh)return[]
 s.lastPaintTime=time
 s.updateDistance=0
 const old=s.bounds;s.bounds=bounds
 const union=old?{minX:Math.min(old.minX,bounds.minX),minY:Math.min(old.minY,bounds.minY),maxX:Math.max(old.maxX,bounds.maxX),maxY:Math.max(old.maxY,bounds.maxY)}:bounds
 const washRects=edges?triangleWashRects(s.points[0],edges):cellComposite?displacedWashRects(points,s.paintedPoints??[],union,distanceMetric,e.winding):undefined
 if(edges)s.pendingEdges=[]
 if(cellComposite&&e.displaceEnabled)s.paintedPoints=points
 return[{x:(union.minX+union.maxX)/2,y:(union.minY+union.maxY)/2,size:Math.max(1,union.maxX-union.minX,union.maxY-union.minY)+2,aspect:1,angle:0,flowScale:1,color:[...color],polygon:{points,winding:e.winding,hardEdge:e.hardEdge,...(washRects&&{washRects})}}]
}
