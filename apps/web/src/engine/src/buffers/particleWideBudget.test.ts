import {expect,it} from 'vitest'
import type {AccumulationBuffer} from './AccumulationBuffer'
import {estimateParticleWideReservation} from './particleWideBudget'
it('bounds selected tiles, duplicate ownership and arithmetic before staging',()=>{
 const buffer={width:256,height:256} as AccumulationBuffer,tiles=[{originX:0,originY:0,buffer}]
 const bytes=estimateParticleWideReservation(tiles,64*1024*1024)
 expect(bytes).toBe(512*512*4+2048*6*10*4*4+256*256*4*12)
 expect(()=>estimateParticleWideReservation(tiles,bytes-1)).toThrow('budget')
 expect(()=>estimateParticleWideReservation([...tiles,{originX:256,originY:0,buffer}],64*1024*1024)).toThrow('inventory')
 expect(()=>estimateParticleWideReservation([{originX:0,originY:0,buffer:{width:Number.MAX_SAFE_INTEGER,height:4} as AccumulationBuffer}],Number.MAX_SAFE_INTEGER)).toThrow('overflow')
})
