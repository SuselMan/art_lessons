import {expect,it} from 'vitest'
import {GeneratorAuthorCapture264} from './generatorAuthorCapture.wip'
import type {GeneratorInput264} from '../../../../../../packages/shared/src/generatorInputOperations.wip'
it('ends a cancelled gesture after the accepted prefix was durably drained',async()=>{
 const capture=new GeneratorAuthorCapture264({ cameraAngle: 0, nibAngle: 0, initialDirection: 0, opacity: 1, initialSize: 1, nibAnchor: 'canvas', tiltResponse: 'linear' })
 capture.append({kind:'start',x:1,y:2,pressure:1,tiltX:0,tiltY:0,baseSize:1,speed:0,time:0})
 for(let i=1;i<1024;i++)capture.append({kind:'move',x:1,y:2,pressure:1,tiltX:0,tiltY:0,baseSize:1,speed:0,time:i})
 expect(await capture.drainDurable(async()=>{})).toBe(true)
 expect(capture.finishCancelled()).toBe(true)
 expect(capture.finishCancelled()).toBe(true)
 expect(capture.snapshot()[0].operations).toMatchObject([{kind:'end',x:1,y:2}])
})
it('ends a cancelled accepted prefix exactly once at its last input',()=>{
 const capture=new GeneratorAuthorCapture264()
 expect(capture.finishCancelled()).toBe(false)
 capture.append({kind:'start',x:4,y:8,pressure:.5,tiltX:0,tiltY:0,baseSize:1,speed:0,time:7})
 expect(capture.finishCancelled()).toBe(true)
 expect(capture.finishCancelled()).toBe(true)
 expect(capture.snapshot()[0].operations.map(input=>[input.kind,input.x,input.time])).toEqual([['start',4,7],['end',4,7]])
})
it('retains failed durable transfers and records inputs while storage is pending',async()=>{
 const capture=new GeneratorAuthorCapture264({ cameraAngle: 0, nibAngle: 0, initialDirection: 0, opacity: 1, initialSize: 1, nibAnchor: 'canvas', tiltResponse: 'linear' })
 const event:GeneratorInput264={kind:'move',x:0,y:0,pressure:1,tiltX:0,tiltY:0,baseSize:1,speed:0,time:0}
 capture.append({...event,kind:'start'})
 for(let i=1;i<1024;i++)capture.append({...event,time:i})
 let reject!: (error:Error)=>void
 const pending=new Promise<void>((_,fail)=>{reject=fail})
 const sequences:number[]=[]
 const transfer=capture.drainDurable(batch=>{sequences.push(batch.sequence!);return pending})
 capture.append({...event,kind:'end',x:1,time:1024})
 reject(Error('storage failed'))
 await expect(transfer).rejects.toThrow('storage failed')
 expect(capture.snapshot().flatMap(batch=>batch.operations.map(input=>input.x))).toEqual([...Array(1024).fill(0),1])
 await capture.drainDurable(async batch=>{sequences.push(batch.sequence!)})
 expect(capture.snapshot().flatMap(batch=>batch.operations.map(input=>input.x))).toEqual([1])
 await capture.drainDurable(async batch=>{sequences.push(batch.sequence!)})
 expect(sequences).toEqual([0,0,1])
})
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
it('retains the oldest batch on failed transfer and releases it only after acceptance',()=>{
 const capture=new GeneratorAuthorCapture264()
 const event:GeneratorInput264={kind:'move',x:0,y:0,pressure:1,tiltX:0,tiltY:0,baseSize:1,speed:0,time:0}
 for(let i=0;i<1025;i++)capture.append({...event,x:i})
 expect(()=>capture.drain(batch=>{batch.operations[0].x=-1;throw Error('rejected')})).toThrow('rejected')
 expect(capture.snapshot()[0].operations[0].x).toBe(0)
 const received:number[]=[]
 while(capture.drain(batch=>received.push(...batch.operations.map(input=>input.x)))){}
 expect(received).toEqual(Array.from({length:1025},(_,i)=>i))
 expect(capture.snapshot()).toEqual([])
})
it('transfers a detached sampler snapshot exactly once after acceptance',()=>{
 const settings={cameraAngle:1,nibAngle:2,initialDirection:3,opacity:.5,initialSize:5,nibAnchor:'canvas' as const,tiltResponse:'smooth' as const}
 const capture=new GeneratorAuthorCapture264(settings)
 settings.cameraAngle=20
 capture.append({kind:'start',x:0,y:0,pressure:1,tiltX:0,tiltY:0,baseSize:1,speed:0,time:0})
 expect(()=>capture.drain(()=>{throw Error('no')})).toThrow()
 expect(capture.snapshot()[0].sampler?.cameraAngle).toBe(1)
 capture.drain(batch=>expect(batch.sampler?.cameraAngle).toBe(1))
 capture.append({kind:'move',x:1,y:0,pressure:1,tiltX:0,tiltY:0,baseSize:1,speed:0,time:1})
 expect(capture.snapshot()[0].sampler).toBeUndefined()
})
