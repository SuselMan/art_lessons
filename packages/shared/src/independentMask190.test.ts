import{describe,it,expect}from'vitest'
import{readFileSync,readdirSync}from'node:fs'
import{dirname,join}from'node:path'
import{isBrushLibrary,hasBrushSourceInputs,hasIndependentMask190Scope,isIndependentMask190Component,brushUsesGradient,type BrushDescriptor}from'./brushes.js'
import{isBrushBehavior}from'./brushBehavior.js'
import{filter147}from'./filterSmudge147.testFixture.js'
import{library192}from'./filterMask192.testFixture.js'
const source=()=>JSON.parse(readFileSync(process.env.NATIVE190_LIBRARY!,'utf8'))
describe.skipIf(!process.env.NATIVE190_LIBRARY)('whole native190 mask role/schema',()=>{
 it('accepts genuine seven-option native output and actual child identity only',()=>{
  const library=source(),root=library.brushes[0].descriptor,child=root.behavior.dual.brush
  expect(hasIndependentMask190Scope(root)).toBe(true);expect(isBrushLibrary(library)).toBe(true)
  expect(isIndependentMask190Component(root,child)).toBe(true);expect(isIndependentMask190Component(root,structuredClone(child))).toBe(false)
  expect(isBrushLibrary({...library,brushes:[{...library.brushes[0],descriptor:child}]})).toBe(false)
  expect(child.behavior.modulations.size[0].combine.scaling.map((v:{control:string})=>v.control)).toEqual(['pressureIn','perspective','tangentialPressure'])
 })
 it('validates actual native original colored planes for all eight GIH selectors',()=>{
  const directory=join(dirname(process.env.NATIVE190_LIBRARY!),'pipes')
  for(const name of readdirSync(directory).filter(name=>name.endsWith('.json'))){expect(isBrushLibrary(JSON.parse(readFileSync(join(directory,name),'utf8'))),name).toBe(true)}
  expect(readdirSync(directory).filter(name=>name.endsWith('.json'))).toHaveLength(8)
 })
 it('requires allocation and angle on every actual190 request before execution',()=>{
  const root=source().brushes[0].descriptor
  expect(hasBrushSourceInputs(root,[])).toBe(true)
  const dab={x:0,y:0,size:10,opacity:1,angle:0,aspectRatio:1,pressure:.5,tiltX:0,tiltY:0,t:0,sourceSize:Math.fround(16.3),sourceScale:1,sourceAngle:0,sourceTwist:90,sourceTangentialPressure:.5}
  expect(hasBrushSourceInputs(root,[dab])).toBe(true)
  for(const field of['sourceSize','sourceScale','sourceAngle']as const){const broken={...dab};delete (broken as Partial<typeof dab>)[field];expect(hasBrushSourceInputs(root,[broken])).toBe(false)}
 })
 it('rejects other paint engines, nested masks, malformed controls and resource policy',()=>{
  for(const mutate of[(d:ReturnType<typeof source>)=>{d.brushes[0].descriptor.model='mixer'},(d:ReturnType<typeof source>)=>{d.brushes[0].descriptor.behavior.dual.brush.behavior.dual=d.brushes[0].descriptor.behavior.dual},(d:ReturnType<typeof source>)=>{d.brushes[0].descriptor.behavior.dual.brush.behavior.modulations.size[0].combine.scaling[0].control=['pressureIn']},(d:ReturnType<typeof source>)=>{d.brushes[0].descriptor.behavior.dual.sizePolicy.diameter=Infinity}]){const value=source();mutate(value);expect(isBrushLibrary(value)).toBe(false)}
 })
 it('keeps new control structural validation separate from whole-role admission',()=>{
  const response={control:'pressureIn',minimum:0,jitter:0}
  expect(isBrushBehavior({version:2,dynamics:{size:response}})).toBe(true)
  const value=source();value.brushes[0].descriptor.version=189;expect(isBrushLibrary(value)).toBe(false)
 })
})

