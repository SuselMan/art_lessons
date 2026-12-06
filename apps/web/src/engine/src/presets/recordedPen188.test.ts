import{expect,it}from'vitest'
import{packDabs,unpackDabs,type Dab,type BrushDynamic,hasRecordedPen188Scope}from'@grafetto/shared'
import{recordedPen188}from'../../../../../../packages/shared/src/recordedPen188.testFixture.js'
import{assertRecordedPen188Inputs,captureRecordedPen188Input,recordedPen188Carrier}from'./recordedPen188'
import{beginBrushBehavior,behaviorStampsForDab,brushRotationOffset,brushSourceSpacingAxes}from'./brushBehavior'
const dab=(twist=0,tp=.5):Dab=>({x:0,y:0,pressure:1,tiltX:0,tiltY:0,size:16,aspectRatio:1,angle:0,opacity:1,t:0,sourceTwist:twist,sourceTangentialPressure:tp})
const barrel:BrushDynamic={control:'barrelRotation',minimum:0,jitter:0,curve:[[0,0],[1,1]]}
const tangent:BrushDynamic={control:'tangentialPressure',minimum:0,jitter:0,curve:[[0,0],[1,1]]}
it('uses captured signed barrel carrier with explicit positive180 seam and no angle alias',()=>{for(const [twist,want]of [[0,.5],[90,.75],[180,1],[270,.25],[359,179/360]]){const d={...dab(twist),angle:2,sourceAngle:-1};expect(recordedPen188Carrier('barrelRotation',d)).toBeCloseTo(want,14)}expect(recordedPen188Carrier('tangentialPressure',dab(40,.25))).toBe(.25)})
it('actual existing size/opacity/rotation fields use native inputs and curve order',()=>{const b=recordedPen188();expect(hasRecordedPen188Scope(b)).toBe(true);const d=dab(0,.5),st=beginBrushBehavior(d),stamp=behaviorStampsForDab(b,d,st,[1,0,0])[0];expect(stamp.size).toBe(4);const opacity=recordedPen188();opacity.behavior!.modulations={opacity:[tangent]};expect(behaviorStampsForDab(opacity,dab(0,.25),beginBrushBehavior(d),[1,1,1])[0].opacityScale).toBe(.25);const rotation=recordedPen188();rotation.behavior!.modulations=undefined;rotation.behavior!.rotation={follow:0,random:'none',composition:{strength:1,additive:[barrel]}};const rd=dab(90);expect(brushRotationOffset(rotation.behavior!.rotation.composition,rd,beginBrushBehavior(rd))).toBeCloseTo(-Math.PI/2,14);expect(behaviorStampsForDab(rotation,rd,beginBrushBehavior(rd),[1,1,1])[0].angle).toBeCloseTo(-Math.PI/2,14)})
it('requires both canonical channels before changing spacing/paint state, permits emptyEND',()=>{const b=recordedPen188(),d=dab(),s=beginBrushBehavior(d),before=structuredClone(s);for(const bad of [{...d,sourceTwist:undefined},{...d,sourceTangentialPressure:undefined},{...d,sourceTwist:.1}]){expect(()=>behaviorStampsForDab(b,bad,s,[1,1,1])).toThrow('pen188');expect(s).toEqual(before);expect(()=>brushSourceSpacingAxes(b,bad,s,{mode:'diameter',coefficient:.5},1,0)).toThrow('pen188');expect(s).toEqual(before)}expect(()=>assertRecordedPen188Inputs(b,[])).not.toThrow();expect(()=>assertRecordedPen188Inputs(b,[],{sourceTwist:0})).toThrow('pen188');expect(()=>assertRecordedPen188Inputs({...b,version:187},[d])).toThrow('scope')})
it('author defaults are native-domain only; current legacy descriptors have no new slots',()=>{const b=recordedPen188();expect(captureRecordedPen188Input(b,{pointerType:'pen'})).toEqual({sourceTwist:0,sourceTangentialPressure:.5});expect(captureRecordedPen188Input(b,{pointerType:'mouse',sourceTwist:90,sourceTangentialPressure:.5})).toEqual({sourceTwist:0,sourceTangentialPressure:0});expect(captureRecordedPen188Input(undefined,{pointerType:'pen',sourceTwist:2,sourceTangentialPressure:.5})).toEqual({})})

it('uses tangential pressure in Flow and retains captured channels in replay',()=>{
 const b=recordedPen188();b.behavior!.modulations={flow:[tangent]};expect(hasRecordedPen188Scope(b)).toBe(true)
 const sample=(v:number)=>{const d=unpackDabs(packDabs([dab(0,v)]))[0];return behaviorStampsForDab(b,d,beginBrushBehavior(d),[1,0,0])[0].flowScale}
 expect(sample(.25)).toBeCloseTo(.25);expect(sample(1)).toBeCloseTo(1)
})
it('uses recorded barrel rotation in Flow after codec roundtrip',()=>{
 const b=recordedPen188();b.behavior!.modulations!.flow=b.behavior!.modulations!.size;delete b.behavior!.modulations!.size
 const sample=(twist:number)=>{const d=unpackDabs(packDabs([dab(twist,1)]))[0];return behaviorStampsForDab(b,d,beginBrushBehavior(d),[1,0,0])[0].flowScale}
 expect(sample(0)).toBeCloseTo(.5);expect(sample(90)).toBeCloseTo(.75)
})

it('preserves recorded pen response and alpha-tip geometry across replay with image sampling',()=>{
 const b=recordedPen188();b.tip.imageSampling={kind:'integer-pyramid',signal:'inverse-gray',sourceRect:{x:0,y:0,width:4,height:4}}
 const point=dab(90,.75),replayed=unpackDabs(packDabs([point]))[0],a=behaviorStampsForDab(b,point,beginBrushBehavior(point),[1,0,0])[0],z=behaviorStampsForDab(b,replayed,beginBrushBehavior(replayed),[1,0,0])[0]
 expect(z.size).toBeCloseTo(a.size);expect(z.angle).toBeCloseTo(a.angle);expect(b.tip.imageSampling.sourceRect.width).toBe(4)
})

it('combines recorded twist and tangential pressure with the gesture pressure maximum',()=>{
 const brush=recordedPen188()
 delete brush.behavior!.modulations
 brush.behavior!.rotation={follow:0,random:'none',composition:{
  strength:1,additive:[barrel],scaling:[{control:'pressureIn',minimum:0,jitter:0},tangent],
 }}
 expect(hasRecordedPen188Scope(brush)).toBe(true)
 const inputs=unpackDabs(packDabs([
  {...dab(90,.5),pressure:.25},{...dab(90,.5),x:1},{...dab(90,.5),x:2,pressure:.25},
 ]))
 const state=beginBrushBehavior(inputs[0])
 const angles=inputs.map(input=>behaviorStampsForDab(brush,input,state,[1,1,1])[0].angle)
 expect(angles[0]).toBeCloseTo(.25*Math.PI,4)
 expect(angles[1]).toBeCloseTo(-.5*Math.PI,4)
 expect(angles[2]).toBeCloseTo(angles[1],4)
})
