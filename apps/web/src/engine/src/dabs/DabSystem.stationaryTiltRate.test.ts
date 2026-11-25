import { expect,it } from 'vitest'
import { DabSystem } from './DabSystem'
import { dab157 } from '../../../../../../packages/shared/src/particleTimer157.testFixture'

it('uses native axis law for Rate at author time without changing old control semantics',()=>{
 const sampler=new DabSystem();sampler.stationary195={family:'particle',callback:'movingBypass',updateSpacingBetweenDabs:false}
 sampler.timing={version:2,rate:20,hostRate:1,ignoreDistanceSpacing:false,updateSpacingBetweenDabs:false,rateDynamics:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 const interval=(x:number)=>Reflect.apply(Reflect.get(sampler,'_timingAfter'),sampler,[{...dab157(),tiltX:x}])
 expect(interval(0)).toBe(50);expect(interval(30)).toBe(100)
 sampler.timing.rateDynamics![0].control='tiltX';expect(interval(0)).toBe(100)
})
