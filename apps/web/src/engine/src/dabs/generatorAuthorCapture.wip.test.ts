import {expect,it} from 'vitest'
import {GeneratorAuthorCapture264} from './generatorAuthorCapture.wip'
import type {GeneratorInput264} from '../../../../../../packages/shared/src/generatorInputOperations.wip'
it('preserves all input boundaries when the buffer splits and snapshots are isolated',()=>{
 const capture=new GeneratorAuthorCapture264()
 const event:GeneratorInput264={kind:'move',x:0,y:0,pressure:1,tiltX:0,tiltY:0,baseSize:1,speed:0,time:0}
 for(let i=0;i<1025;i++)capture.append({...event,x:i})
 const batches=capture.snapshot()
 expect(batches.map(b=>b.operations.length)).toEqual([1024,1])
 expect(batches.flatMap(b=>b.operations).map(e=>e.x)).toEqual(Array.from({length:1025},(_,i)=>i))
 batches[0].operations[0].x=-1
 expect(capture.snapshot()[0].operations[0].x).toBe(0)
})
