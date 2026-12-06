import {expect,it} from 'vitest'
import {isBrushLibrary} from './brushes'
import {library133,mask133} from './sprayWash133.testFixture'
const make=()=>{const l=library133(),d=l.brushes[0].descriptor;delete d.spray;d.version=230;d.tip={kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed'};d.behavior={version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'},dynamics:{brightness:{control:'pressure',minimum:0,jitter:0,strength:-.5}}};return l}
it('admits closed pressure Darken and rejects unrelated or nested policies',()=>{
 const l=make();expect(isBrushLibrary(l)).toBe(true);l.brushes[0].descriptor.behavior!.dynamics!.brightness!.control='off';expect(isBrushLibrary(l)).toBe(true)
 for(const mutate of [(d:any)=>d.behavior.dynamics.brightness.control='pressureIn',(d:any)=>d.behavior.dynamics.brightness.strength=1,(d:any)=>d.texture={},(d:any)=>d.behavior.colorAdjustment={},(d:any)=>delete d.behavior.dynamics.brightness]){const x=make();mutate(x.brushes[0].descriptor);expect(isBrushLibrary(x)).toBe(false)}
})

it('accepts bounded alpha bitmap and retained integer sampling, not colour materials',()=>{
 const l=make(),d=l.brushes[0].descriptor;d.tip={kind:'bitmap',mask:mask133,hardness:1,aspect:1,angle:0,rotation:'fixed',imageSampling:{kind:'integer-pyramid',signal:'inverse-gray',sourceRect:{x:0,y:0,width:4,height:4}}}
 expect(isBrushLibrary(l)).toBe(true);d.tip.imageSampling!.sourceRect.width=5;expect(isBrushLibrary(l)).toBe(false)
})

it('admits speed-driven Darken within the closed Pixel230 scope',()=>{const l=make();l.brushes[0].descriptor.behavior!.dynamics!.brightness!.control='speed';expect(isBrushLibrary(l)).toBe(true)})

it('admits distance with its required period',()=>{const l=make(),c=l.brushes[0].descriptor.behavior!.dynamics!.brightness!;c.control='distance';c.period=10;c.periodic=false;expect(isBrushLibrary(l)).toBe(true);delete c.period;expect(isBrushLibrary(l)).toBe(false)})
