import {expect,it} from 'vitest'
import {hasImageStampErase262Scope} from './brushImageStampErase262'

it('limits image stamp erase to a root RGBA descriptor without extra engines or timing',()=>{
 const asset='asset:'+'a'.repeat(64),d={version:262,model:'stamp',paperInteraction:0,tip:{kind:'bitmap',mask:asset,color:{planes:[asset,asset,asset]}},behavior:{version:2,erase:true,rendering:{mode:'buildUp',accumulation:'directOver',blendMode:'normal'}}}
 expect(hasImageStampErase262Scope(d)).toBe(true)
 expect(hasImageStampErase262Scope({...d,texture:{}})).toBe(false)
 expect(hasImageStampErase262Scope({...d,behavior:{...d.behavior,erase:false}})).toBe(false)
 expect(hasImageStampErase262Scope({...d,behavior:{...d.behavior,timing:{}}})).toBe(false)
 expect(hasImageStampErase262Scope({...d,tip:{...d.tip,animation:{}}})).toBe(false)
})
