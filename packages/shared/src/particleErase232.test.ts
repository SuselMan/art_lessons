import{expect,it}from'vitest'
import{isBrushLibrary}from'./brushes.js'
import{galleryBrushRole}from'./brushGallery.js'
import{hasParticleErase232Scope}from'./brushParticle.js'
import{library134}from'./particleWash134.testFixture.js'

it('validates an ordinary Particle eraser and selects the eraser role',()=>{
 const library=library134(),brush=library.brushes[0].descriptor
 brush.version=232;brush.behavior!.erase=true;brush.behavior!.rendering!.accumulation='directOver'
 expect(hasParticleErase232Scope(brush)).toBe(true)
 expect(isBrushLibrary(library)).toBe(true)
 expect(galleryBrushRole(library.brushes[0])).toBe('eraser')
 brush.behavior!.erase=false
 expect(isBrushLibrary(library)).toBe(false)
})
