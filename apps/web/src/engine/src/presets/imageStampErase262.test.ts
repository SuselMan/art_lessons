import {expect,it} from 'vitest'
import type {BrushDescriptor} from '@grafetto/shared'
import {imageStampErase262Binding} from './imageStampErase262'

it('binds immutable descriptor and active erase before creating gesture state',()=>{
 const asset='asset:'+'a'.repeat(64),raw={version:262,model:'stamp',paperInteraction:0,tip:{kind:'bitmap',mask:asset,color:{planes:[asset,asset,asset]}},behavior:{version:2,erase:true,rendering:{mode:'buildUp',accumulation:'directOver',blendMode:'normal'}}}
 const brush=raw as unknown as BrushDescriptor,signature=imageStampErase262Binding(brush,true)
 expect(imageStampErase262Binding(brush,true,signature)).toBe(signature)
 expect(()=>imageStampErase262Binding(brush,false,signature)).toThrow()
 raw.tip.color.planes[0]='asset:'+'b'.repeat(64)
 expect(()=>imageStampErase262Binding(brush,true,signature)).toThrow('changed')
})
