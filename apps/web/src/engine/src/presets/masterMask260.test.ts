import {expect,it} from 'vitest'
import {masterMask260Diameter} from './masterMask260'
import {hasIndependentMask190Scope,hasValidRecordedPenOperation,packDabs} from '@grafetto/shared'
import {secondaryBrushDabs} from './brushBehavior'
import {mask190RootExecution} from './independentMask190'
import type {BrushDescriptor} from '@grafetto/shared'

it('limits the final inherited diameter instead of clamping its coefficient',()=>{
 expect(masterMask260Diameter(20,.001,3000)).toBe(.02)
 expect(masterMask260Diameter(20,10,3000)).toBe(200)
 expect(masterMask260Diameter(1000,10,3000)).toBe(3000)
 expect(()=>masterMask260Diameter(20,1,4000)).toThrow()
})

it('requires the captured inputs for a master260 stroke and rejects a partial batch',()=>{
 const dab={x:0,y:0,size:20,sourceSize:20,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5,pressure:1,tiltX:0,tiltY:0,angle:0,aspectRatio:1,opacity:1,t:0}
 const op={type:'stroke',preset:'brush:imported-aaaaaaaaaaaaaaaaaaaaaaaa@260',dabs:[dab]}
 expect(hasValidRecordedPenOperation(op)).toBe(true)
 expect(hasValidRecordedPenOperation({...op,dabsPacked:packDabs([dab]),dabs:undefined})).toBe(true)
 expect(hasValidRecordedPenOperation({...op,dabs:[dab,{...dab,sourceSize:undefined}]})).toBe(false)
})

it('admits only the bounded whole prototype and refuses legacy reuse of the policy',()=>{
 const tip={kind:'procedural',aspect:1,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'ellipse'}}
 const rendering={mode:'buildUp',blendMode:'normal',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}
 const child={version:260,model:'stamp',tip,paperInteraction:0,sizeByPressure:[[0,0],[1,1]],behavior:{version:2,rendering:{...rendering,accumulation:'directOver'}}}
 const root={version:260,model:'stamp',tip,sizeByPressure:[[0,0],[1,1]],behavior:{version:2,rendering:{...rendering,accumulation:'alphaDarken'},dual:{brush:child,blendMode:'multiply',sampling:'independent',sizePolicy:{kind:'master260',coefficient:.001,maxDiameter:3000}}}}
 expect(hasIndependentMask190Scope(root)).toBe(true)
 expect(hasIndependentMask190Scope({...root,version:190})).toBe(false)
 expect(hasIndependentMask190Scope({...root,behavior:{...root.behavior,dual:{...root.behavior.dual,sizePolicy:{...root.behavior.dual.sizePolicy,maxDiameter:3001}}}})).toBe(false)
 expect(()=>secondaryBrushDabs(root as unknown as BrushDescriptor,child as unknown as BrushDescriptor,[],{remaining:0})).toThrow('not active')
 expect(()=>mask190RootExecution(root as unknown as BrushDescriptor)).toThrow('not active')
})
