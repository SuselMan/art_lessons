import { expect, it } from 'vitest'
import { hasRoundMarker258Scope } from './brushRoundMarker258.js'
import { isBrushLibrary, resolveStationary195Role } from './brushes.js'

it('accepts only the bounded untimed marker root',()=>{
 const d={id:'imported-aaaaaaaaaaaaaaaaaaaaaaaa',version:258,model:'stamp',category:'paint',flow:1,flowPer:'stamp',paperInteraction:0,opacity:1,pressureSmoothingPx:0,spacing:.1,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],tip:{kind:'procedural',profile:{kind:'circleBand',antialias:true},hardness:1,aspect:1,angle:0,rotation:'fixed'},behavior:{version:2,spacing:{mode:'diameter',coefficient:.1,isotropic:true},rendering:{mode:'buildUp',blendMode:'normal',accumulation:'maxAlpha',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
 expect(hasRoundMarker258Scope(d)).toBe(true)
 const library=(descriptor:unknown)=>({schemaVersion:1,assets:[],skipped:[],brushes:[{name:'marker',source:'test',warnings:[],descriptor}]})
 expect(isBrushLibrary(library(d))).toBe(true)
 expect(isBrushLibrary(library({...d,behavior:{...d.behavior,rendering:{...d.behavior.rendering,blendMode:'multiply'}}}))).toBe(true)
 const timing={version:2,rate:20,hostRate:1,updateSpacingBetweenDabs:false,ignoreDistanceSpacing:false}
 for(const markerComposite of ['copy','grainMerge','grainExtract','negation','allanon','behind','greater','dissolve','hslColor','modulo_shift','softLightPhotoshop']){
  const timed={...d,version:195,markerComposite,behavior:{...d.behavior,timing}}
  expect(resolveStationary195Role(timed)).toEqual({family:'pixel',variant:'roundMarker',callback:'refreshOnly'})
  expect(isBrushLibrary(library(timed))).toBe(true)
  expect(isBrushLibrary(library({...timed,behavior:{...timed.behavior,erase:true}}))).toBe(false)
  expect(isBrushLibrary(library({...timed,tip:{...d.tip,kind:'round',profile:undefined}}))).toBe(false)
 }
 for(const bad of [
  {...d,version:true}, {...d,sizeByPressure:[[0,2],[1,2]]}, {...d,pressureSmoothingPx:1},
  {...d,behavior:{...d.behavior,dual:{brush:{}}}}, {...d,behavior:{...d.behavior,spacing:{...d.behavior.spacing,dynamics:[]}}},
  {...d,behavior:{...d.behavior,rendering:{...d.behavior.rendering,blendMode:'unregistered'}}},
  {...d,tip:{...d.tip,profile:{...d.tip.profile,antialias:false}}},
 ]){expect(hasRoundMarker258Scope(bad)).toBe(false);expect(isBrushLibrary(library(bad))).toBe(false)}
})
