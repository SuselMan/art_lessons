import {it,expect} from 'vitest'
import {isBrushLibrary,type BrushLibrary} from './brushes'

const asset=`asset:${'a'.repeat(64)}`

function fixture():BrushLibrary{
 return{schemaVersion:1,assets:[{id:asset,size:8,file:`${'a'.repeat(64)}.bin`}],skipped:[],brushes:[{name:'Hatching with texture',source:'kpp',warnings:[],descriptor:{
  id:'imported-4747474747474747',version:47,model:'stamp',category:'paint',
  tip:{kind:'procedural',hardness:1,aspect:1,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'ellipse',horizontalFade:.5,verticalFade:.5,antialias:false}},
  paperInteraction:0,spacing:.1,flow:1,flowPer:'stamp',opacity:1,pressureSmoothingPx:0,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],
  behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}},
  hatching:{version:1,angle:30,separation:8,thickness:2,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true}}}]}
}

function withTexture(mode:'multiply'|'subtract'|'overlay'){
 const lib=fixture(),d=lib.brushes[0].descriptor
 d.texture={id:asset,periodPx:8,strength:.5,application:{mode,soft:false},patternSize:{width:8,height:8}}
 return lib
}

it('admits the Krita Hatching texture as a clip on the hatch coverage',()=>{
 expect(isBrushLibrary(withTexture('multiply'))).toBe(true)
 expect(isBrushLibrary(withTexture('subtract'))).toBe(true)
})

it('keeps the Hatching texture modes the engine does not implement closed',()=>{
 expect(isBrushLibrary(withTexture('overlay'))).toBe(false)
 const lib=fixture(),d=lib.brushes[0].descriptor
 d.texture={id:asset,periodPx:8,strength:.5,patternSize:{width:8,height:8}}
 expect(isBrushLibrary(lib)).toBe(false)
})

it('keeps the material and erase texture variants closed for Hatching',()=>{
 const lib=fixture(),d=lib.brushes[0].descriptor
 d.texture={id:asset,periodPx:8,strength:.5,application:{mode:'multiply',soft:false},material:{kind:'lightness',alpha:asset},patternSize:{width:8,height:8}}
 expect(isBrushLibrary(lib)).toBe(false)
 const erased=fixture(),e=erased.brushes[0].descriptor
 e.texture={id:asset,eraseId:asset,periodPx:8,strength:.5,application:{mode:'multiply',soft:false},patternSize:{width:8,height:8}}
 expect(isBrushLibrary(erased)).toBe(false)
})

it('keeps the Hatching mask-noise revision204 closed against a texture',()=>{
 const lib=fixture(),d=lib.brushes[0].descriptor
 d.version=204
 d.tip={kind:'procedural',hardness:1,aspect:1,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'ellipse',horizontalFade:.5,verticalFade:.5,antialias:false},autoNoise:{version:1,density:.44,randomness:1}}
 expect(isBrushLibrary(lib)).toBe(true)
 d.texture={id:asset,periodPx:8,strength:.5,application:{mode:'multiply',soft:false},patternSize:{width:8,height:8}}
 expect(isBrushLibrary(lib)).toBe(false)
})
