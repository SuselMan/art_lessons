import{expect,it}from'vitest'
import{packDabs,unpackDabs,type BrushDeform,type Dab}from'@grafetto/shared'
import{deformRequest}from'./brushDeform'
import type{BehaviorStamp}from'./brushBehavior'
const g:BrushDeform={version:1,mode:1,amount:.2,counter:false,bilinear:true,density:1,jitter:0,baseScale:1}
const dab:Dab={x:32,y:32,size:40,pressure:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0}
const stamp:BehaviorStamp={...dab,aspect:1,flowScale:1,wetGrade:0,edgeSoftness:0,bleed:0,opacityScale:1,grainDepth:1,flipX:1,flipY:1,color:[0,0,0],distance:0}
it('Move establishes its origin without painting or advancing counter',()=>{const state={counter:1};expect(deformRequest({...g,mode:5},dab,stamp,1,state,2)).toBeUndefined();expect(state.counter).toBe(1);const next={...dab,x:42};expect(deformRequest({...g,mode:5},next,{...stamp,x:42},1,state,2)).toMatchObject({deltaX:10,deltaY:0,sourceX:42});expect(state.counter).toBe(2)})
it('counter Grow and Shrink use squared count, swirl uses degrees',()=>{expect(deformRequest({...g,counter:true},dab,stamp,1,{counter:2},1)?.factor).toBe(1.04);expect(deformRequest({...g,mode:2,counter:true},dab,stamp,1,{counter:2},1)?.factor).toBe(.96);expect(deformRequest({...g,mode:3,counter:true},dab,stamp,1,{counter:2},1)?.factor).toBeCloseTo(Math.PI/90)})
it('bounds the entire source before allocating and skips singular Shrink',()=>{expect(deformRequest({...g,mode:2,amount:1},dab,stamp,1,{counter:1},1)).toBeUndefined();const r=deformRequest({...g,mode:2,amount:.9},dab,stamp,1,{counter:1},1)!;expect(r.source.minX).toBeLessThan(r.bounds.minX);expect(r.source.maxX).toBeGreaterThan(r.bounds.maxX);expect(deformRequest(g,dab,{...stamp,size:10000},1,{counter:1},1)).toBeUndefined()})
it('jitter changes the mask centre but preserves the source centre',()=>{const a=deformRequest({...g,jitter:1},dab,stamp,1,{counter:1},4)!;expect(a.sourceX).toBe(32);expect(a.sourceY).toBe(32);expect([a.x,a.y]).not.toEqual([32,32]);expect(a).toEqual(deformRequest({...g,jitter:1},dab,stamp,1,{counter:1},4))})

it('preserves native Deform width and scaled height across the Krita aspect range',()=>{
 for(const aspect of [.01,.5,1,1.5,2]){const r=deformRequest({...g,nativeAspect:aspect},dab,stamp,1,{counter:1},4)!;expect(r.radiusX).toBeCloseTo(20);expect(r.radiusY).toBeCloseTo(20*aspect)}
})

it('rotates the native ellipse bounds while keeping source radius tied to diameter',()=>{
 const r=deformRequest({...g,nativeAspect:2,baseScale:2},dab,{...stamp,angle:Math.PI/2},1,{counter:1},4)!
 expect(r.radiusX).toBeCloseTo(20);expect(r.radiusY).toBeCloseTo(40);expect(r.referenceRadius).toBeCloseTo(10)
 expect(r.bounds.maxX-r.bounds.minX).toBeGreaterThan(r.bounds.maxY-r.bounds.minY)
})
it('converts normalized native RotationOption radians as QTransform degrees',()=>{
 const base=-Math.PI/6
 for(const [dynamic,native] of [[0,0],[-Math.PI/2,Math.PI/2],[Math.PI/2,3*Math.PI/2],[-Math.PI,Math.PI]] as const){
  const r=deformRequest({...g,nativeAspect:1.5,rotationBase:base},dab,{...stamp,angle:base+dynamic},1,{counter:1},4)!
  expect(r.angle).toBeCloseTo(base-native*Math.PI/180,12)
 }
})

it('checked Rotation without curve is fixed for input and serialized replay regardless of dab angle',()=>{
 const base=-Math.PI/6, expected=base-Math.PI*Math.PI/180
 for(const inputAngle of [-2,0,1.7]){const raw={...dab,angle:inputAngle};const replay=unpackDabs(packDabs([raw]))[0];for(const point of [raw,replay]){const r=deformRequest({...g,nativeAspect:1.5,rotationBase:base,rotationConstant:true},point,{...stamp,angle:point.angle},1,{counter:1},4)!;expect(r.angle).toBeCloseTo(expected,12)}}
})

it('uses the unscaled base diameter for the lens and jitter under size pressure',()=>{
 const lens={...g,mode:7 as const,baseScale:2,jitter:.5}
 const full=deformRequest(lens,dab,stamp,1,{counter:1},4,40)!
 const reduced=deformRequest(lens,{...dab,size:10,pressure:.25},{...stamp,size:10},1,{counter:1},4,40)!
 expect(reduced).toMatchObject({referenceRadius:10,radiusX:5,radiusY:5,x:full.x,y:full.y})
})

it('does not turn a stationary fractional position into a Move displacement',()=>{
 const move={...g,mode:5 as const}
 const point={...dab,x:32.0000001,y:-32.0000001}
 const state={counter:1}
 expect(deformRequest(move,point,stamp,1,state,4)).toBeUndefined()
 expect(deformRequest(move,point,stamp,1,state,4)).toMatchObject({deltaX:0,deltaY:0})
})
