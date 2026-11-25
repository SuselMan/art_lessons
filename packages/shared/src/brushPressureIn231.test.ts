import {expect,it} from 'vitest'
import {isBrushLibrary} from './brushes'
import {library133} from './sprayWash133.testFixture'
function make(){const l=library133(),d=l.brushes[0].descriptor;delete d.spray;d.version=231;d.tip={kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed'};d.behavior={version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'},modulations:{size:[{control:'pressureIn',minimum:0,jitter:0}]}};return l}
it('requires closed root231 for new gesture pressure history',()=>{const l=make();expect(isBrushLibrary(l)).toBe(true);l.brushes[0].descriptor.version=27;expect(isBrushLibrary(l)).toBe(false);const bad=make();bad.brushes[0].descriptor.behavior!.modulations!.grainDepth=[{control:'pressureIn',minimum:0,jitter:0}];expect(isBrushLibrary(bad)).toBe(false)})
