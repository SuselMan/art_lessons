import {expect,it} from 'vitest'
import {noiseRectangle,noiseRequestSeeds} from './kritaFilterNoise'

it('retains authored signed seeds and reproduces missing seeds per accepted request',()=>{
 const stream={version:1 as const,strokeSeed:123,sequentialSeed:0xffffffff}
 const config=[null,-1,0,null]
 const first=noiseRequestSeeds(config,stream,0)
 expect(first.slice(1,3)).toEqual([-1,0])
 expect(noiseRequestSeeds(config,{...stream},0)).toEqual(first)
 expect(noiseRequestSeeds(config,stream,1)).not.toEqual(first)
 expect(()=>noiseRequestSeeds(config,undefined,0)).toThrow()
 expect(noiseRequestSeeds([-1,0,1,2],undefined,0)).toEqual([-1,0,1,2])
})

it('preserves world pixels at tile boundaries and distinguishes old 4093 aliases',()=>{
 const seeds=[-1,2147483647,0,4093],region=(x:number,y:number,w:number,h:number)=>noiseRectangle(seeds,100,false,x,y,w,h)
 const whole=region(-5,-7,8,2)
 expect(whole.slice(0,32)).toEqual(region(-5,-7,8,1))
 expect(whole.slice(32)).toEqual(region(-5,-6,8,1))
 expect(whole).not.toEqual(region(4088,-7,8,2))
 expect(whole).not.toEqual(noiseRectangle([-1,2147483647,4093,4093],100,false,-5,-7,8,2))
 expect(noiseRectangle(seeds,0,false,-5,-7,8,2)).toEqual(new Uint8Array(64))
})
