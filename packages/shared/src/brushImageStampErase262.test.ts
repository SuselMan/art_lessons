import {expect,it} from 'vitest'
import {hasImageStampErase262Scope} from './brushImageStampErase262'
import privateKpp from './brushImageStampErase262.fixture.json'
import gpuFixture from '../../../e2e/fixtures/imageStampErase262.json'
import {isBrushLibrary} from './brushes'

it('limits image stamp erase to a root RGBA descriptor without extra engines or timing',()=>{
 const asset='asset:'+'a'.repeat(64),d={id:'imported-'+ 'f'.repeat(24),version:262,model:'stamp',category:'paint',paperInteraction:0,spacing:.1,flow:1,flowPer:'stamp',opacity:1,pressureSmoothingPx:0,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],tip:{kind:'bitmap',mask:asset,hardness:1,aspect:1,angle:0,rotation:'fixed',color:{planes:[asset,asset,asset]}},behavior:{version:2,erase:true,rendering:{mode:'buildUp',accumulation:'directOver',blendMode:'normal',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
 expect(hasImageStampErase262Scope(d)).toBe(true)
 expect(hasImageStampErase262Scope({...d,texture:{}})).toBe(false)
 expect(hasImageStampErase262Scope({...d,id:'forged'})).toBe(false)
 expect(hasImageStampErase262Scope({...d,sizeByPressure:[[0,Number.NaN],[1,1]]})).toBe(false)
 expect(hasImageStampErase262Scope({...d,tip:{...d.tip,maskBounds:{x:.9,y:0,width:.2,height:1}}})).toBe(false)
 expect(hasImageStampErase262Scope({...d,behavior:{...d.behavior,rendering:{...d.behavior.rendering,extra:true}}})).toBe(false)
 expect(hasImageStampErase262Scope({...d,behavior:{...d.behavior,rendering:{...d.behavior.rendering,pixelComposite:'greater'}}})).toBe(false)
 expect(hasImageStampErase262Scope({...d,behavior:{...d.behavior,erase:false}})).toBe(false)
 expect(hasImageStampErase262Scope({...d,behavior:{...d.behavior,timing:{}}})).toBe(false)
 expect(hasImageStampErase262Scope({...d,tip:{...d.tip,animation:{}}})).toBe(false)
})

it('accepts the actual private KPP descriptor under direct scope checks',()=>{expect(hasImageStampErase262Scope(privateKpp)).toBe(true)})

it('rejects malformed optional behavior consistently with the private importer',()=>{
 for(const behavior of [
  {...privateKpp.behavior,speedInput:null},
  {...privateKpp.behavior,spacing:null},
  {...privateKpp.behavior,spacing:{mode:'diameter',coefficient:.1,axisScale:{x:0,y:1}}},
  {...privateKpp.behavior,rendering:{...privateKpp.behavior.rendering,burntEdgesMode:'screen'}},
 ]) expect(hasImageStampErase262Scope({...privateKpp,behavior})).toBe(false)
 expect(hasImageStampErase262Scope({...privateKpp,paperInteraction:false})).toBe(false)
})

it('admits the bounded KPP library and rejects a forged alpha mask',()=>{
 expect(isBrushLibrary(gpuFixture.library)).toBe(true)
 const forged=structuredClone(gpuFixture.library);forged.brushes[0].descriptor.tip.mask='asset:'+'f'.repeat(64)
 expect(isBrushLibrary(forged)).toBe(false)
 const sizes=structuredClone(gpuFixture.library);const plane=sizes.brushes[0].descriptor.tip.color.planes[0];const asset=sizes.assets.find(x=>x.id===plane)!;asset.size=4
 expect(isBrushLibrary(sizes)).toBe(false)
})
