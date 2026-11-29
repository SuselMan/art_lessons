import {expect,it} from 'vitest'
import type {Dab} from '@grafetto/shared'
import {autoGeneratorDabAdmitted,nativeGeneratorSizeAdmitted} from './autoGeneratorAdmission'

it('rejects a zero generator below the native minimum before choosing the first dab',()=>{
 const first={generatorDiameter:0,generatorSourceScale:0.009} as Dab
 const second={generatorDiameter:0,generatorSourceScale:0.01} as Dab
 const below={generatorDiameter:0,generatorSourceScale:.01-1e-10} as Dab
 const resized={generatorDiameter:4,generatorSourceScale:0.005} as Dab
 expect([first,below,second,resized].filter(autoGeneratorDabAdmitted)).toEqual([second,resized])
})

it('uses both immutable native dimensions at the exact Krita threshold',()=>{
 expect(nativeGeneratorSizeAdmitted(.005,2,2)).toBe(true)
 expect(nativeGeneratorSizeAdmitted(.005,2,1)).toBe(false)
 expect(nativeGeneratorSizeAdmitted(.01-1e-10,1,1)).toBe(false)
 expect(nativeGeneratorSizeAdmitted(.01,1,1)).toBe(true)
 expect(()=>nativeGeneratorSizeAdmitted(1,0,1)).toThrow()
})
