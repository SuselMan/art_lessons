import {expect,it} from 'vitest'
import type {BrushDescriptor} from '@grafetto/shared'
import {imageStampErase262Binding} from './imageStampErase262'

it('binds immutable descriptor and active erase before creating gesture state',()=>{
 const asset='asset:'+'a'.repeat(64),raw={id:'imported-'+ 'f'.repeat(24),version:262,model:'stamp',category:'paint',paperInteraction:0,spacing:.1,flow:1,flowPer:'stamp',opacity:1,pressureSmoothingPx:0,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],tip:{kind:'bitmap',mask:asset,hardness:1,aspect:1,angle:0,rotation:'fixed',color:{planes:[asset,asset,asset]}},behavior:{version:2,erase:true,rendering:{mode:'buildUp',accumulation:'directOver',blendMode:'normal',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
 const brush=raw as unknown as BrushDescriptor,signature=imageStampErase262Binding(brush,true)
 expect(imageStampErase262Binding(brush,true,signature)).toBe(signature)
 expect(()=>imageStampErase262Binding(brush,false,signature)).toThrow()
 raw.tip.color.planes[0]='asset:'+'b'.repeat(64)
 expect(()=>imageStampErase262Binding(brush,true,signature)).toThrow('changed')
})
