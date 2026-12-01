import {expect,it} from 'vitest'
import {isBrushLibrary} from './brushes'
import {library133,mask133} from './sprayWash133.testFixture'
function make(){const l=library133(),d=l.brushes[0].descriptor;delete d.spray;d.version=231;d.tip={kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed'};d.behavior={version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'},modulations:{size:[{control:'pressureIn',minimum:0,jitter:0}]}};return l}
it('requires closed root231 for new gesture pressure history',()=>{const l=make();expect(isBrushLibrary(l)).toBe(true);l.brushes[0].descriptor.version=27;expect(isBrushLibrary(l)).toBe(false);const bad=make();bad.brushes[0].descriptor.behavior!.modulations!.grainDepth=[{control:'pressureIn',minimum:0,jitter:0}];expect(isBrushLibrary(bad)).toBe(false)})

it('admits static alpha bitmap with bounded source sampling and preserves unrelated guards',()=>{
 const l=make(),d=l.brushes[0].descriptor;d.tip={kind:'bitmap',mask:mask133,hardness:1,aspect:1,angle:0,rotation:'fixed',imageSampling:{kind:'integer-pyramid',signal:'inverse-gray',sourceRect:{x:0,y:0,width:4,height:4}}}
 expect(isBrushLibrary(l)).toBe(true);d.tip.imageSampling!.sourceRect.width=5;expect(isBrushLibrary(l)).toBe(false)
})

it('admits ordinary alpha texture only when its strength uses PressureIn',()=>{
 const l=make(),d=l.brushes[0].descriptor
 d.texture={id:mask133,strength:.5,periodPx:4,patternSize:{width:4,height:4},application:{mode:'multiply',soft:false},offset:{x:0,y:0,randomX:false,randomY:false}}
 d.behavior!.modulations!.grainDepth=[{control:'pressureIn',minimum:0,jitter:0}]
 expect(isBrushLibrary(l)).toBe(true)
 for(const mode of ['darken','overlay','colorDodge','hardMixSofterPhotoshop']){d.texture.application!.mode=mode;expect(isBrushLibrary(l)).toBe(true)}
 d.texture.application!.mode='height';expect(isBrushLibrary(l)).toBe(false)
})

it('admits pressure-in inside a native HSV combination only',()=>{
 const l=make(),d=l.brushes[0].descriptor,b=d.behavior!;delete b.modulations
 b.colorAdjustment={value:{control:'off',minimum:0,jitter:0,combine:{mode:'product',scaling:[{control:'pressureIn',minimum:0,jitter:0}],additive:[],constant:.5,policy:'native-hsv-strength-v1'}}}
 expect(isBrushLibrary(l)).toBe(true)
 b.colorAdjustment.value!.combine!.policy='native-hue-v1';expect(isBrushLibrary(l)).toBe(false)
})
