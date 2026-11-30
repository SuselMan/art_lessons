import{expect,it}from'vitest'
import{isBrushLibrary}from'./brushes.js'
import{hasMyPaintTimer177Scope}from'./brushMyPaint.js'
import{descriptorBrushRole}from'./brushGallery.js'
import{library177}from'./mypaintTimer177.testFixture.js'

it('accepts root external erase with internal dwell only when the native rate is present',()=>{
 const lib=library177(),d=lib.brushes[0].descriptor
 d.version=255;delete d.behavior!.timing;delete d.behavior!.spacing;delete d.mypaint!.surfacePolicy;d.mypaint!.settings=[];d.mypaint!.erase=true;d.mypaint!.kritaEraseResetBase=true
 expect(isBrushLibrary(lib)).toBe(true)
 d.version=55;expect(isBrushLibrary(lib)).toBe(false);d.version=255
 d.mypaint!.erase=false;expect(isBrushLibrary(lib)).toBe(false);d.mypaint!.erase=true
 d.behavior!.rendering!.blendMode='multiply';expect(isBrushLibrary(lib)).toBe(false);d.behavior!.rendering!.blendMode='normal'
 d.behavior!.timing={version:1,rate:60,ignoreDistanceSpacing:false};expect(isBrushLibrary(lib)).toBe(false)
 d.mypaint!.settings.push({id:8,base:3,inputs:[]},{id:63,base:1,inputs:[]},{id:32,base:.5,inputs:[{id:0,points:[[0,-1],[1,0]]}]})
 expect(isBrushLibrary(lib)).toBe(true);expect(descriptorBrushRole(d)).toBe('eraser')
})
it('accepts the new timed external erase revision while retaining the old timer scope',()=>{
 const lib=library177(20,false,true),d=lib.brushes[0].descriptor
 expect(hasMyPaintTimer177Scope(d)).toBe(true);d.version=256;d.mypaint!.kritaEraseResetBase=true
 expect(hasMyPaintTimer177Scope(d)).toBe(true);expect(isBrushLibrary(lib)).toBe(true)
 d.behavior!.rendering!.blendMode='multiply';expect(hasMyPaintTimer177Scope(d)).toBe(false)
 d.behavior!.rendering!.blendMode='normal';d.mypaint!.kernel='bogus' as 'libmypaint-1.6.1';expect(hasMyPaintTimer177Scope(d)).toBe(false)
})
