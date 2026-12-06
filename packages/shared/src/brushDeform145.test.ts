import{expect,it}from'vitest'
import{hasDeformOldData145Scope,isBrushDeform,isDeformDescriptor}from'./brushDeform'
const deform=()=>({version:1,mode:1,amount:.05,counter:false,bilinear:false,density:1,jitter:0,baseScale:1})
const descriptor=()=>({version:145,model:'mixer',deform:{...deform(),sourcePolicy:'canonical-begin-v1'},mixer:{source:'previousCanvas'},paperInteraction:0,behavior:{version:2,rendering:{accumulation:'directOver',blendMode:'normal',wetEdges:0,burntEdges:0}}})
it('145 opt-in accepts only canonical BEGIN source while current-data descriptors remain unchanged',()=>{const d=descriptor();expect(hasDeformOldData145Scope(d)).toBe(true);expect(isDeformDescriptor({...d,version:51,deform:deform()})).toBe(true);expect(hasDeformOldData145Scope({...d,version:51,deform:deform()})).toBe(false);for(const version of[51,144,146])expect(isDeformDescriptor({...d,version})).toBe(false);expect(isBrushDeform({...deform(),sourcePolicy:'current'})).toBe(false)})
it('145 keeps native root mixer boundaries and rejects erase/timer/dual/foreign families',()=>{const d=descriptor();for(const extra of[{behavior:{...d.behavior,erase:true}},{grid:{}},{bristle:{}},{texture:{}},{mixer:{source:'projectionCanvas'}},{behavior:{...d.behavior,timing:{}}},{behavior:{...d.behavior,dual:{}}},{behavior:{...d.behavior,rendering:{...d.behavior.rendering,accumulation:'alphaDarken'}}}])expect(hasDeformOldData145Scope({...d,...extra})).toBe(false)})

it('validates native Deform aspect without expanding unrelated brush tips',()=>{
 for(const aspect of [.01,.5,1,1.5,2])expect(isBrushDeform({...deform(),nativeAspect:aspect})).toBe(true)
 for(const aspect of [0,2.01,NaN,Infinity])expect(isBrushDeform({...deform(),nativeAspect:aspect})).toBe(false)
 const d=descriptor();const withAspect={...d,deform:{...d.deform,nativeAspect:2},tip:{kind:'round',aspect:1}};expect(isDeformDescriptor(withAspect)).toBe(true);expect(isDeformDescriptor({...withAspect,tip:{...withAspect.tip,aspect:2}})).toBe(false)
})
it('bounds the native degree-path rotation base',()=>{
 for(const angle of [-2*Math.PI,0,2*Math.PI])expect(isBrushDeform({...deform(),rotationBase:angle})).toBe(true)
 for(const angle of [-7,7,NaN,Infinity])expect(isBrushDeform({...deform(),rotationBase:angle})).toBe(false)
})
it('requires an explicit base for the constant native degree path',()=>{
 expect(isBrushDeform({...deform(),rotationConstant:true})).toBe(false)
 expect(isBrushDeform({...deform(),rotationBase:0,rotationConstant:true})).toBe(true)
 expect(isBrushDeform({...deform(),rotationBase:0,rotationConstant:false})).toBe(false)
})
it('requires dynamic Rotation base to match the tip modulo one turn',()=>{
 const d=descriptor(),base=-Math.PI/6
 const dynamic={...d,deform:{...d.deform,rotationBase:base},tip:{kind:'round',aspect:1,angle:base},behavior:{...d.behavior,rotation:{follow:0,random:'none',composition:{strength:1,additive:[],scaling:[{control:'pressure',minimum:0,jitter:0}]}}}}
 expect(isDeformDescriptor(dynamic)).toBe(true)
 expect(isDeformDescriptor({...dynamic,tip:{...dynamic.tip,angle:base+2*Math.PI}})).toBe(true)
 for(const angle of [base+.1,base-Math.PI,base+1,NaN,Infinity,-Infinity])expect(isDeformDescriptor({...dynamic,tip:{...dynamic.tip,angle}})).toBe(false)
})
it('admits recorded time and speed Deform Rotation',()=>{
 const d=descriptor(),base=-Math.PI/6
 const dynamic=(control:string)=>({...d,deform:{...d.deform,rotationBase:base},tip:{kind:'round',aspect:1,angle:base},behavior:{...d.behavior,rotation:{follow:0,random:'none',composition:{strength:1,additive:[],scaling:[{control,minimum:0,jitter:0,...(control==='time'?{period:30,periodic:false}:{})}]}}}})
 expect(isDeformDescriptor(dynamic('time'))).toBe(true)
 expect(isDeformDescriptor(dynamic('speed'))).toBe(true)
})
