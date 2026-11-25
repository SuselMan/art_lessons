import{installBrushPixels}from'./importedBrushes'
import{it,expect}from'vitest'
import{hasCloneTexture218Scope,isBrushLibrary}from'@grafetto/shared'
import{scatterLibrary148}from'../../../../../../packages/shared/src/sensorScatter148.testFixture'
import{brushPreparationResources,brushPreparationPlan}from'../dabs/BrushPreparation'
import{brushTextureApplication}from'../dabs/brushTextureApplication'
it('accepts a root Clone with scalar texture and prepares its real pattern resource',()=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor,id=`asset:${'a'.repeat(64)}` as const;b.version=218;b.clone={version:1,moveSourcePoint:true};delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.texture={id,strength:.7,periodPx:8,patternSize:{width:4,height:8},application:{mode:'multiply',soft:false},offset:{x:0,y:0,randomX:false,randomY:false}}
 l.assets=[{id,size:8,file:`${'a'.repeat(64)}.bin`}]
 expect(hasCloneTexture218Scope(b)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
 expect(brushPreparationPlan(b).capabilities).toContain('cloneBrush');expect(brushPreparationResources(b)).toEqual(expect.arrayContaining([expect.objectContaining({id,grain:true})]))
 installBrushPixels(id,new Uint8Array(64).fill(128));const actual=brushTextureApplication(b.texture,1,0,0),none=brushTextureApplication(undefined,1,0,0);expect(actual).not.toEqual(none)
 b.behavior!.modulations={grainDepth:[{control:'off',minimum:0,jitter:0,combine:{mode:'sum',constant:.7,scaling:[{control:'pressure',minimum:0,jitter:0},{control:'tiltElevation',minimum:0,jitter:0}],additive:[]}}]};expect(isBrushLibrary(l)).toBe(true)
 b.texture.application!.mode='subtract';expect(isBrushLibrary(l)).toBe(true)
 b.texture.application!.mode='overlay';expect(isBrushLibrary(l)).toBe(false)
})
import{vi}from'vitest'
import{BrushPainter,type BrushContext}from'../dabs/BrushPainter'
import{CloneBrushPass}from'../dabs/CloneBrushPass'
import{MockGL}from'../../testing/mockGL'
import{brushExecutionContext}from'./brushExecutionContext'
import type{ILayerBuffer}from'../buffers/ILayerBuffer'
import type{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import type{BehaviorScratch}from'../dabs/BrushBehaviorPainter'
import type{PencilPreset}from'./pencilPresets'
it('sends textured coverage to Clone after drawing the stamp',()=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor,id=`asset:${'b'.repeat(64)}` as const;b.version=218;b.clone={version:1,moveSourcePoint:true};delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.texture={id,strength:.7,periodPx:8,patternSize:{width:8,height:8},application:{mode:'multiply',soft:false}};b.behavior!.modulations={grainDepth:[{control:'pressure',minimum:0,jitter:0,curve:[[0,0],[1,1]]}]};installBrushPixels(id,new Uint8Array(64).fill(128))
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),painter=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1}as unknown as BrushContext)
 const buffer=()=>({width:64,height:64,texture:{},beginDraw(){},beginReplaceDraw(){},clear(){},endDraw(){},copyRegionInto(){}}as unknown as AccumulationBuffer),coverage=buffer(),tileBuffer=buffer(),scratch={getOrCreate:()=>({original:buffer(),coverage}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0}as unknown as BehaviorScratch,target={resolveForPaint:()=>[{originX:0,originY:0,buffer:tileBuffer,contentRect:null}],markContentPainted:vi.fn()}as unknown as ILayerBuffer
 const execution=brushExecutionContext(undefined,{version:1,clone:{x:0,y:0,offsetX:1,offsetY:2}}),draw=vi.spyOn(gl,'drawArrays'),uniform=vi.spyOn(gl,'uniform4f'),uniform1=vi.spyOn(gl,'uniform1f'),clone=vi.spyOn(CloneBrushPass.prototype,'paint').mockImplementation(()=>{})
 painter.initGL();try{const resources=brushPreparationResources(b);for(const r of resources)painter.prepareTexture(resources,r);painter.prepareClone()
 const dab={x:10,y:10,size:4,pressure:.25,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0};painter.paint(target,[dab],{sizeMultiplier:1}as PencilPreset,{brush:b,pressure:{size:false,opacity:false}},[1,0,0],scratch,undefined,execution)
 expect(draw).toHaveBeenCalled();expect(uniform1.mock.calls.some(([location,value])=>location.name==='u_texStrength'&&Math.abs(value-.175)<1e-9)).toBe(true);expect(uniform.mock.calls.some(([location,code])=>location.name==='u_textureApplication'&&code===1)).toBe(true);expect(clone).toHaveBeenCalledTimes(1);expect(clone.mock.calls[0][2]).toBe(coverage);expect(draw.mock.invocationCallOrder[0]).toBeLessThan(clone.mock.invocationCallOrder[0]);expect(target.markContentPainted).toHaveBeenCalled()
 }finally{clone.mockRestore();draw.mockRestore();uniform.mockRestore();uniform1.mockRestore();painter.destroy()}
})
