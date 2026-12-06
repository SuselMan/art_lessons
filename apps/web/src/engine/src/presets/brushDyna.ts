import type{BrushDyna,Dab}from'@grafetto/shared'
import type{ExperimentStamp,PolygonPoint}from'./brushExperiment'
export interface DynaState{x:number;y:number;vx:number;vy:number;initialized:boolean;lastOffset?:PolygonPoint;lines?:PolygonPoint[]}
/** The old DynaDraw filter works on a normalized canvas. Its linear force and
 * velocity cancel that normalization when mapped back to world coordinates. */
export function dynaStamps(d:BrushDyna,input:Dab,state:DynaState,color:[number,number,number]):ExperimentStamp[]{
 if(!state.initialized){state.x=input.x;state.y=input.y;state.initialized=true;return[]}
 const dx=input.x-state.x,dy=input.y-state.y;if(Math.hypot(dx,dy)<.001)return[]
 const mass=5+155*d.mass;state.vx+=dx/mass;state.vy+=dy/mass
 if(Math.hypot(state.vx,state.vy)<.001)return[]
 const drag=1-d.drag*d.drag;state.vx*=drag;state.vy*=drag
 const x=state.x,y=state.y;state.x+=state.vx;state.y+=state.vy
 const speed=Math.min(d.diameter,Math.hypot(state.vx,state.vy)),radius=Math.trunc(d.diameter*.5+speed),sides=Math.trunc(d.diameter+speed)
 if(sides<3)return[]
 const points=Array.from({length:sides},(_,i)=>({x:x+radius*Math.cos(i*2*Math.PI/sides),y:y+radius*Math.sin(i*2*Math.PI/sides)}))
 const stamps:ExperimentStamp[]=[{x,y,size:radius*2+2,aspect:1,angle:0,flowScale:1,color:[...color],polygon:{points,winding:false,hardEdge:false}}]
 // Krita 3 (plugins/paintops/dynadraw/dyna_brush.cpp, drawSegment) always draws
 // the circle at the previous filtered position and, when the native
 // `Dyna/useTwoCirles` flag is set, a second circle of the same radius and the
 // same polygon at the current filtered position.
 if(d.version===2&&d.twoCircles){
  const nx=state.x,ny=state.y
  const next=Array.from({length:sides},(_,i)=>({x:nx+radius*Math.cos(i*2*Math.PI/sides),y:ny+radius*Math.sin(i*2*Math.PI/sides)}))
  stamps.push({x:nx,y:ny,size:radius*2+2,aspect:1,angle:0,flowScale:1,color:[...color],polygon:{points:next,winding:false,hardEdge:false}})
 }
 return stamps
}

interface DynaLine {
 x:number;y:number;size:number;aspect:number;angle:number;flowScale:number;color:[number,number,number]
 sketchLine:readonly[number,number,number,number];segmentLength:number
}

/** Legacy DynaFilter runs both thresholds and computes its pen direction in
 * normalized canvas coordinates. drawLines applies its final offsets in pixels. */
export function dynaActionStamps(d:Extract<BrushDyna,{version:3}>,input:Dab,state:DynaState,color:[number,number,number],canvas?:{width:number;height:number}):(ExperimentStamp|DynaLine)[]{
 if(!canvas||!Number.isInteger(canvas.width)||!Number.isInteger(canvas.height)||canvas.width<1||canvas.height<1)throw Error('Missing DynaDraw source canvas')
 const {width,height}=canvas
 const mx=input.x/width,my=input.y/height
 if(!state.initialized){
  state.x=mx;state.y=my;state.initialized=true
  if(d.action===3)state.lines=Array.from({length:d.lineCount},()=>({x:input.x,y:input.y}))
  return []
 }
 const dx=mx-state.x,dy=my-state.y,acceleration=Math.hypot(dx,dy)
 if(acceleration<.000001)return []
 const mass=5+155*d.mass
 state.vx+=dx/mass;state.vy+=dy/mass
 const velocity=Math.hypot(state.vx,state.vy)
 if(velocity<.000001)return []
 const angle=d.angle*Math.PI/180
 const ax=d.fixedAngle?Math.cos(angle):-state.vy/velocity,ay=d.fixedAngle?Math.sin(angle):state.vx/velocity
 const drag=1-d.drag*d.drag
 state.vx*=drag;state.vy*=drag
 const prev={x:state.x*width,y:state.y*height}
 state.x+=state.vx;state.y+=state.vy
 const now={x:state.x*width,y:state.y*height}
 const out:(ExperimentStamp|DynaLine)[]=[]
 function line(a:PolygonPoint,b:PolygonPoint){
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)
  out.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,size:1,aspect:1+length,angle:Math.atan2(dy,dx),color:[...color],flowScale:1,segmentLength:length,sketchLine:[a.x,a.y,b.x,b.y]})
 }
 function polygon(points:PolygonPoint[]){
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys)
  out.push({x:(left+right)/2,y:(top+bottom)/2,size:Math.max(right-left,bottom-top)+2,aspect:1,angle:0,color:[...color],flowScale:1,polygon:{points,winding:false,hardEdge:false}})
 }
 if(d.enableLine)line(prev,now)
 if(d.action===0){
  const speed=Math.min(d.diameter,Math.hypot(state.vx*width,state.vy*height))
  const radius=Math.trunc(d.diameter*.5+speed),sides=Math.trunc(d.diameter+speed)
  if(sides>=3){
   const step=1/sides,turn=2*Math.PI
   for(const center of d.twoCircles?[prev,now]:[prev]){
    polygon(Array.from({length:sides},(_,i)=>({x:center.x+radius*Math.cos(i*step*turn),y:center.y+radius*Math.sin(i*step*turn)})))
   }
  }
 }else if(d.action===3){
  const lines=state.lines!
  for(let i=0;i<lines.length;i++){
   const spacing=(i-Math.trunc(lines.length/2))*d.lineSpacing*acceleration
   const next={x:now.x+ax*spacing,y:now.y+ay*spacing}
   line(lines[i],next);lines[i]=next
  }
 }else{
  const w=Math.max(.00001,(d.widthRange-velocity)*d.width)
  const previous=state.lastOffset??{x:0,y:0},offset={x:ax*w*width,y:ay*w*height}
  const vertices=[{x:prev.x+previous.x,y:prev.y+previous.y},{x:prev.x-previous.x,y:prev.y-previous.y},
                  {x:now.x-offset.x,y:now.y-offset.y},{x:now.x+offset.x,y:now.y+offset.y}]
  if(d.action===1)polygon(vertices)
  else for(let i=0;i<4;i++)line(vertices[i],vertices[(i+1)%4])
  state.lastOffset=offset
 }
 return out
}
