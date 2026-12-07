import{expect,it}from'vitest'
import type{BrushDescriptor,Dab}from'@grafetto/shared'
import{curveTraceStamps,flattenTrace,type CurveTraceState}from'./brushCurveTrace'
import{beginBrushBehavior,behaviorStampsForDab}from'./brushBehavior'
import{isBrushCurveTrace}from'../../../../../../packages/shared/src/brushCurveTrace'
const brush:BrushDescriptor={id:'test',version:46,model:'stamp',category:'line',tip:{kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0},paperInteraction:0,spacing:.1,flow:1,flowPer:'stamp',sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],pressureSmoothingPx:0,opacity:1,curveTrace:{version:1,history:3,smoothing:true,connect:true,opacity:.3},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
const dab:Dab={x:0,y:0,size:4,angle:0,aspectRatio:1,pressure:.5,tiltX:0,tiltY:0,opacity:1,t:0}
const state=():CurveTraceState=>({points:[],ordinal:0}),controls={width:1,opacity:1}
it('starts history at pi2 and adds a curve only when the window fills',()=>{const s=state();expect(curveTraceStamps(brush,dab,s,[1,0,0],controls)).toEqual([]);expect(curveTraceStamps(brush,{...dab,x:10},s,[1,0,0],controls)).toHaveLength(1);expect(curveTraceStamps(brush,{...dab,x:20,y:20},s,[1,0,0],controls)).toHaveLength(1);const a=curveTraceStamps(brush,{...dab,x:30},s,[1,0,0],controls);expect(a.length).toBeGreaterThan(2);expect(a[0].pathOpacity).toBe(1);expect(a[1].pathOpacity).toBe(.3);expect(new Set(a.map(x=>x.requestGroup)).size).toBe(1)})
it('keeps the connection while zero curve opacity suppresses the curve',()=>{const b={...brush,curveTrace:{...brush.curveTrace!,opacity:0}},s=state();curveTraceStamps(b,dab,s,[1,0,0],controls);for(let i=1;i<=3;i++){const stamps=curveTraceStamps(b,{...dab,x:i*10,y:i%2*20},s,[1,0,0],controls);expect(stamps).toHaveLength(1);expect(stamps[0].pathOpacity).toBe(1)}})
it('flattens a quadratic through its analytic halfway point',()=>{const p=flattenTrace([{x:0,y:0},{x:10,y:20},{x:20,y:0}]);expect(p).toContainEqual({x:10,y:10});expect(p[0]).toEqual({x:0,y:0});expect(p.at(-1)).toEqual({x:20,y:0})})
it('detects collinear backtracking and bounds extreme tessellation',()=>{expect(flattenTrace([{x:0,y:0},{x:100,y:0},{x:0,y:0}]).length).toBeGreaterThan(2);expect(flattenTrace([{x:0,y:0},{x:1e10,y:1e10},{x:-1e10,y:1e10},{x:0,y:0}]).length).toBeLessThanOrEqual(257)})
it('keeps only the authored history and preserves replay from a clone',()=>{const s=beginBrushBehavior(dab);for(let i=0;i<8;i++)behaviorStampsForDab(brush,{...dab,x:i*10,y:i%2*20},s,[1,0,0]);expect(s.curveTrace?.points).toHaveLength(3);const copy=structuredClone(s);expect(behaviorStampsForDab(brush,{...dab,x:100},s,[1,0,0])).toEqual(behaviorStampsForDab(brush,{...dab,x:100},copy,[1,0,0]))})
it('supports cubic controls without the connecting line',()=>{const b={...brush,curveTrace:{...brush.curveTrace!,history:4,smoothing:false,connect:false}},s=state();curveTraceStamps(b,dab,s,[1,0,0],controls);for(let i=1;i<4;i++)expect(curveTraceStamps(b,{...dab,x:i*10,y:i%2*20},s,[1,0,0],controls)).toEqual([]);expect(curveTraceStamps(b,{...dab,x:40},s,[1,0,0],controls).length).toBeGreaterThan(1)})
it('retains a full 300 point window before drawing the native curve',()=>{const b={...brush,curveTrace:{...brush.curveTrace!,history:300,connect:false}},s=state();curveTraceStamps(b,dab,s,[1,0,0],controls);for(let i=1;i<300;i++)expect(curveTraceStamps(b,{...dab,x:i,y:i%2},s,[1,0,0],controls)).toEqual([]);expect(curveTraceStamps(b,{...dab,x:300},s,[1,0,0],controls).length).toBeGreaterThan(0);expect(s.points).toHaveLength(300);curveTraceStamps(b,{...dab,x:301},s,[1,0,0],controls);expect(s.points).toHaveLength(300);expect(s.points[0].x).toBe(2)})
it('rejects unknown options and malformed history',()=>{expect(isBrushCurveTrace(brush.curveTrace)).toBe(true);for(const history of[1,301,3.5,NaN])expect(isBrushCurveTrace({...brush.curveTrace,history})).toBe(false);expect(isBrushCurveTrace({...brush.curveTrace,extra:true})).toBe(false)})

it('uses the recorded cosmetic pen until the authored width changes',()=>{
 const native:BrushDescriptor={...brush,version:259,curveTrace:{...brush.curveTrace!,version:3,history:1}}
 function connectionWidth(size:number,width:number){
  const s=state()
  curveTraceStamps(native,{...dab,size},s,[1,0,0],{width,opacity:1})
  const stamps=curveTraceStamps(native,{...dab,size,x:10},s,[1,0,0],{width,opacity:1})
  expect(stamps).toHaveLength(1)
  return stamps[0].size
 }
 expect(connectionWidth(.5,.25)).toBe(1)
 expect(connectionWidth(1,.25)).toBe(.25)
 expect(connectionWidth(4,.25)).toBe(1)
 expect(connectionWidth(4,0)).toBe(1)
})

it('assigns square caps only to the ends of each Krita path', () => {
  const descriptor: BrushDescriptor = {
    ...brush,
    curveTrace: { ...brush.curveTrace!, version: 2, cap: 'square' },
  }
  expect(isBrushCurveTrace(descriptor.curveTrace)).toBe(true)
  expect(isBrushCurveTrace({ ...descriptor.curveTrace, version: 1 })).toBe(false)
  const trace = state()
  for (const [x, y] of [[0, 0], [10, 0], [20, 20]]) {
    curveTraceStamps(descriptor, { ...dab, x, y }, trace, [1, 0, 0], controls)
  }
  const [connection, ...curve] = curveTraceStamps(
    descriptor, { ...dab, x: 30 }, trace, [1, 0, 0], controls,
  )
  expect(connection).toMatchObject({ curveStart: true, curveEnd: true })
  expect(curve.length).toBeGreaterThan(2)
  expect(curve.filter(stamp => stamp.curveStart)).toEqual([curve[0]])
  expect(curve.filter(stamp => stamp.curveEnd)).toEqual([curve.at(-1)])
})
