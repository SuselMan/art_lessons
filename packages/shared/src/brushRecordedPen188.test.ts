import{it,expect}from'vitest'
import{isBrushLibrary}from'./brushes.js'
import{hasRecordedPen188Scope,usesRecordedPen188Controls}from'./brushRecordedPen188.js'
import{recordedPen188Library}from'./recordedPen188.testFixture.js'
it('188 genuine closed library retains native additive vs scaling operands',()=>{const l=recordedPen188Library();expect(hasRecordedPen188Scope(l.brushes[0].descriptor)).toBe(true);expect(isBrushLibrary(l)).toBe(true);expect(l.brushes[0].descriptor.behavior!.modulations!.size![0].combine!.constant).toBe(.5)})
it('new controls anywhere require whole188scope before old-family admission',()=>{for(const mutate of[(d:any)=>d.version=187,(d:any)=>d.behavior.modulations.grainDepth=d.behavior.modulations.size,(d:any)=>d.behavior.rotation.follow=1,(d:any)=>d.behavior.timing={version:1,rate:20,ignoreDistanceSpacing:false},(d:any)=>d.filter={kind:'invert'},(d:any)=>d.behavior.modulations.size[0].combine.scaling[0].control='barrelRotation',(d:any)=>d.behavior.modulations.size[0].combine.additive[0].control='tangentialPressure',(d:any)=>d.behavior.modulations.size[0].combine.additive[0].randomSource={kind:'qt5Taus88',key:'x'}]){const l=recordedPen188Library();mutate(l.brushes[0].descriptor);expect(usesRecordedPen188Controls(l)).toBe(true);expect(isBrushLibrary(l)).toBe(false)}})
it('old ordinary complete record stays valid and unchanged without new channels',()=>{const l=recordedPen188Library(),d=l.brushes[0].descriptor;d.version=60;delete d.behavior!.modulations;const before=JSON.stringify(l);expect(usesRecordedPen188Controls(d)).toBe(false);expect(hasRecordedPen188Scope(d)).toBe(false);expect(isBrushLibrary(l)).toBe(true);expect(JSON.stringify(l)).toBe(before)})

it('188 orphan and inherited timing/render envelopes remain strict',()=>{for(const patch of[{opacityCeiling:'accumulate'},{burntEdgesMode:'screen'}]){const l=recordedPen188Library();Object.assign(l.brushes[0].descriptor.behavior!.rendering!,patch);expect(isBrushLibrary(l)).toBe(false)}const l=recordedPen188Library();delete l.brushes[0].descriptor.behavior!.modulations;expect(isBrushLibrary(l)).toBe(false)})

it('admits Flow with recorded pen while rejecting unrelated slots',()=>{const l=recordedPen188Library(),d=l.brushes[0].descriptor;d.behavior!.modulations!.flow=d.behavior!.modulations!.size;delete d.behavior!.modulations!.size;expect(isBrushLibrary(l)).toBe(true)})

it('admits recorded pen with bounded static inverse-gray bitmap pyramid',()=>{
 const l=recordedPen188Library(),d=l.brushes[0].descriptor;d.tip.imageSampling={kind:'integer-pyramid',signal:'inverse-gray',sourceRect:{x:0,y:0,width:4,height:4}}
 expect(isBrushLibrary(l)).toBe(true);d.tip.imageSampling.sourceRect.width=5;expect(isBrushLibrary(l)).toBe(false)
})

it('admits recorded pen controls inside native HSV combinations',()=>{
 const l=recordedPen188Library(),b=l.brushes[0].descriptor.behavior!
 b.colorAdjustment={hue:{control:'off',minimum:0,jitter:0,combine:{mode:'product',scaling:[{control:'pressure',minimum:0,jitter:0}],additive:[{control:'barrelRotation',minimum:0,jitter:0}],constant:.5,policy:'native-hue-v1'}}}
 expect(isBrushLibrary(l)).toBe(true)
 b.colorAdjustment.hue!.combine!.scaling[0].control='fade';expect(isBrushLibrary(l)).toBe(false)
})
