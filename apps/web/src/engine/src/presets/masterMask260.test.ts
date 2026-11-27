import {expect,it} from 'vitest'
import {masterMask260Diameter} from './masterMask260'

it('limits the final inherited diameter instead of clamping its coefficient',()=>{
 expect(masterMask260Diameter(20,.001,3000)).toBe(.02)
 expect(masterMask260Diameter(20,10,3000)).toBe(200)
 expect(masterMask260Diameter(1000,10,3000)).toBe(3000)
 expect(()=>masterMask260Diameter(20,1,4000)).toThrow()
})
