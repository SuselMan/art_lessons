import{expect,it}from'vitest'
import type{BrushExperiment,Dab}from'@grafetto/shared'
import{experimentStamps,type ExperimentState}from'./brushExperiment'
import{isBrushExperiment}from'../../../../../../packages/shared/src/brushExperiment'
const e:BrushExperiment={version:1,displaceEnabled:false,displace:50,speedEnabled:false,speed:50,smoothingEnabled:false,smoothing:20,winding:true,hardEdge:false},dab:Dab={x:0,y:0,size:100,angle:0,aspectRatio:1,pressure:1,tiltX:0,tiltY:0,opacity:1,t:0},state=():ExperimentState=>({points:[],firstLine:true,speedCoeff:0,smoothDistance:0})
it('keeps the whole closed contour rather than adding stamp impressions',()=>{const s=state();expect(experimentStamps(e,dab,s,[1,0,0])).toEqual([]);experimentStamps(e,{...dab,x:20},s,[1,0,0]);const a=experimentStamps(e,{...dab,x:20,y:20},s,[1,0,0]);expect(a[0].polygon.points).toEqual([{x:0,y:0},{x:20,y:0},{x:20,y:20}]);expect(a[0].polygon.winding).toBe(true)})
it('dirty footprint includes old extent when displacement shrinks it',()=>{
 const s=state(),brush={...e,displaceEnabled:true,displace:0}
 experimentStamps(brush,dab,s,[1,0,0])
 experimentStamps(brush,{...dab,x:100},s,[1,0,0])
 experimentStamps(brush,{...dab,x:100,y:50,t:41},s,[1,0,0])
 const previous=s.bounds!
 const [stamp]=experimentStamps(brush,{...dab,x:0,y:50,t:82},s,[1,0,0])
 expect(stamp.size).toBeGreaterThanOrEqual(previous.maxX-previous.minX+2)
})
it('uses native speed coefficient and saved position smoothing',()=>{const s=state(),b={...e,speedEnabled:true,speed:100};experimentStamps(b,dab,s,[1,0,0]);experimentStamps(b,{...dab,x:10},s,[1,0,0]);experimentStamps(b,{...dab,x:20},s,[1,0,0]);expect(s.speedCoeff).toBe(70);expect(s.speedPoint?.x).toBe(32)})
it('waits for smoothing distance then appends a quadratic',()=>{const s=state(),b={...e,smoothingEnabled:true,smoothing:15};experimentStamps(b,dab,s,[1,0,0]);experimentStamps(b,{...dab,x:10},s,[1,0,0]);experimentStamps(b,{...dab,x:20},s,[1,0,0]);expect(s.points).toHaveLength(2);experimentStamps(b,{...dab,x:30,y:10},s,[1,0,0]);expect(s.points.length).toBeGreaterThan(2);expect(s.points.at(-1)).toMatchObject({x:15,y:5})})
it('displaces native cubic controls before flattening the smoothed path',()=>{
 const s=state(),brush={...e,smoothingEnabled:true,smoothing:0,displaceEnabled:true,displace:100}
 experimentStamps(brush,dab,s,[1,0,0])
 experimentStamps(brush,{...dab,x:12},s,[1,0,0])
 const [stamp]=experimentStamps(brush,{...dab,x:24,y:12,t:41},s,[1,0,0])
 const end=stamp.polygon.points.at(-1)!
 expect(end.x).toBeCloseTo(11.2)
 expect(end.y).toBeCloseTo(5.4)
 expect(s.points.at(-1)?.controls?.[1]).toEqual({x:12,y:6})
})
it('keeps endpoints and bounds long paths deterministically',()=>{const s=state();experimentStamps(e,dab,s,[1,0,0]);for(let x=1;x<8200;x++)experimentStamps(e,{...dab,x},s,[1,0,0]);expect(s.points.length).toBeLessThanOrEqual(8192);expect(s.points[0]).toEqual({x:0,y:0});expect(s.points.at(-1)?.x).toBe(8199);const copy=structuredClone(s);expect(experimentStamps(e,{...dab,x:8300},s,[1,0,0])).toEqual(experimentStamps(e,{...dab,x:8300},copy,[1,0,0]))})
it('validates bounded shape settings',()=>{expect(isBrushExperiment(e)).toBe(true);expect(isBrushExperiment({...e,displace:101})).toBe(false);expect(isBrushExperiment({...e,fillType:1})).toBe(false)})

it('refreshes a displaced polygon only after more than 40 milliseconds',()=>{
 const s=state(),brush={...e,displaceEnabled:true}
 expect(experimentStamps(brush,dab,s,[1,0,0])).toEqual([])
 expect(experimentStamps(brush,{...dab,x:20,t:20},s,[1,0,0])).toEqual([])
 expect(experimentStamps(brush,{...dab,x:20,y:20,t:40},s,[1,0,0])).toEqual([])
 expect(experimentStamps(brush,{...dab,x:20,y:20,t:41},s,[1,0,0])).toHaveLength(1)
})

it('emits only temporary cells reached by the changed Experiment triangles',()=>{
 const s=state(),brush:BrushExperiment={...e,composite:'pixelCopy'}
 experimentStamps(brush,{...dab,x:-32,y:-32},s,[1,0,0])
 experimentStamps(brush,{...dab,x:96,y:-32},s,[1,0,0])
 const [stamp]=experimentStamps(brush,{...dab,x:96,y:96},s,[1,0,0])
 expect(stamp.polygon.washRects).toHaveLength(6)
 expect(stamp.polygon.washRects).toContainEqual({minX:64,minY:64,maxX:96,maxY:96})
 expect(stamp.polygon.washRects).not.toContainEqual({minX:-32,minY:64,maxX:0,maxY:96})
})

it('includes the padded dirty rectangle for small displaced Wash shapes',()=>{
 const s=state(),brush:BrushExperiment={...e,composite:'pixelDestinationIn',displaceEnabled:true,displace:0}
 experimentStamps(brush,dab,s,[1,0,0])
 experimentStamps(brush,{...dab,x:20},s,[1,0,0])
 const [stamp]=experimentStamps(brush,{...dab,x:20,y:1,t:41},s,[1,0,0])
 expect(stamp.polygon.washRects).toEqual([
  {minX:-1,minY:-1,maxX:0,maxY:0},
  {minX:0,minY:-1,maxX:21,maxY:0},
  {minX:-1,minY:0,maxX:0,maxY:2},
  {minX:0,minY:0,maxX:21,maxY:2},
 ])
})

it('diffs the filled path for large displaced Wash shapes',()=>{
 const s=state(),brush:BrushExperiment={...e,composite:'pixelDestinationAtop',displaceEnabled:true,displace:0}
 experimentStamps(brush,dab,s,[1,0,0])
 experimentStamps(brush,{...dab,x:500},s,[1,0,0])
 const [stamp]=experimentStamps(brush,{...dab,x:500,y:60,t:41},s,[1,0,0])
 expect(stamp.polygon.washRects?.length).toBeGreaterThan(1)
 expect(stamp.polygon.washRects?.every(rect=>rect.minY>=0&&rect.maxY<=64)).toBe(true)
})
