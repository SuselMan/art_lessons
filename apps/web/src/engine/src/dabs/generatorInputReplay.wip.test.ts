import {expect,it} from 'vitest'
import {DabSystem} from './DabSystem'
import {replayGeneratorInput264} from './generatorInputReplay.wip'
import type {GeneratorInput264} from '../../../../../../packages/shared/src/generatorInputOperations.wip'
it('replays each source call including a move without root dabs',()=>{
 const a=new DabSystem(),b=new DabSystem()
 const input:GeneratorInput264[]=[{kind:'start',x:0,y:0,pressure:1,tiltX:0,tiltY:0,baseSize:5,speed:0,time:0},{kind:'move',x:1,y:0,pressure:.5,tiltX:0,tiltY:0,baseSize:5,speed:0,time:1},{kind:'move',x:5,y:0,pressure:.8,tiltX:0,tiltY:0,baseSize:5,speed:0,time:2},{kind:'end',x:5,y:0,pressure:.8,tiltX:0,tiltY:0,baseSize:5,speed:0,time:2}]
 const expected=[a.startStroke(0,0,1,0,0,5,0,undefined,0),a.continueStroke(1,0,.5,0,0,5,0,undefined,1),a.continueStroke(5,0,.8,0,0,5,0,undefined,2),a.endStroke(5,0)]
 const boundaries:string[]=[]
 const replay=replayGeneratorInput264(b,'initial',{version:1,operations:input},(event,dabs)=>boundaries.push(`${event.kind}:${dabs.length}`))
 expect(boundaries).toHaveLength(4);expect(boundaries[1]).toBe('move:0')
 expect(replay.state).toBe('ended');expect(replay.requests).toEqual(expected);expect(replay.requests[1]).toEqual([])
})
