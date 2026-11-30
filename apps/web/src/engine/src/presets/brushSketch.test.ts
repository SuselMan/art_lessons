import {expect,it} from 'vitest'
import type {BrushDescriptor,BrushSketch,Dab}from'@grafetto/shared'
import {beginBrushBehavior,behaviorStampsForDab}from'./brushBehavior'
import {sketchStamps,type SketchState}from'./brushSketch'
const sketch:BrushSketch={version:1,mode:'simple',width:1,offset:.2,probability:1,connect:true,magnetify:true,randomRGB:false,randomOpacity:false,distanceDensity:false,distanceOpacity:false,antialias:false}
const brush:BrushDescriptor={id:'test',version:44,model:'stamp',category:'line',tip:{kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0},paperInteraction:0,spacing:.1,flow:1,flowPer:'stamp',sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],pressureSmoothingPx:0,opacity:1,sketch,behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
const dab:Dab={x:0,y:0,size:100,angle:0,aspectRatio:1,pressure:.5,tiltX:0,tiltY:0,opacity:1,t:0}
const state=():SketchState=>({points:[],cells:new Map(),ordinal:0,color:[1,0,0],alpha:1})
const controls={width:1,offset:1,probability:1}
it('connects nearby historical input points with magnetify offsets',()=>{const s=state();sketchStamps(brush,dab,s,[1,0,0],1,controls,1);const a=sketchStamps(brush,{...dab,x:10,y:10},s,[1,0,0],1,controls,1);expect(a[1]).toMatchObject({x:5,y:5,size:1});expect(a[1].segmentLength).toBeCloseTo(Math.hypot(6,6));expect(a[0].segmentLength).toBeCloseTo(Math.hypot(10,10))})
it('nonmagnetic connections remain centred at the current point',()=>{const b={...brush,sketch:{...sketch,magnetify:false}},s=state();sketchStamps(b,dab,s,[1,0,0],1,controls,1);const a=sketchStamps(b,{...dab,x:10,y:10},s,[1,0,0],1,controls,1);expect(a[1]).toMatchObject({x:10,y:10});expect(a[1].segmentLength).toBeCloseTo(Math.hypot(4,4))})
it('native distance opacity is a rounded threshold rather than a smooth falloff',()=>{const b={...brush,sketch:{...sketch,connect:false,distanceOpacity:true}},s=state();sketchStamps(b,{...dab,size:20},s,[1,0,0],1,controls,1);const a=sketchStamps(b,{...dab,size:20,x:8},s,[1,0,0],1,controls,1);expect(a[0].flowScale).toBe(0);expect(a[1].flowScale).toBe(1)})
it('skips far history but keeps the main connecting line',()=>{const s=state();sketchStamps(brush,dab,s,[1,0,0],1,controls,1);const a=sketchStamps(brush,{...dab,x:1000},s,[1,0,0],1,controls,1);expect(a).toHaveLength(2);expect(a[0].segmentLength).toBe(1000)})
it('chunk boundaries and cloned savepoints preserve connections and random colours',()=>{const b={...brush,sketch:{...sketch,randomRGB:true,randomOpacity:true}},inputs=[dab,{...dab,x:10,t:10},{...dab,x:20,y:10,t:20}];const s=beginBrushBehavior(dab);const first=behaviorStampsForDab(b,inputs[0],s,[.3,.4,.5]);const copy=structuredClone(s);const rest=inputs.slice(1).flatMap(d=>behaviorStampsForDab(b,d,s,[.3,.4,.5]));const repeated=inputs.slice(1).flatMap(d=>behaviorStampsForDab(b,d,copy,[.3,.4,.5]));expect(rest).toEqual(repeated);expect(first[0].color).not.toEqual([.3,.4,.5]);expect(s.sketch?.ordinal).toBe(3)})
it('keeps random Sketch output and the .9 clamp with retained zero-width dynamics',()=>{const base:BrushDescriptor={...brush,sketch:{...sketch,width:.01,randomRGB:true,randomOpacity:true}};const random:BrushDescriptor={...base,sketch:{...base.sketch!,dynamics:{width:[{control:'random',minimum:0,jitter:0},{control:'off',minimum:0,jitter:0,curve:[[0,0],[1,0]]}]}}};const inputs=[dab,{...dab,x:10,t:10},{...dab,x:20,y:10,t:20}];const render=(b:BrushDescriptor)=>{const state=beginBrushBehavior(dab);const stamps=inputs.flatMap(input=>behaviorStampsForDab(b,input,state,[.3,.4,.5]));return {stamps,state}};const a=render(base),b=render(random);expect(b.stamps).toEqual(a.stamps);expect(b.state.sketch).toEqual(a.state.sketch);expect(b.stamps.every(stamp=>stamp.size===.9)).toBe(true)})
it('evicts the oldest point and removes its bucket at the retained-window boundary',()=>{const s=state();s.points[0]={x:-100,y:-100,ordinal:0};s.cells.set('-4,-4',new Set([0]));s.ordinal=32768;sketchStamps(brush,dab,s,[1,0,0],1,controls,1);expect(s.cells.has('-4,-4')).toBe(false);expect(s.points[0]?.ordinal).toBe(32768)})

