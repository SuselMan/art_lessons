import { expect,it } from 'vitest'
import { DabSystem } from './DabSystem'
import type { BrushDynamic } from '@grafetto/shared'
import { brushExecutionContext } from '../presets/brushExecutionContext'
import { SOURCE_LONG_TIME } from './sourceDistanceTiming'
import { dab157 } from '../../../../../../packages/shared/src/particleTimer157.testFixture'

it('uses native axis law for Rate at author time without changing old control semantics',()=>{
 const sampler=new DabSystem();sampler.stationary195={family:'particle',callback:'movingBypass',updateSpacingBetweenDabs:false}
 sampler.timing={version:2,rate:20,hostRate:1,ignoreDistanceSpacing:false,updateSpacingBetweenDabs:false,rateDynamics:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 const interval=(x:number)=>Reflect.apply(Reflect.get(sampler,'_timingAfter'),sampler,[{...dab157(),tiltX:x}])
 expect(interval(0)).toBe(50);expect(interval(30)).toBe(100)
 sampler.timing.rateDynamics![0].control='tiltX';expect(interval(0)).toBe(100)
})

it('applies compound Rate strength before the clamp and uses it exactly once in the interval',()=>{
 const sampler=new DabSystem()
 const pressure={control:'pressure',minimum:0,jitter:0} as const
 const tangential={control:'tangentialPressure',minimum:0,jitter:0} as const
 sampler.timing={version:2,rate:20,hostRate:20,ignoreDistanceSpacing:true,updateSpacingBetweenDabs:false,
  rateDynamics:[{control:'off',minimum:0,jitter:0,combine:{
   mode:'sum',constant:.5,scaling:[pressure,tangential],additive:[],
  }}]}
 const input={...dab157(),pressure:.5,sourceTwist:0,sourceTangentialPressure:.75}
 expect(sampler['_timingAfter'](input)).toBe(80)
 sampler.captureSourceTime=true
 sampler.startStroke(10,10,.5,0,0,20,0,0,0,input)
 expect(sampler.continueStroke(10,10,.5,0,0,20,0,0,80,input).map(dab=>dab.sourceTime)).toEqual([80])
 sampler.timing.rateDynamics![0].combine!.constant=.9
 expect(sampler['_timingAfter']({...input,pressure:1})).toBe(50)
})

it('reads native Distance and Fade from the history before each registration',()=>{
 const sampler=new DabSystem()
 sampler.stationary195={family:'particle',callback:'movingBypass',updateSpacingBetweenDabs:false}
 const control={control:'distance',period:20,minimum:0,jitter:0} as const
 sampler.timing={version:2,rate:20,hostRate:20,ignoreDistanceSpacing:true,updateSpacingBetweenDabs:false,rateDynamics:[control]}
 const first=dab157(10),second=dab157(20,30),third=dab157(35,60)
 sampler['_acceptStationaryRequest195'](first)
 expect(sampler['_timingAfter'](second)).toBe(SOURCE_LONG_TIME)
 sampler['_acceptStationaryRequest195'](second)
 expect(sampler['_timingAfter'](third)).toBe(100)
 sampler.timing.rateDynamics=[{...control,control:'dabProgress',period:4}]
 expect(sampler['_timingAfter'](third)).toBe(100)
 const fresh=new DabSystem()
 fresh.stationary195=sampler.stationary195
 fresh.timing=sampler.timing
 fresh.startStroke(0,0,1,0,0,20)
 expect(fresh['_timingInterval']).toBe(SOURCE_LONG_TIME)
})

it('routes continuous pen and stroke sensors through the native Rate interval',()=>{
 const sampler=new DabSystem()
 const base={...dab157(),sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.25,pressure:.25,normalizedSpeed:.25}
 const changed={...base,sourceTime:15,sourceAngle:Math.PI/2,sourceTwist:90,sourceTangentialPressure:.5,pressure:.5,
  normalizedSpeed:.5,tiltX:-30,tiltY:20}
 const blank={minimum:0,jitter:0}
 const controls:BrushDynamic[]=[
  {...blank,control:'pressure'}, {...blank,control:'pressureIn'},
  {...blank,control:'tangentialPressure'},
  {...blank,control:'barrelRotation'},
  {...blank,control:'kritaXTiltDegrees'}, {...blank,control:'kritaYTiltDegrees'},
  {...blank,control:'kritaDeclination'}, {...blank,control:'speed'},
  {...blank,control:'time',period:60},
  {...blank,control:'off',combine:{mode:'product',scaling:[],additive:[{...blank,control:'tiltDirection'}]}},
  {...blank,control:'off',combine:{mode:'product',scaling:[],additive:[],absolute:{locked:false,angleOffset:0,curve:[[0,0],[1,1]]}}},
 ]
 sampler.timing={version:2,rate:20,hostRate:20,ignoreDistanceSpacing:true,updateSpacingBetweenDabs:false}
 for(const control of controls){
  sampler.timing.rateDynamics=[control]
  expect(sampler['_timingAfter'](changed),JSON.stringify(control)).not.toBe(sampler['_timingAfter'](base))
 }
 sampler.timing.rateDynamics=[{...blank,control:'perspective',curve:[[0,0],[1,.5]]}]
 expect(sampler['_timingAfter'](base)).toBe(100)
 expect(sampler['_timingAfter'](changed)).toBe(100)
})

it('allows both random sensor roles to change the native Rate interval',()=>{
 const sampler=new DabSystem()
 sampler.timing={version:2,rate:20,hostRate:20,ignoreDistanceSpacing:true,updateSpacingBetweenDabs:false}
 const execution=(strokeSeed:number)=>brushExecutionContext({version:1,sequentialSeed:17,strokeSeed})
 sampler.brushExecution=execution(42)
 sampler.timing.rateDynamics=[{control:'random',minimum:.25,jitter:0,randomSource:{kind:'grafettoSourceTime-v1',key:'behavior/timing/rateDynamics/0'}}]
 expect(sampler['_timingAfter'](dab157(10,25))).not.toBe(sampler['_timingAfter'](dab157()))
 sampler.timing.rateDynamics=[{control:'strokeRandom',minimum:.25,jitter:0,randomSource:{kind:'qt5Taus88',key:'RateFuzzyStroke'}}]
 const first=sampler['_timingAfter'](dab157())
 expect(sampler['_timingAfter'](dab157(10,25))).toBe(first)
 sampler.brushExecution=execution(314159)
 expect(sampler['_timingAfter'](dab157())).not.toBe(first)
})
