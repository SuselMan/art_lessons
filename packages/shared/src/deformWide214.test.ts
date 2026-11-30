import {expect,it} from 'vitest'
import {isBrushLibrary,hasDeformWide214Scope} from './brushes'
import {isBrushBehavior} from './brushBehavior'
import {library160} from './deformTimer160.testFixture'

const wide=()=>{const l=library160(),d=l.brushes[0].descriptor;d.version=214;delete d.deform!.sourcePolicy;delete d.behavior!.timing;d.deform!.baseScale=.01;d.behavior!.spacing!.coefficient=250;return l}
it('admits wide spacing only in the closed new Deform scope',()=>{
 const l=wide(),d=l.brushes[0].descriptor
 expect(hasDeformWide214Scope(d)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
 expect(isBrushBehavior(d.behavior)).toBe(false);expect(isBrushBehavior(d.behavior,true)).toBe(true)
 for(const change of [(b:any)=>b.version=51,(b:any)=>delete b.deform,(b:any)=>b.behavior.spacing.coefficient=501,(b:any)=>b.behavior.spacing.coefficient=100,(b:any)=>b.behavior.spacing.isotropic=false,(b:any)=>b.behavior.spacing.axisScale={x:1,y:1},(b:any)=>b.behavior.timing={version:1,rate:20,ignoreDistanceSpacing:false},(b:any)=>b.deform.sourcePolicy='unknown',(b:any)=>b.behavior.erase=true]){
  const copy=wide();change(copy.brushes[0].descriptor);expect(isBrushLibrary(copy)).toBe(false)
 }
 const legacy=library160();delete legacy.brushes[0].descriptor.deform!.sourcePolicy;delete legacy.brushes[0].descriptor.behavior!.timing;legacy.brushes[0].descriptor.version=51
 expect(isBrushLibrary(legacy)).toBe(true)
})

it('preserves canonical BEGIN source for wide Deform and forbids mixed families',()=>{const l=wide(),d=l.brushes[0].descriptor;d.deform!.sourcePolicy='canonical-begin-v1';expect(hasDeformWide214Scope(d)).toBe(true);expect(isBrushLibrary(l)).toBe(true);Reflect.set(d,'clone',{});expect(isBrushLibrary(l)).toBe(false)})

it('keeps the private OLD timer and the public host clock in their own wide-spacing scopes',()=>{
 for(const version of [195,270]){
  const library=wide(),brush=library.brushes[0].descriptor
  brush.version=version
  brush.deform!.sourcePolicy='canonical-begin-v1'
  brush.behavior!.timing=version===195
   ? {version:2,rate:20,hostRate:1,ignoreDistanceSpacing:false,updateSpacingBetweenDabs:false}
   : {version:1,rate:20,ignoreDistanceSpacing:false}
  expect(isBrushLibrary(library)).toBe(true)
  brush.behavior!.erase=true
  brush.mixer!.smearAlpha=false
  expect(isBrushLibrary(library)).toBe(true)
  brush.mixer!.smearAlpha=true
  expect(isBrushLibrary(library)).toBe(false)
  brush.mixer!.smearAlpha=false
  delete brush.deform!.sourcePolicy
  expect(isBrushLibrary(library)).toBe(version===195)
 }
})
