import {expect,it} from "vitest"
import {isBrushLibrary} from "./brushes"
import {library133} from "./sprayWash133.testFixture"
const make=()=>{const l=library133(),d=l.brushes[0].descriptor;delete d.spray;d.version=290;d.tip={kind:"round",hardness:1,aspect:1,angle:0,rotation:"fixed"};d.behavior={version:2,rendering:{mode:"buildUp",blendMode:"normal",accumulation:"directOver",wetEdges:0,burntEdges:0,burntEdgesMode:"multiply"},colorSource:{version:1,kind:"uniformRandom"}};return l}
it("admits closed root Pixel uniform random color source",()=>{
 expect(isBrushLibrary(make())).toBe(true)
 const wash=make();wash.brushes[0].descriptor.behavior!.rendering!.accumulation="alphaDarken";expect(isBrushLibrary(wash)).toBe(true)
})
it("rejects other kinds, versions and color policies applied after selectColor",()=>{
 for(const mutate of [(d:any)=>d.behavior.colorSource.kind="totalRandom",(d:any)=>d.behavior.colorSource.extra=1,(d:any)=>d.version=27,(d:any)=>{delete d.behavior.colorSource},(d:any)=>d.behavior.colorAdjustment={},(d:any)=>d.behavior.dynamics={brightness:{control:"off",minimum:0,jitter:0,strength:-.5}},(d:any)=>d.behavior.modulations={hue:[]},(d:any)=>d.behavior.erase=true,(d:any)=>d.texture={},(d:any)=>d.tip.color="asset:"+"a".repeat(64),(d:any)=>d.behavior.rendering.blendMode="multiply"]){const x=make();mutate(x.brushes[0].descriptor);expect(isBrushLibrary(x)).toBe(false)}
})
