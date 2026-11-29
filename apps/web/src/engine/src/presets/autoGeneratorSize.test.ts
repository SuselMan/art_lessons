import {expect,it} from 'vitest'
import type {BrushDescriptor,Dab} from '@grafetto/shared'
import {recordedAutoGeneratorDiameter,autoGeneratorCoverage} from './autoGeneratorSize'
import {beginBrushBehavior,behaviorStampsForDab} from './brushBehavior'
import {secondaryBrushDabs} from './brushBehavior'
import {advanceWashOpacity} from './brushWash'
import {childSize187} from '../../../../../../packages/shared/src/childAbsoluteSize187.testFixture'
it('keeps resource zero but derives a master-sized child after resize',()=>{
 const child={tip:{generatorSize:{version:1,authoredDiameter:0}}}
 const root={behavior:{dual:{brush:child,sizePolicy:{kind:'resource',diameter:.01}}}} as unknown as BrushDescriptor
 const d={generatorDiameter:20} as Dab
 expect(recordedAutoGeneratorDiameter(root,d,'root')).toBe(20)
 expect(recordedAutoGeneratorDiameter(root,d,'child')).toBe(0)
 root.behavior!.dual!.sizePolicy={kind:'master260',coefficient:2,maxDiameter:3000}
 expect(recordedAutoGeneratorDiameter(root,d,'child')).toBe(40)
 expect(recordedAutoGeneratorDiameter(root,{...d,generatorDiameter:0},'child')).toBe(0)
 expect(autoGeneratorCoverage(recordedAutoGeneratorDiameter(root,{...d,generatorDiameter:0},'child'))).toBe(0)
 expect(autoGeneratorCoverage(recordedAutoGeneratorDiameter(root,d,'child'))).toBe(1)
 root.behavior!.dual!.sizePolicy=undefined
 root.behavior!.dual!.brush.tip.generatorSize={version:1,authoredDiameter:0,masterCoefficient:2,maxDiameter:3000}
 expect(recordedAutoGeneratorDiameter(root,d,'child')).toBe(40)
 expect(()=>recordedAutoGeneratorDiameter(root,{} as Dab,'child')).toThrow('Missing recorded')
})
it('WIP retains behavior state across zero then resized requests',()=>{
 const brush={id:'imported-aaaaaaaaaaaaaaaaaaaaaaaa',version:27,model:'stamp',category:'paint',flow:1,flowPer:'stamp',paperInteraction:0,opacity:1,pressureSmoothingPx:0,spacing:.1,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],tip:{kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed',generatorSize:{version:1,authoredDiameter:0}},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}} as unknown as BrushDescriptor
 const dab={x:0,y:0,size:0,generatorDiameter:0,pressure:1,tiltX:0,tiltY:0,aspectRatio:1,angle:0,opacity:1,t:0} as Dab
 const state=beginBrushBehavior(dab)
 const empty=behaviorStampsForDab(brush,dab,state,[1,0,0])
 expect(empty).toHaveLength(1)
 const wash={average:0,maximum:0}
 advanceWashOpacity(wash,.6*empty[0].opacityScale)
 expect(wash.average).toBeCloseTo(.6)
 expect(state.previous?.generatorDiameter).toBe(0)
 const resized={...dab,x:1,size:4,generatorDiameter:4}
 const visible=behaviorStampsForDab(brush,resized,state,[1,0,0])
 expect(visible).toHaveLength(1)
 advanceWashOpacity(wash,.2*visible[0].opacityScale)
 expect(wash.average).toBeCloseTo(.56)
 expect(state.previous?.generatorDiameter).toBe(4)
})
it('WIP applies legacy master coefficient once while carrying child effective diameter',()=>{
 const root=childSize187(),child=root.behavior!.dual!.brush
 root.version=child.version=27
 delete root.behavior!.strokeInput;delete child.behavior!.strokeInput;delete child.behavior!.modulations
 child.sizeByPressure=[[0,2],[1,2]]
 child.tip.generatorSize={version:1,authoredDiameter:0,masterCoefficient:2,maxDiameter:3000}
 const dab={x:0,y:0,size:20,generatorDiameter:20,pressure:1,tiltX:0,tiltY:0,aspectRatio:1,angle:0,opacity:1,t:0} as Dab
 const resized=secondaryBrushDabs(root,child,[dab],{remaining:0})[0]
 expect(resized.generatorDiameter).toBe(40);expect(resized.size).toBe(40)
 const capped=secondaryBrushDabs(root,child,[{...dab,size:2000,generatorDiameter:2000}],{remaining:0})[0]
 expect(capped.generatorDiameter).toBe(3000);expect(capped.size).toBe(3000)
 const empty=secondaryBrushDabs(root,child,[{...dab,size:0,generatorDiameter:0}],{remaining:0})[0]
 expect(empty.generatorDiameter).toBe(0);expect(empty.size).toBe(0)
})
it('WIP keeps the parent generator channel out of an ordinary child',()=>{
 const root=childSize187(),child=root.behavior!.dual!.brush
 root.tip.generatorSize={version:1,authoredDiameter:0}
 const dab={x:0,y:0,size:0,generatorDiameter:0,generatorSourceScale:.001,sourceSize:1,sourceScale:Math.fround(.001),sourceAngle:0,pressure:1,tiltX:0,tiltY:0,aspectRatio:1,angle:0,opacity:1,t:0} as Dab
 const [out]=secondaryBrushDabs(root,child,[dab],{remaining:0})
 expect(out.generatorDiameter).toBeUndefined();expect(out.generatorSourceScale).toBeUndefined()
})
