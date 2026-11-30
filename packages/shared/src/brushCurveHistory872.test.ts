import {expect,it} from 'vitest'
import {isBrushCurveTrace} from './brushCurveTrace'

it('accepts the native Curve UI history range and rejects overflow',()=>{
 const trace={version:2,history:300,smoothing:false,connect:false,opacity:1}
 expect(isBrushCurveTrace(trace)).toBe(true)
 expect(isBrushCurveTrace({...trace,history:129})).toBe(true)
 expect(isBrushCurveTrace({...trace,history:301})).toBe(false)
})
