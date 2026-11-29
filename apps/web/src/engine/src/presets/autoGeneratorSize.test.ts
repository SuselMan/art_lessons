import {expect,it} from 'vitest'
import type {BrushDescriptor,Dab} from '@grafetto/shared'
import {recordedAutoGeneratorDiameter,autoGeneratorCoverage} from './autoGeneratorSize'
import {beginBrushBehavior,behaviorStampsForDab} from './brushBehavior'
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
 expect(()=>recordedAutoGeneratorDiameter(root,{} as Dab,'child')).toThrow('Missing recorded')
})
it('WIP retains behavior state across zero then resized requests',()=>{
 const brush={id:'imported-aaaaaaaaaaaaaaaaaaaaaaaa',version:27,model:'stamp',category:'paint',flow:1,flowPer:'stamp',paperInteraction:0,opacity:1,pressureSmoothingPx:0,spacing:.1,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],tip:{kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed',generatorSize:{version:1,authoredDiameter:0}},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}} as unknown as BrushDescriptor
 const dab={x:0,y:0,size:0,generatorDiameter:0,pressure:1,tiltX:0,tiltY:0,aspectRatio:1,angle:0,opacity:1,t:0} as Dab
 const state=beginBrushBehavior(dab)
 behaviorStampsForDab(brush,dab,state,[1,0,0])
 expect(state.previous?.generatorDiameter).toBe(0)
 const resized={...dab,x:1,size:4,generatorDiameter:4}
 behaviorStampsForDab(brush,resized,state,[1,0,0])
 expect(state.previous?.generatorDiameter).toBe(4)
})
