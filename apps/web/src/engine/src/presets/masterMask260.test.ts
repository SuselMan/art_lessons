import {expect,it} from 'vitest'
import {masterMask260Diameter} from './masterMask260'
import {isBrushLibrary,hasIndependentMask190Scope,hasValidRecordedPenOperation,packDabs,unpackDabs} from '@grafetto/shared'
import {brushPreparationPlan} from '../dabs/BrushPreparation'
import {DabSystem} from '../dabs/DabSystem'
import {secondaryBrushDabs} from './brushBehavior'
import {mask190RootExecution,mask190ChildExecution} from './independentMask190'
import library from './masterMask260.fixture.json'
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
 const child={id:'child',version:260,model:'stamp',tip,paperInteraction:0,flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],sizeByPressure:[[0,0],[1,1]],behavior:{version:2,rendering:{...rendering,accumulation:'directOver'}}}
 const root={id:'root',version:260,model:'stamp',tip,sizeByPressure:[[0,0],[1,1]],behavior:{version:2,rendering:{...rendering,accumulation:'alphaDarken'},dual:{brush:child,blendMode:'multiply',sampling:'independent',sizePolicy:{kind:'master260',coefficient:.001,maxDiameter:3000}}}}
 expect(hasIndependentMask190Scope(root)).toBe(true)
 expect(()=>brushPreparationPlan(root as unknown as BrushDescriptor,true)).toThrow('erase override')
 expect(()=>brushPreparationPlan(root as unknown as BrushDescriptor,false)).not.toThrow()
 const legacy={...root,version:190,behavior:{...root.behavior,dual:{...root.behavior.dual,brush:{...child,version:190},sizePolicy:undefined}}}
 expect(brushPreparationPlan(root as unknown as BrushDescriptor,false)).toEqual(brushPreparationPlan(legacy as unknown as BrushDescriptor,false))
 expect(hasIndependentMask190Scope({...root,version:190})).toBe(false)
 expect(hasIndependentMask190Scope({...root,behavior:{...root.behavior,dual:{...root.behavior.dual,sizePolicy:{...root.behavior.dual.sizePolicy,maxDiameter:3001}}}})).toBe(false)
 expect(()=>mask190RootExecution(root as unknown as BrushDescriptor)).toThrow('not active')
})

// Enable only with the matching runtime gate removal in the reviewed activation.
it.skip('samples inherited size and rejects partial batches and mutated children',()=>{
 const tip={kind:'procedural',aspect:1,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'ellipse'}}
 const rendering={mode:'buildUp',blendMode:'normal',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}
 const child={id:'child',version:260,model:'stamp',tip,paperInteraction:0,flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],sizeByPressure:[[0,0],[1,1]],behavior:{version:2,rendering:{...rendering,accumulation:'directOver'}}}
 const root={id:'root',version:260,model:'stamp',tip,sizeByPressure:[[0,0],[1,1]],behavior:{version:2,rendering:{...rendering,accumulation:'alphaDarken'},dual:{brush:child,blendMode:'multiply',sampling:'independent',sizePolicy:{kind:'master260',coefficient:.001,maxDiameter:3000}}}}
 const rootBrush=root as unknown as BrushDescriptor,childBrush=child as unknown as BrushDescriptor
 const execution=mask190ChildExecution(rootBrush,mask190RootExecution(rootBrush))
 const sampler=new DabSystem();sampler.brushExecution=mask190RootExecution(rootBrush);sampler.recordedPen188=rootBrush
 sampler.captureSourceAngle=true;sampler.captureSourceSize=true;sampler.initialDirection=0
 const authored=sampler.startStroke(0,0,.5,0,0,100,0,0,0,{sourceTwist:0,sourceTangentialPressure:.5})
 expect(authored[0].sourceSize).toBe(100)
 expect(sampler.forkForPreview().brushExecution?.maskRole190).toEqual(sampler.brushExecution?.maskRole190)
 const replay=unpackDabs(packDabs(authored))
 expect(replay[0].sourceSize).toBe(authored[0].sourceSize)
 expect(secondaryBrushDabs(rootBrush,childBrush,replay,{remaining:0},true,undefined,execution)[0].size).toBeCloseTo(.05)
 const replayNext={...replay[0],x:1,t:16}
 const single=secondaryBrushDabs(rootBrush,childBrush,[replay[0],replayNext],{remaining:0},true,undefined,execution)
 const splitState={remaining:0}
 const split=[...secondaryBrushDabs(rootBrush,childBrush,[replay[0]],splitState,true,undefined,execution),...secondaryBrushDabs(rootBrush,childBrush,[replayNext],splitState,true,undefined,execution)]
 expect(split).toEqual(single)
 const dab={x:0,y:0,size:10,sourceSize:100,sourceScale:.5,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5,pressure:.5,tiltX:0,tiltY:0,angle:0,aspectRatio:1,opacity:1,t:0}
 const result=secondaryBrushDabs(rootBrush,childBrush,[dab],{remaining:0},true,undefined,execution)
 expect(result[0].size).toBeCloseTo(.05)
 const state={remaining:0}
 expect(()=>secondaryBrushDabs(rootBrush,childBrush,[dab,{...dab,sourceSize:undefined}],state,true,undefined,execution)).toThrow()
 expect(state).toEqual({remaining:0})
 child.behavior.rendering.wetEdges=1
 expect(()=>secondaryBrushDabs(rootBrush,childBrush,[dab],{remaining:0},true,undefined,execution)).toThrow()
})

it('keeps real lowered 260 descriptor out of the public library',()=>{expect(isBrushLibrary(library)).toBe(false)})

// Enable only when the guarded public profile is ready for integration.
it.skip('admits only the complete bounded master mask library',()=>{
 expect(isBrushLibrary(library)).toBe(true)
 const changed=structuredClone(library);changed.brushes[0].descriptor.behavior.dual.sizePolicy.maxDiameter=3001
 expect(isBrushLibrary(changed)).toBe(false)
})
