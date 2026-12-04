import type{BrushParticle,Dab}from'@grafetto/shared'
import type{BrushStamp}from'./digitalBrushPresets'
export interface ParticleState{values:Float64Array;ordinal:number}
export interface ParticleStamp extends BrushStamp{group:number;color:[number,number,number]}
/** Fixed native integration step, independent of wall clock/frame/tile count.
 * The unusual absolute initial next-position is retained from native. */
export function particleStamps(p:BrushParticle,dab:Dab,state:ParticleState,color:[number,number,number]):ParticleStamp[]{
 if(Math.min(p.gravity,p.scaleX,p.scaleY)<0)throw Error('Signed Particle requires sheet bounds')
 if(p.count*p.iterations>16384)throw RangeError('Wide Particle requires the chunked painter')
 const x=Math.fround(dab.x),y=Math.fround(dab.y),group=state.ordinal++,out:ParticleStamp[]=[]
 if(!state.values.length){state.values=new Float64Array(p.count*4);for(let j=0;j<p.count;j++)state.values.set([x,y,x,y],j*4)}
 for(let i=0;i<p.iterations;i++)for(let j=0;j<p.count;j++){
  const k=j*4,v=state.values,a=(j+p.iterations)*.5
  v[k+2]=(v[k+2]+(x-v[k])*p.scaleX*a)*p.gravity;v[k+3]=(v[k+3]+(y-v[k+1])*p.scaleY*a)*p.gravity
  v[k]+=v[k+2]*.00003;v[k+1]+=v[k+3]*.00003
  if(!Number.isFinite(v[k])||!Number.isFinite(v[k+1])||Math.abs(v[k])>2147483600||Math.abs(v[k+1])>2147483600)continue
  // Bilinear texture tents peak at texel centres; native weights address
  // floor(pos) and its three neighbours, hence this half-pixel translation.
  out.push({x:v[k]+.5,y:v[k+1]+.5,size:1,aspect:1,angle:0,flowScale:p.weight,color:[...color],group})
 }
 return out
}

/** Null identifies an infinite document. */
export type ParticleSheet=Readonly<{width:number;height:number}> | null
// Qt 5 QPointF::toPoint() uses qRound, including -0.5 → 0.
const qtRound=(v:number)=>Math.floor(v+.5)
export function* particleStampChunks(p:BrushParticle,dab:Dab,state:ParticleState,color:[number,number,number],chunkLimit=2048,sheet?:ParticleSheet):Generator<ParticleStamp[],void,void>{
 if(!Number.isInteger(p.count)||p.count<1||p.count>500||!Number.isInteger(p.iterations)||p.iterations<1||p.iterations>300||!Number.isInteger(chunkLimit)||chunkLimit<1||chunkLimit>2048)throw RangeError('Invalid particle chunk bounds')
 const x=Math.fround(dab.x),y=Math.fround(dab.y)
 if(state.values.length&&state.values.length!==p.count*4)throw Error('Particle state size changed')
 const signed=Math.min(p.gravity,p.scaleX,p.scaleY)<0
 if(signed&&(sheet===undefined||sheet!==null&&(!Number.isSafeInteger(sheet.width)||!Number.isSafeInteger(sheet.height)||sheet.width<1||sheet.height<1)))throw Error('Signed Particle requires valid document bounds')
 const group=state.ordinal++
 if(!state.values.length){state.values=new Float64Array(p.count*4);for(let j=0;j<p.count;j++)state.values.set([x,y,x,y],j*4)}
 let chunk:ParticleStamp[]=[]
 for(let i=0;i<p.iterations;i++)for(let j=0;j<p.count;j++){
  const k=j*4,v=state.values,a=(j+p.iterations)*.5
  v[k+2]=(v[k+2]+(x-v[k])*p.scaleX*a)*p.gravity;v[k+3]=(v[k+3]+(y-v[k+1])*p.scaleY*a)*p.gravity
  v[k]+=v[k+2]*.00003;v[k+1]+=v[k+3]*.00003
  if(!Number.isFinite(v[k])||!Number.isFinite(v[k+1])||Math.abs(v[k])>2147483600||Math.abs(v[k+1])>2147483600){if(signed)continue;throw RangeError('Particle coordinate exceeds supported domain')}
  if(signed&&sheet&&(qtRound(v[k])<0||qtRound(v[k])>=sheet.width||qtRound(v[k+1])<0||qtRound(v[k+1])>=sheet.height))continue
  chunk.push({x:v[k]+.5,y:v[k+1]+.5,size:1,aspect:1,angle:0,flowScale:p.weight,color:[...color],group})
  if(chunk.length===chunkLimit){yield chunk;chunk=[]}
 }
 if(chunk.length)yield chunk
}

export interface ParticleChunkPlan { readonly count:number; readonly bounds:{minX:number;minY:number;maxX:number;maxY:number}|null; readonly finalState:ParticleState; chunks():Generator<ParticleStamp[],void,void> }
/** Private two-pass request planning: no shared state or target is modified.
 * A renderer must still stage its pixels and publish atomically, then commit
 * finalState; a resource failure must discard both the stage and this plan. */
export function planParticleChunks(p:BrushParticle,dab:Dab,state:ParticleState,color:[number,number,number],sheet?:ParticleSheet):ParticleChunkPlan {
 const finite=(n:number,lo:number,hi:number)=>Number.isFinite(n)&&n>=lo&&n<=hi
 if(!finite(p.gravity,sheet===undefined?0:-1,1)||!finite(p.weight,0,1)||!finite(p.scaleX,sheet===undefined?0:-10,10)||!finite(p.scaleY,sheet===undefined?0:-10,10)||!finite(dab.x,-2147483600,2147483600)||!finite(dab.y,-2147483600,2147483600)||color.length!==3||color.some(v=>!finite(v,0,1)))throw RangeError('Invalid particle plan inputs')
 const clip=sheet?{...sheet}:sheet
 const source=structuredClone(state),config={...p},request={...dab},pigment:[number,number,number]=[...color],result=structuredClone(source)
 let count=0,bounds:ParticleChunkPlan['bounds']=null
 for(const chunk of particleStampChunks(config,request,result,pigment,2048,clip))for(const point of chunk){
  count++;if(bounds){bounds.minX=Math.min(bounds.minX,point.x-1);bounds.minY=Math.min(bounds.minY,point.y-1);bounds.maxX=Math.max(bounds.maxX,point.x+1);bounds.maxY=Math.max(bounds.maxY,point.y+1)}
  else bounds={minX:point.x-1,minY:point.y-1,maxX:point.x+1,maxY:point.y+1}
 }
 return {count,bounds,get finalState(){return structuredClone(result)},chunks:()=>particleStampChunks(config,request,structuredClone(source),pigment,2048,clip)}
}
