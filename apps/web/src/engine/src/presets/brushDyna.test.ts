import{expect,it}from'vitest'
import{dynaActionStamps,dynaStamps,type DynaState}from'./brushDyna'
import type{BrushDyna,Dab}from'@grafetto/shared'
import{brushPreparationPlan}from'../dabs/BrushPreparation'
import{grid137}from'../../../../../../packages/shared/src/gridWash137.testFixture.js'
const options:BrushDyna={version:1,mass:0,drag:.65,diameter:3}
const dab=(x:number):Dab=>({x,y:20,size:3,pressure:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0})
const state=():DynaState=>({x:0,y:0,vx:0,vy:0,initialized:false})
it('preserves filtered movement and polygon geometry across chunk boundaries',()=>{
 const inputs=[dab(0),dab(10),dab(20),dab(35)],a=state();const full=inputs.flatMap(d=>dynaStamps(options,d,a,[.8,.1,.2]))
 let b=state();const first=inputs.slice(0,2).flatMap(d=>dynaStamps(options,d,b,[.8,.1,.2]));b=structuredClone(b);const chunks=[...first,...inputs.slice(2).flatMap(d=>dynaStamps(options,d,b,[.8,.1,.2]))]
 expect(chunks).toEqual(full);expect(b).toEqual(a);expect(full.length).toBe(3);expect(full[0].x).toBe(0);expect(full[0].polygon.points.length).toBe(4);expect(full[0].polygon.points[0].x).toBe(2)
})
it('rejects an invalid DynaDraw descriptor before resource preparation',()=>{
 const b=grid137();b.version=210;b.model='stamp';b.category='paint';delete b.grid;delete b.mixer;b.dyna={...options};b.tip={kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0};b.behavior={version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}
 expect(()=>brushPreparationPlan(b)).not.toThrow();b.dyna.diameter=1000;expect(()=>brushPreparationPlan(b)).toThrow('DynaDraw210 scope')
})
it('draws the native second circle at the current filtered position',()=>{
 const two:BrushDyna={version:2,mass:0,drag:.65,diameter:3,twoCircles:true}
 const inputs=[dab(0),dab(10),dab(20)]
 const a=state();const stamps=inputs.flatMap(d=>dynaStamps(two,d,a,[.8,.1,.2]))
 const b=state();const single=inputs.flatMap(d=>dynaStamps(options,d,b,[.8,.1,.2]))
 expect(stamps.length).toBe(4);expect(single.length).toBe(2)
 // The circle at the previous filtered position is identical to the single circle mode.
 expect(stamps[0].x).toBe(single[0].x);expect(stamps[2].x).toBe(single[1].x)
 // The second circle repeats it at the current filtered position with the same geometry.
 expect(stamps[1].x).toBeCloseTo(1.155);expect(stamps[1].y).toBe(20)
 expect(stamps[1].size).toBe(stamps[0].size)
 expect(stamps[1].polygon.points.length).toBe(stamps[0].polygon.points.length)
 expect(stamps[1].polygon.points[0].x-stamps[1].x).toBeCloseTo(stamps[0].polygon.points[0].x-stamps[0].x)
 expect(stamps[3].x).toBeCloseTo(3.999)
})

it('advances the filter but emits no geometry for zero native diameter',()=>{
 const zero:BrushDyna={...options,diameter:0},a=state(),moves=[dab(0),dab(10),dab(20)]
 expect(moves.flatMap(d=>dynaStamps(zero,d,a,[.8,.1,.2]))).toEqual([])
 expect(a.initialized).toBe(true);expect(a.x).toBeGreaterThan(0)
 const b=grid137();b.version=210;b.model='stamp';b.category='paint';delete b.grid;delete b.mixer;b.dyna=zero;b.tip={kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0};b.behavior={version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}
 expect(()=>brushPreparationPlan(b)).not.toThrow()
})

it('matches native small-circle polygon count as speed increases',()=>{
 const one:BrushDyna={...options,diameter:1},two:BrushDyna={...options,diameter:2},inputs=[dab(0),dab(10),dab(40)]
 const a=state();expect(inputs.flatMap(d=>dynaStamps(one,d,a,[1,0,0]))).toEqual([])
 const b=state(),stamps=inputs.flatMap(d=>dynaStamps(two,d,b,[1,0,0]))
 expect(stamps.length).toBeGreaterThan(0);expect(stamps.every(s=>s.polygon.points.length>=3)).toBe(true)
})

it('uses normalized force and absolute screen offsets for the legacy parallel lines',()=>{
 const d={version:3,action:3,diameter:0,enableLine:true,twoCircles:false,width:0,widthRange:0,
  fixedAngle:true,angle:0,lineCount:2,lineSpacing:20,mass:0,drag:0} as const
 const s=state(),canvas={width:100,height:200},black:[number,number,number]=[0,0,0]
 expect(dynaActionStamps(d,dab(0),s,black,canvas)).toEqual([])
 const stamps=dynaActionStamps(d,dab(50),s,black,canvas)
 expect(stamps.map(v=>'sketchLine' in v?v.sketchLine:null)).toEqual([[0,20,10,20],[0,20,0,20],[0,20,10,20]])
 const copy=structuredClone(s)
 expect(dynaActionStamps(d,dab(75),copy,black,canvas)).toEqual(dynaActionStamps(d,dab(75),s,black,canvas))
})

it('applies both canvas-normalized thresholds before placing the two circles',()=>{
 const d={version:3,action:0,diameter:3,enableLine:false,twoCircles:true,width:0,widthRange:0,
  fixedAngle:false,angle:0,lineCount:0,lineSpacing:0,mass:0,drag:0} as const
 const black:[number,number,number]=[0,0,0]
 for(const width of [100,10000]){
  const canvas={width,height:10000},s=state()
  const apply=(x:number)=>dynaActionStamps(d,dab(x),s,black,canvas)
  apply(0)
  const stamps=apply(.006)
  if(width===10000){
   expect(stamps).toEqual([])
   expect(s.vx).toBe(0)
   expect(apply(.02)).toEqual([])
   expect(s.vx).toBeCloseTo(.0000004,13)
   expect(apply(.02)).toEqual([])
   expect(apply(.02)).toHaveLength(2)
  }else{
   expect(stamps).toHaveLength(2)
   expect(stamps.map(v=>'polygon' in v?v.polygon.points[0].x:null)).toEqual([1,1.0012])
  }
 }
})
