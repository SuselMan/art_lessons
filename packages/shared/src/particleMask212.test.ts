import { describe,expect,it } from 'vitest'
import { particle134 } from './particleWash134.testFixture.js'
import { realSpray194 } from './brushSketchSpray194.testFixture.js'
import { brushRequiresSourceInputs, hasBrushSourceInputs,isBrushLibrary } from './brushes.js'
import { hasParticleMask212Candidate } from './particleMask212.js'

function candidate(){const parent=particle134();parent.version=212;parent.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:1}};return parent}
describe('Particle Wash + independent mask candidate',()=>{
 it('validates a complete 212 library and rejects an orphan or changed child',()=>{
  const root=candidate(),library={schemaVersion:1,brushes:[{name:'particle',source:'qa',warnings:[],descriptor:root}],assets:[],skipped:[]}
  expect(isBrushLibrary(library)).toBe(true)
  const tapered=structuredClone(library),child=tapered.brushes[0].descriptor.behavior!.dual!.brush
  delete child.behavior!.rendering!.accumulation;child.behavior!.taper={start:0,end:.2,size:1,opacity:1,pressure:false}
  expect(isBrushLibrary(tapered)).toBe(true)
  const orphan=structuredClone(library);orphan.brushes[0].descriptor.behavior!.dual=undefined
  expect(isBrushLibrary(orphan)).toBe(false)
  const invalid=structuredClone(library);invalid.brushes[0].descriptor.behavior!.dual!.brush.opacity=2
  expect(isBrushLibrary(invalid)).toBe(false)
 })
 it('requires canonical recorded source inputs for a candidate',()=>{
  const root=candidate(),dab={x:0,y:0,size:2,pressure:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,opacity:1,t:0,sourceSize:1,sourceScale:1,sourceAngle:0}
  expect(brushRequiresSourceInputs(root)).toBe(true)
  expect(hasBrushSourceInputs(root,[dab])).toBe(true)
  expect(hasBrushSourceInputs(root,[{...dab,sourceSize:undefined}])).toBe(false)
 })
 it('requires a valid independent child and preserves proven Wash root constraints',()=>{
  expect(hasParticleMask212Candidate(candidate())).toBe(true)
  const changes=[(x:ReturnType<typeof candidate>)=>{x.version=134},(x:ReturnType<typeof candidate>)=>{x.behavior!.timing={version:1,rate:20,ignoreDistanceSpacing:false}},(x:ReturnType<typeof candidate>)=>{x.behavior!.dual!.sampling='inline'},(x:ReturnType<typeof candidate>)=>{x.behavior!.dual!.sizePolicy!.diameter=0},(x:ReturnType<typeof candidate>)=>{x.behavior!.dual!.brush.version=189},(x:ReturnType<typeof candidate>)=>{x.behavior!.rendering!.accumulation='directOver'},(x:ReturnType<typeof candidate>)=>{x.particle!.count=501}]
  for(const change of changes){const bad=candidate();change(bad);expect(hasParticleMask212Candidate(bad)).toBe(false)}
  const gradient=candidate()
  ;(gradient.behavior!.dual!.brush.tip as unknown as Record<string,unknown>).color={gradient:{}}
  expect(hasParticleMask212Candidate(gradient)).toBe(false)
  const tapered=candidate()
  delete tapered.behavior!.dual!.brush.behavior!.rendering!.accumulation
  tapered.behavior!.dual!.brush.behavior!.taper={start:0,end:.2,size:1,opacity:1,pressure:false}
  expect(hasParticleMask212Candidate(tapered)).toBe(true)
  tapered.behavior!.dual!.brush.behavior!.taper!.end=-1
  expect(hasParticleMask212Candidate(tapered)).toBe(false)
 })
})
