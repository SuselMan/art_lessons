import{it,expect}from'vitest'
import{tangentNormalColor}from'./brushTangentNormal'
import{captureRecordedPen188Input,assertRecordedPen188Inputs}from'./recordedPen188'
import{tangent136,dab136,library136}from'../../../../../../packages/shared/src/tangentWash136.testFixture'
import{isBrushLibrary,hasBrushSourceInputs}from'@grafetto/shared'
it('uses recorded degrees with canvas rotation and rejects missing replay inputs',()=>{
 const brush=tangent136();brush.version=216;brush.behavior!.rendering!.accumulation='directOver';brush.tangentNormal!.direction='rotation';const library=library136();library.brushes[0].descriptor=brush
 expect(isBrushLibrary(library)).toBe(true)
 const pen=captureRecordedPen188Input(brush,{pointerType:'pen',sourceTwist:90,sourceTangentialPressure:.5});expect(pen.sourceTwist).toBe(90)
 const dab={...dab136(60),...pen};expect(hasBrushSourceInputs(brush,[dab])).toBe(true);expect(hasBrushSourceInputs(brush,[{...dab,sourceTwist:undefined}])).toBe(false)
 expect(tangentNormalColor(brush.tangentNormal!,dab,0)).toEqual([1,128/255,0]);expect(tangentNormalColor(brush.tangentNormal!,dab,Math.PI/2)).toEqual([128/255,1,0]);expect(()=>assertRecordedPen188Inputs(brush,[{...dab,sourceTwist:undefined}])).toThrow()
 const old=tangent136();expect(isBrushLibrary(library136())).toBe(true);expect(old.tangentNormal!.direction).toBe('tilt')
})
it('renders rotation with the existing Wash scope and requires recorded pen data',()=>{
 const library=library136(),brush=library.brushes[0].descriptor;brush.version=217;brush.tangentNormal!.direction='rotation'
 expect(isBrushLibrary(library)).toBe(true)
 const dab={...dab136(60),sourceTwist:90,sourceTangentialPressure:.5};expect(hasBrushSourceInputs(brush,[dab])).toBe(true);expect(tangentNormalColor(brush.tangentNormal!,dab,0)).toEqual([1,128/255,0]);expect(()=>assertRecordedPen188Inputs(brush,[{...dab,sourceTwist:undefined}])).toThrow()
 brush.behavior!.rendering!.accumulation='directOver';expect(isBrushLibrary(library)).toBe(false)
})