const precisionBrush=(options:Partial<BrushSketch>={}):BrushDescriptor=>({
 ...brush,version:194,sketch:{...sketch,composite:'normal',precision:'krita-v1',simpleGeometry:[20,2],...options},
})
it('uses both original bitmap dimensions for the tiny gate and keeps the rejected input in history',()=>{
 const b=precisionBrush(),s=state()
 expect(sketchStamps(b,dab,s,[1,0,0],0,controls,1,undefined,undefined,.005)).toEqual([])
 expect(s.random).toBeUndefined()
 const result=sketchStamps(b,{...dab,x:4},s,[1,0,0],0,controls,1,undefined,undefined,1)
 expect(result.map(s=>s.sketchLine)).toEqual([[0,0,4,0],[3.2,0,.8,0],[4,0,4,0]])
 expect(s.simpleRadius).toBe(10)
 expect(s.random?.draws).toBe(2)
})
it('truncates generated source dimensions, caches the first radius and clamps width independently of Size',()=>{
 const b=precisionBrush({simpleGeometry:.25,width:.01,connect:false}),s=state()
 sketchStamps(b,{...dab,sourceSize:19.9},s,[1,0,0],0,controls,1,undefined,undefined,1)
 const result=sketchStamps(b,{...dab,x:4.75,sourceSize:99},s,[1,0,0],0,controls,1,undefined,undefined,.5)
 expect(s.simpleRadius).toBe(9.5)
 // Prior point lies exactly at the scaled radius and the native comparison is strict.
 expect(result).toHaveLength(1)
 expect(result[0]).toMatchObject({size:.9,sketchLine:[4.75,0,4.75,0]})
})
it('draws the initial direct line before the acceptance draw, then consumes R, G, B and opacity',()=>{
 const b=precisionBrush({randomRGB:true,randomOpacity:true}),s=state()
 const [direct,selected]=sketchStamps(b,dab,s,[1,1,1],0,controls,1)
 expect(direct).toMatchObject({color:[1,0,0],flowScale:1,sketchLine:[0,0,0,0]})
 // Seed zero, raw Boost oracle words 2..5 in nativeRandom.vectors.json.
 expect(selected.color).toEqual([33565824,1208516706,2152538112].map(n=>n/0xffffffff))
 expect(selected.flowScale).toBe(1115703712/0xffffffff)
 expect(s.random?.draws).toBe(5)
 const replay=structuredClone(s),next={...dab,x:3}
 expect(sketchStamps(b,next,replay,[1,1,1],0,controls,1)).toEqual(sketchStamps(b,next,s,[1,1,1],0,controls,1))
})
