import {expect,it} from 'vitest'
import {childSize187} from '../../../../../../packages/shared/src/childAbsoluteSize187.testFixture'
import {autoGeneratorBinding} from './autoGeneratorBinding'

it('binds root and child to a cloneable immutable gesture signature',()=>{
 const brush=childSize187()
 brush.behavior!.dual!.brush.tip.generatorSize={version:1,authoredDiameter:0}
 const signature=autoGeneratorBinding(brush,undefined,false)!
 expect(autoGeneratorBinding(structuredClone(brush),signature,true)).toBe(signature)
 brush.behavior!.dual!.brush.tip.generatorSize!.authoredDiameter=1 as 0
 expect(()=>autoGeneratorBinding(brush,signature,true)).toThrow('identity changed')
 delete brush.behavior!.dual!.brush.tip.generatorSize
 expect(()=>autoGeneratorBinding(brush,signature,true)).toThrow('identity changed')
})
