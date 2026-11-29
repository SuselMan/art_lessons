import {expect,it} from 'vitest'
import type {BrushDescriptor,Dab} from '@grafetto/shared'
import {recordedAutoGeneratorDiameter,autoGeneratorCoverage} from './autoGeneratorSize'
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
