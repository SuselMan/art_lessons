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
it('keeps raw child points even when the root sampler emits no dab',()=>{
 const root=new DabSystem(),child=new DabSystem()
 const input:GeneratorInput264[]=[{kind:'start',x:0,y:0,pressure:1,tiltX:0,tiltY:0,baseSize:5,speed:0,time:0},{kind:'move',x:1,y:0,pressure:.5,tiltX:0,tiltY:0,baseSize:5,speed:0,time:1},{kind:'end',x:1,y:0,pressure:.5,tiltX:0,tiltY:0,baseSize:5,speed:0,time:2}]
 const seen:{root:number;child:readonly {x:number}[]}[]=[]
 replayGeneratorInput264(root,'initial',{version:1,operations:input},(_event,dabs,raw)=>seen.push({root:dabs.length,child:raw}),child)
 expect(seen.map(x=>x.child.length)).toEqual([1,1,0])
 expect(seen[1].root).toBe(0)
 expect(seen[1].child[0].x).toBe(1)
})
it('preserves independent child state across operation batches and closes it on end',()=>{
 const root=new DabSystem(),child=new DabSystem()
 const point={x:0,y:0,pressure:1,tiltX:0,tiltY:0,baseSize:5,speed:0,time:0}
 const childXs:number[]=[]
 const collect=(_p:GeneratorInput264,_root:readonly unknown[],raw:readonly {x:number}[])=>raw.forEach(d=>childXs.push(d.x))
 const first=replayGeneratorInput264(root,'initial',{version:1,operations:[{...point,kind:'start'}]},collect,child)
 const last=replayGeneratorInput264(root,first.state,{version:1,operations:[{...point,kind:'move',x:1,time:1},{...point,kind:'end',x:1,time:2}]},collect,child)
 expect(last.state).toBe('ended')
 expect(childXs).toEqual([0,1])
 expect(()=>child.generatorRawPoint264('move',2,0,1,0,0,5)).toThrow('missing start')
})