it('captures a gradient used only by the native190 child, retaining old source laws',()=>{
 const plain={version:190,tip:{kind:'round'}} as BrushDescriptor
 const colored={...plain,tip:{kind:'bitmap',color:{gradient:{gray:'asset:gray'}}}} as BrushDescriptor
 const pair={...plain,behavior:{version:2,dual:{brush:colored,sampling:'independent',blendMode:'multiply'}}} as BrushDescriptor
 expect(brushUsesGradient(pair)).toBe(true)
 expect(brushUsesGradient({...pair,version:189})).toBe(false)
 expect(brushUsesGradient({...pair,tip:colored.tip})).toBe(true)
 expect(brushUsesGradient({...pair,behavior:{...pair.behavior!,dual:{...pair.behavior!.dual!,brush:plain}}})).toBe(false)
})

it.skipIf(!process.env.NATIVE190_RADIAL_LIBRARY)('accepts a real native masking pair with antialiased radial profile',()=>{
 const all=JSON.parse(readFileSync(process.env.NATIVE190_RADIAL_LIBRARY!,'utf8'))
 const brush=all.brushes.find((entry:{name:string})=>entry.name==='rsx) Nordlys')
 expect(brush).toBeTruthy();expect(brush.descriptor.tip.profile.antialias).toBe(true)
 expect(isBrushLibrary({...all,brushes:[brush]})).toBe(true)
})

it.skipIf(!process.env.RAKURRI_PERSPECTIVE_LIBRARY)('admits the perspective sensor on an ordinary Pixel brush without a perspective assistant',()=>{
 const root=JSON.parse(readFileSync(process.env.RAKURRI_PERSPECTIVE_LIBRARY!,'utf8'))
 const selected=root.brushes.filter((b:{name:string;descriptor:{behavior:{modulations?:{size?:{control:string}[]}}}})=>b.name.startsWith('rfo) Grassbrush')&&b.descriptor.behavior.modulations?.size?.some((s:{control:string})=>s.control==='perspective'))
 expect(selected).toHaveLength(3)
 for(const brush of selected)expect(isBrushLibrary({...root,brushes:[brush]})).toBe(true)
})

it('accepts root perspective but still restricts pressure-in to masking roles',()=>{
 const brush=filter147();delete brush.filter;delete brush.mixer;brush.model='stamp';brush.version=58
 brush.behavior!.modulations={size:[{control:'perspective',minimum:0,jitter:0,curve:[[0,0],[1,1]]}]}
 expect(isBrushLibrary(library192(brush))).toBe(true)
 brush.behavior!.modulations!.size![0].control='pressureIn';expect(isBrushLibrary(library192(brush))).toBe(false)
})
import{childSize187}from'./childAbsoluteSize187.testFixture.js'
import{scatter148}from'./sensorScatter148.testFixture.js'
it('admits compound Scatter separately for both 190 components',()=>{
 const root=childSize187(),child=root.behavior!.dual!.brush;root.version=child.version=190;root.tip={kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed'};child.tip={...root.tip}
 const scatter=scatter148();for(const d of [root,child]){d.scatter=structuredClone(scatter.scatter);d.behavior!.scatter=structuredClone(scatter.behavior!.scatter);d.behavior!.modulations={scatter:structuredClone(scatter.behavior!.modulations!.scatter)}}
 expect(isBrushLibrary(library192(root))).toBe(true)
 child.scatter!.radius=3;expect(isBrushLibrary(library192(root))).toBe(false)
})
it('restricts axis-aware random policy to a complete native mask role',()=>{
 const root=childSize187(),child=root.behavior!.dual!.brush;root.version=child.version=190;root.tip={kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed'};child.tip={...root.tip}
 child.behavior!.sequentialRandom={version:1,kind:'qt5Taus88',policy:'scatterAxes'}
 expect(isBrushLibrary(library192(root))).toBe(true)
 const ordinary=scatter148();ordinary.behavior!.sequentialRandom={version:1,kind:'qt5Taus88',policy:'scatterAxes'};expect(isBrushLibrary(library192(ordinary))).toBe(false)
})
