import{it,expect,vi}from'vitest'
import{isBrushLibrary}from'@grafetto/shared'
import{scatterLibrary148}from'../../../../../../packages/shared/src/sensorScatter148.testFixture'
import{BrushPainter,type BrushContext}from'../dabs/BrushPainter'
import{MockGL}from'../../testing/mockGL'
import type{ILayerBuffer}from'../buffers/ILayerBuffer'
import type{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import type{BehaviorScratch}from'../dabs/BrushBehaviorPainter'
import type{PencilPreset}from'./pencilPresets'
it('ordinary hatching Erase reaches the eraser composite and has a closed scope',()=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor;b.version=224;delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.hatching={version:1,angle:0,separation:8,thickness:2,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true};b.behavior!.erase=true
 expect(isBrushLibrary(l)).toBe(true);b.behavior!.erase=false;expect(isBrushLibrary(l)).toBe(false);b.behavior!.erase=true
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),p=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1}as unknown as BrushContext),buffer=()=>({width:64,height:64,texture:{},beginDraw(){},beginReplaceDraw(){},clear(){},endDraw(){},copyRegionInto(){}}as unknown as AccumulationBuffer),coverage=buffer(),target={resolveForPaint:()=>[{originX:0,originY:0,buffer:buffer(),contentRect:null}],markContentPainted:vi.fn()}as unknown as ILayerBuffer,scratch={getOrCreate:()=>({original:buffer(),coverage}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0}as unknown as BehaviorScratch
 p.initGL();try{p.prepareHatching();const draw=vi.spyOn(gl,'drawArrays'),uniform=vi.spyOn(gl,'uniform1f'),dab={x:10,y:10,size:4,pressure:.5,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0};p.paint(target,[dab,dab],{sizeMultiplier:1}as PencilPreset,{brush:b,pressure:{size:false,opacity:false}},[1,0,0],scratch);expect(draw).toHaveBeenCalled();expect(uniform.mock.calls.some(([location,value])=>location.name==='u_erase'&&value===1)).toBe(true);expect(target.markContentPainted).toHaveBeenCalled()}finally{p.destroy()}
})
