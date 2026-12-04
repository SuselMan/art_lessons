import {expect,it} from 'vitest'
import {deform160,dab160} from '../../../../../../packages/shared/src/deformTimer160.testFixture'
import {beginBrushBehavior,brushSourceSpacingAxes} from './brushBehavior'

it('uses native unpressured Deform constructor spacing including the small-diameter fallback',()=>{
 const d=deform160();d.version=214;delete d.behavior!.timing;delete d.deform!.sourcePolicy;d.deform!.baseScale=.01;d.behavior!.spacing!.coefficient=250
 const profile=d.behavior!.spacing!,input=dab160(),step=(base:number,pressure:number)=>brushSourceSpacingAxes(d,{...input,pressure},beginBrushBehavior(input),profile,1,0,base).x
 expect(step(.2,.1)).toBe(50);expect(step(.2,1)).toBe(50) // diameter20 × spacing5 / 2
 expect(step(.02,.4)).toBe(1) // unscaled native diameter2
 expect(step(.021,.4)).toBeCloseTo(5.25)
 const ordinary={...d,version:51},ordinarySpacing={...profile,coefficient:15}
 expect(brushSourceSpacingAxes(ordinary,input,beginBrushBehavior(input),ordinarySpacing,1,0,.02).x).toBe(1)
})
