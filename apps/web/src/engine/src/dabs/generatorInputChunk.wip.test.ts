import {expect,it} from 'vitest'
import {generatorInputChunk264} from './generatorInputChunk.wip'
import type {StrokeOperation} from '@grafetto/shared'
import type {GeneratorInput264} from '../../../../../../packages/shared/src/generatorInputOperations.wip'
const base={id:'old',type:'stroke',strokeId:'gesture',tool:'digitalBrush',userId:'u',layerId:'l',preset:'brush:x',color:[0,0,0],timestamp:0,dabs:[],strokeEnd:true} as StrokeOperation
const event:GeneratorInput264={kind:'start',x:0,y:0,pressure:1,tiltX:0,tiltY:0,baseSize:1,speed:0,time:0}
it('builds ordered operation-only chunks and retains input boundaries',()=>{
 const first=generatorInputChunk264(base,{version:1,operations:[event]},'initial','first')
 expect(first.operation.dabs).toBeUndefined();expect(first.operation.strokeEnd).toBeUndefined()
 const last=generatorInputChunk264(base,{version:1,operations:[{...event,kind:'end'}]},first.state,'last')
 expect(last.operation.strokeEnd).toBe(true);expect(last.operation.strokeId).toBe('gesture')
 expect(()=>generatorInputChunk264(base,{version:1,operations:[event]},first.state,'bad')).toThrow()
})
it('retains the latched sampler settings on the start chunk only',()=>{
 const sampler={cameraAngle:1,nibAngle:2,initialDirection:3,opacity:.7,initialSize:5,nibAnchor:'canvas' as const,tiltResponse:'linear' as const}
 const first=generatorInputChunk264(base,{version:1,operations:[event],sampler},'initial','first')
 sampler.cameraAngle=9
 expect(first.operation.generatorInput264?.sampler?.cameraAngle).toBe(1)
 expect(()=>generatorInputChunk264(base,{version:1,operations:[{...event,kind:'move'}],sampler},'active','bad')).toThrow()
})
