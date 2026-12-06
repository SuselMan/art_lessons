import{it,expect}from'vitest'
import{isBrushLibrary,isEqualOriginalRgbaGih121,isOriginalRgbaGih119,hasBrushSourceInputs,type BrushLibrary,type BrushDescriptor}from'./brushes.js'
import{brush121,dab121,assets121}from'./gihEqualRgba121.testFixture.js'
import{brush119,assets119}from'./gihOriginalRgba119.testFixture.js'
function library(d=brush121()):BrushLibrary{return{schemaVersion:1,assets:structuredClone(assets121),skipped:[],brushes:[{name:'Own121',source:'own.kpp',warnings:[],descriptor:d}]}}
it('equal121 admits existing sensor policies with immutable originalRGB;119 equal stays rejected and119/118 histories preserved',()=>{for(const mode of['xtilt','ytilt','angular','dimensions']as const){const b=brush121(mode);expect(isEqualOriginalRgbaGih121(b)).toBe(true);expect(isOriginalRgbaGih119(b)).toBe(false);expect(isBrushLibrary(library(b))).toBe(true)}for(const version of[119,120]){const b=brush121();b.version=version;expect(isBrushLibrary(library(b))).toBe(false)}const old=brush119();expect(isBrushLibrary({...library(),assets:assets119,brushes:[{...library().brushes[0],descriptor:old}]})).toBe(true);old.version=118;delete old.tip.color;expect(isBrushLibrary({...library(),assets:assets119,brushes:[{...library().brushes[0],descriptor:old}]})).toBe(true)})
it('equal121 rejects root tuple, RGB/alpha side/count, malformed refs, policy, child and extras',()=>{
 const changes:Array<(d:BrushDescriptor)=>void>=[d=>{d.tip.animation!.frames[0]=assets121[1].id},d=>{if(d.tip.color&&'planes'in d.tip.color)d.tip.color.frames!.pop()},d=>{if(d.tip.color&&'planes'in d.tip.color)Reflect.set(d.tip.color.frames![1],0,'bad')},d=>{if(d.tip.color&&'planes'in d.tip.color)d.tip.color.planes=[...d.tip.color.frames![1]]},d=>{d.tip.animation!.roundingPolicy=undefined},d=>{d.tip.animation!.rank=1},d=>{d.behavior!.dual={brush:brush121(),blendMode:'normal'}},d=>{Reflect.set(d,'texture',{})},d=>{Reflect.set(d,'clone',null)},d=>{d.behavior!.erase=true},d=>{Reflect.set(d.behavior!,'timing',{})},d=>{Reflect.set(d.tip,'imageSampling',{})},d=>{Reflect.set(d.tip,'material',{})}]
 for(const change of changes){const d=brush121();change(d);expect(isBrushLibrary(library(d))).toBe(false)}const side=library();side.assets[5].size=8;expect(isBrushLibrary(side)).toBe(false);const alpha=library();alpha.assets[1].size=8;expect(isBrushLibrary(alpha)).toBe(false)
 const parent=brush121();delete parent.tip.animation;delete parent.tip.color;parent.tip={kind:'round',angle:0,aspect:1,hardness:1,rotation:'fixed'};parent.behavior!.dual={brush:brush121(),blendMode:'normal'};expect(isBrushLibrary(library(parent))).toBe(false)
})
it('equal121 uses captured ordinary channels with safe canonical overshoot, no palette/source fallback',()=>{const d=brush121();expect(hasBrushSourceInputs(d,[{...dab121,tiltX:101.52}])).toBe(true);for(const tiltX of[NaN,Infinity,1e30])expect(hasBrushSourceInputs(d,[{...dab121,tiltX}])).toBe(false);const missing={...dab121};Reflect.deleteProperty(missing,'tiltX');expect(hasBrushSourceInputs(d,[missing])).toBe(false);expect(hasBrushSourceInputs(d,[],missing)).toBe(false)})
it('bounds rank-one RGBA inventories by actual EOF frames independently of tensor size',()=>{
 const brush=brush121('dimensions')
 const animation=brush.tip.animation!
 animation.dimensions=[{mode:'pressure',rank:32},{mode:'constant',rank:1},{mode:'xtilt',rank:32}]
 expect(isBrushLibrary(library(brush))).toBe(true)
 animation.dimensions=[{mode:'pressure',rank:2},{mode:'xtilt',rank:1}]
 expect(isBrushLibrary(library(brush))).toBe(true) // 3 cells: native integer strides are both 1
 animation.dimensions.reverse()
 expect(isBrushLibrary(library(brush))).toBe(false)
})
it('admits121 angular with the stroke-origin cursor and rejects unknown cursors',()=>{for(const [policy,ok] of [['first-request-v1',true],['stroke-origin-v1',true],['other-v1',false]]as const){const b=brush121('angular');(b.tip.animation as {cursorPolicy?:string}).cursorPolicy=policy;expect(isEqualOriginalRgbaGih121(b)).toBe(ok);expect(isBrushLibrary(library(b))).toBe(ok)}})
