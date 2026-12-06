import{expect,it}from'vitest'
import{hasPixelAlignment211Scope}from'./brushes.js'
it('restricts alignment metadata to the admitted bitmap GIH scope',()=>{
 const d={version:211,model:'stamp',paperInteraction:0,tip:{kind:'bitmap',aspect:1,rotation:'fixed',alphaThreshold:{value:.47,softness:.6,alignment:{width:1,height:124/180}},animation:{mode:'random',frames:['a','b']}},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'alphaDarken'},dynamics:{angle:{}}}}
 expect(hasPixelAlignment211Scope(d)).toBe(true);expect(hasPixelAlignment211Scope({...d,version:27})).toBe(false);expect(hasPixelAlignment211Scope({...d,scatter:{}})).toBe(false)
})
it('admits static bitmap and procedural tips, texture included',()=>{
 const behavior={version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver'}}
 const bitmap={version:211,model:'stamp',paperInteraction:0,texture:{},tip:{kind:'bitmap',aspect:1,rotation:'fixed',alphaThreshold:{value:.47,softness:0,alignment:{width:1,height:4/6}}},behavior}
 const auto={version:211,model:'stamp',paperInteraction:0,tip:{kind:'procedural',aspect:2,rotation:'fixed',profile:{kind:'standard'},alphaThreshold:{value:.47,softness:0,alignment:{width:1,height:1}}},behavior}
 expect(hasPixelAlignment211Scope(bitmap)).toBe(true);expect(hasPixelAlignment211Scope(auto)).toBe(true);expect(hasPixelAlignment211Scope({...auto,texture:{}})).toBe(true)
 expect(hasPixelAlignment211Scope({...bitmap,tip:{...bitmap.tip,profile:{kind:'standard'}}})).toBe(false)
 expect(hasPixelAlignment211Scope({...auto,tip:{...auto.tip,alphaThreshold:{value:.47,softness:0,alignment:{width:1,height:.5}}}})).toBe(false)
 expect(hasPixelAlignment211Scope({...auto,tip:{...auto.tip,animation:{mode:'random',frames:['a','b']}}})).toBe(false)
 expect(hasPixelAlignment211Scope({...auto,tip:{...auto.tip,autoShape:{}}})).toBe(false)
 expect(hasPixelAlignment211Scope({...auto,behavior:{...behavior,rendering:{...behavior.rendering,accumulation:'max'}}})).toBe(false)
})
