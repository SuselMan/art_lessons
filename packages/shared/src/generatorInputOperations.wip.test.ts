import {describe,expect,it} from 'vitest'
import {advanceGeneratorInput264,isGeneratorInputOperations264} from './generatorInputOperations.wip'
const start={kind:'start',x:0,y:0,pressure:0,tiltX:0,tiltY:0,baseSize:0,speed:0,time:0}
describe('experimental generator input operation capture',()=>{
 it('retains empty-output input boundaries and F64 values',()=>{
  const operations=[start,{...start,kind:'move',x:Math.PI},{...start,kind:'end'}]
  const record=JSON.parse(JSON.stringify({version:1,operations}))
  expect(isGeneratorInputOperations264(record)).toBe(true)
  expect(record.operations[1].x).toBe(Math.PI)
 })
 it('rejects unbounded or malformed input before replay',()=>{
  for(const value of [{version:2,operations:[start]},{version:1,operations:[]},{version:1,operations:Array(1025).fill(start)},{version:1,operations:[{...start,x:Infinity}]},{version:1,operations:[{...start,extra:1}]}])expect(isGeneratorInputOperations264(value)).toBe(false)
 })
})

it('checks order across independently stored batches',()=>{
 const batch=(kind:string)=>({version:1 as const,operations:[{...start,kind:kind as 'start'|'move'|'end'}]})
 let state=advanceGeneratorInput264('initial',batch('start'))
 state=advanceGeneratorInput264(state,batch('move'))
 expect(advanceGeneratorInput264(state,batch('end'))).toBe('ended')
 expect(()=>advanceGeneratorInput264('initial',batch('move'))).toThrow()
 expect(()=>advanceGeneratorInput264('ended',batch('move'))).toThrow()
})

it('validates operation-only envelopes without accepting mixed dab payloads',async()=>{
 const {isGeneratorInputStrokeChunk264}=await import('./generatorInputOperations.wip')
 const p={kind:'start',x:0,y:0,pressure:1,tiltX:0,tiltY:0,baseSize:1,speed:0,time:0}
 const base={type:'stroke',tool:'digitalBrush',strokeId:'g',generatorInput264:{version:1,operations:[p]}}
 expect(isGeneratorInputStrokeChunk264(base)).toBe(true)
 expect(isGeneratorInputStrokeChunk264({...base,dabs:[]})).toBe(false)
 expect(isGeneratorInputStrokeChunk264({...base,strokeEnd:true})).toBe(false)
 expect(isGeneratorInputStrokeChunk264({...base,generatorInput264:{version:1,operations:[{...p,kind:'end'}]},strokeEnd:true})).toBe(true)
})
