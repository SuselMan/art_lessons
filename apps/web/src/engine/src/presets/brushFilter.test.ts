import{expect,it}from'vitest'
import{filterKernel,filterReach}from'./brushFilter'
import{isFilterDescriptor}from'../../../../../../packages/shared/src/brushFilter'
import{filter147}from'../../../../../../packages/shared/src/filterSmudge147.testFixture'
import{FilterBrushPass}from'../dabs/FilterBrushPass'
it('matches native finite support and normalized symmetric Gaussian',()=>{expect(filterReach(5)).toBe(6);const w=filterKernel(5);expect([...w].reduce((a,b)=>a+b,0)).toBeCloseTo(1,6);for(let i=0;i<18;i++)expect(w[i]).toBe(w[36-i]);expect(w[11]).toBe(0);expect(w[12]).toBeGreaterThan(0);expect(w[18]).toBeGreaterThan(w[17])})
it('zero radius preserves the image, maximum supported radius fits the shader',()=>{expect([...filterKernel(0)].filter(x=>x!==0)).toEqual([1]);expect(filterReach(16)).toBe(18);expect(filterKernel(16)[0]).toBeGreaterThan(0)})
it('rejects filter configs without canvas source and ordinary rendering',()=>{const filter={version:1,kind:'gaussian',radiusX:5,radiusY:5,amount:.5,threshold:0,lightnessOnly:true};expect(isFilterDescriptor({filter})).toBe(false);expect(isFilterDescriptor({})).toBe(true)})
it('keeps the existing 37 taps through radius 19 only for ordinary Gaussian',()=>{
 const b=filter147();b.version=52;b.filter={version:1,kind:'gaussian',radiusX:19,radiusY:16.5,amount:.5,threshold:0,lightnessOnly:true}
 expect(isFilterDescriptor(b)).toBe(true);expect(filterReach(19)).toBe(18)
 const w=filterKernel(19);expect(w).toHaveLength(37);expect([...w].reduce((a,x)=>a+x,0)).toBeCloseTo(1,6)
 for(let i=0;i<18;i++)expect(w[i]).toBe(w[36-i])
 b.filter.radiusX=100;expect(isFilterDescriptor(b)).toBe(true);expect(filterReach(100)).toBe(93)
 b.filter.radiusX=100.001;expect(isFilterDescriptor(b)).toBe(false)
 b.filter.radiusX=17;b.filter.kind='unsharp';expect(isFilterDescriptor(b)).toBe(false)
 b.filter.radiusX=19;b.filter.radiusY=19;expect(isFilterDescriptor(b)).toBe(true)
 b.filter.radiusY=18;expect(isFilterDescriptor(b)).toBe(false)
})
it('rejects erase and other forged scopes for wide Gaussian before rendering',()=>{
 const b=filter147();b.version=52;b.filter={version:1,kind:'gaussian',radiusX:19,radiusY:0,amount:.5,threshold:0,lightnessOnly:true}
 b.behavior!.erase=true;expect(isFilterDescriptor(b)).toBe(false);b.behavior!.erase=false
 b.version=51;expect(isFilterDescriptor(b)).toBe(false)
})
it('rejects a direct oversized radius before touching GL or state',()=>{
 const gl=new Proxy({} as WebGLRenderingContext,{get(){throw Error('GL touched')}}),pass=new FilterBrushPass(gl)
 for(const radius of [100.01,Infinity,NaN,-1]){
  const filter={version:1,kind:'gaussian',radiusX:radius,radiusY:1,amount:.5,threshold:0,lightnessOnly:true} as const
  expect(()=>pass.paint(filter,null as never,null as never,null as never,null as never,null as never)).toThrow('Invalid ordinary Filter radius')
 }
 const unequal={version:1,kind:'unsharp',radiusX:19,radiusY:18,amount:.5,threshold:0,lightnessOnly:true} as const
 expect(()=>pass.paint(unequal,null as never,null as never,null as never,null as never,null as never)).toThrow('Invalid ordinary Filter radius')
})
