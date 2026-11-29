import {expect,it} from 'vitest'
import type {Dab} from '@grafetto/shared'
import {autoGeneratorDabAdmitted} from './autoGeneratorAdmission'

it('rejects a zero generator below the native minimum before choosing the first dab',()=>{
 const first={generatorDiameter:0,generatorSourceScale:0.009} as Dab
 const second={generatorDiameter:0,generatorSourceScale:0.01} as Dab
 const below={generatorDiameter:0,generatorSourceScale:.01-1e-10} as Dab
 const resized={generatorDiameter:4,generatorSourceScale:0.005} as Dab
 expect([first,below,second,resized].filter(autoGeneratorDabAdmitted)).toEqual([second,resized])
})
