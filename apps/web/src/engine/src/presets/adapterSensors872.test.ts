import{expect,it}from'vitest'
import{hasAdapterSensor872Scope,type BrushDescriptor,type Dab}from'@grafetto/shared'
import{assertRecordedPen188Brush,captureLatchedRecordedPenInput}from'./recordedPen188'
import{beginBrushBehavior,behaviorStampsForDab}from'./brushBehavior'
// Krita Deform Size with PressureIn, as imported (#872).
const deform=():BrushDescriptor=>({"id":"imported-bf66f110ace574dab29fd3a0","version":51,"model":"mixer","category":"wet","tip":{"kind":"round","hardness":1,"aspect":1.0,"angle":-0.0,"rotation":"fixed"},"paperInteraction":0,"spacing":0.1,"flow":1,"flowPer":"stamp","sizeByPressure":[[0,1],[1,1]],"flowByPressure":[[0,1],[1,1]],"opacityByPressure":[[0,0],[1,1]],"pressureSmoothingPx":0,"opacity":1,"behavior":{"version":2,"speedInput":{"version":1,"space":"view","maximum":30,"estimator":"grafettoEMA30ms"},"rendering":{"mode":"buildUp","blendMode":"normal","accumulation":"directOver","wetEdges":0,"burntEdges":0,"burntEdgesMode":"multiply"},"spacing":{"mode":"diameter","coefficient":0.15,"isotropic":true},"modulations":{"size":[{"control":"pressureIn","minimum":0,"jitter":0,"curve":[[0,0],[1,1]]}]}},"mixer":{"load":0,"initialLoad":0,"pickup":1,"strength":1,"source":"previousCanvas","smearAlpha":false},"deform":{"version":1,"mode":1,"amount":0.2,"counter":false,"bilinear":false,"density":1,"jitter":0,"baseScale":1}}) as BrushDescriptor
const dab=(pressure:number,extra:Partial<Dab>={}):Dab=>({x:0,y:0,pressure,tiltX:0,tiltY:0,size:16,aspectRatio:1,angle:0,opacity:1,t:0,...extra})
it('scopes root adapted paintops without dual pairs',()=>{
 const b=deform();expect(hasAdapterSensor872Scope(b)).toBe(true)
 expect(hasAdapterSensor872Scope({...b,behavior:{...b.behavior,dual:{}}})).toBe(false)
 expect(hasAdapterSensor872Scope({...b,deform:undefined})).toBe(false)
})
it('PressureIn on an adapted paintop keeps the stroke maximum',()=>{
 const b=deform(),first=dab(.8),st=beginBrushBehavior(first)
 const a=behaviorStampsForDab(b,first,st,[1,0,0])[0].size,later=behaviorStampsForDab(b,dab(.3),st,[1,0,0])[0].size
 expect(later).toBeCloseTo(a,12)
})
it('records pen twist and tangential pressure for adapted pen controls',()=>{
 const b=deform();b.behavior!.modulations={size:[{control:'tangentialPressure',minimum:0,jitter:0,curve:[[0,0],[1,1]]}]}
 expect(assertRecordedPen188Brush(b)).toBe(true)
 const input=captureLatchedRecordedPenInput(b,{pointerType:'pen',sourceTwist:90,sourceTangentialPressure:.25})
 expect(input).toEqual({sourceTwist:90,sourceTangentialPressure:.25})
 const size=(tp:number)=>{const d=dab(1,{sourceTwist:0,sourceTangentialPressure:tp});return behaviorStampsForDab(b,d,beginBrushBehavior(d),[1,0,0])[0].size}
 expect(size(.25)/size(1)).toBeCloseTo(.25,6)
 const missing=dab(1);expect(()=>behaviorStampsForDab(b,missing,beginBrushBehavior(missing),[1,0,0])).toThrow('pen188')
 expect(assertRecordedPen188Brush(deform())).toBe(false)
})
