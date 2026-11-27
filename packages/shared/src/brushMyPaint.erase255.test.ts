import{expect,it}from'vitest'
import{isBrushLibrary}from'./brushes.js'
import{library177}from'./mypaintTimer177.testFixture.js'

it('accepts only the root untimed external erase revision',()=>{
 const lib=library177(),d=lib.brushes[0].descriptor
 d.version=255;delete d.behavior!.timing;delete d.behavior!.spacing;delete d.mypaint!.surfacePolicy;d.mypaint!.settings=[];d.mypaint!.erase=true;d.mypaint!.kritaEraseResetBase=true
 expect(isBrushLibrary(lib)).toBe(true)
 d.version=55;expect(isBrushLibrary(lib)).toBe(false);d.version=255
 d.mypaint!.erase=false;expect(isBrushLibrary(lib)).toBe(false);d.mypaint!.erase=true
 d.behavior!.rendering!.blendMode='multiply';expect(isBrushLibrary(lib)).toBe(false);d.behavior!.rendering!.blendMode='normal'
 d.behavior!.timing={version:1,rate:60,ignoreDistanceSpacing:false};expect(isBrushLibrary(lib)).toBe(false)
})
