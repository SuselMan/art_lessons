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
 b.behavior!.modulations.grainDepth=[{control:'kritaTiltY',minimum:0,jitter:0}];expect(isBrushLibrary(l)).toBe(true)
 b.texture.application!.mode='subtract';expect(isBrushLibrary(l)).toBe(true)
 b.texture.application!.mode='height';expect(isBrushLibrary(l)).toBe(true)
 Reflect.set(b.texture.application!,'mode','unknown');expect(isBrushLibrary(l)).toBe(false)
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
import{hasCloneProjection149Scope}from'@grafetto/shared'
it('uses canonical projection scope with texture and never admits it as old versions',()=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor,id=`asset:${'c'.repeat(64)}` as const;b.version=219;b.clone={version:1,moveSourcePoint:true,source:'projectionCanvas',sourcePolicy:'canonical-begin-v1'};delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.texture={id,strength:.7,periodPx:8,patternSize:{width:8,height:8},application:{mode:'subtract',soft:false}};l.assets=[{id,size:8,file:`${'c'.repeat(64)}.bin`}]
 expect(isBrushLibrary(l)).toBe(true);expect(hasCloneProjection149Scope(b)).toBe(true);expect(brushPreparationPlan(b).capabilities).toContain('cloneBrush');expect(brushPreparationResources(b)).toEqual(expect.arrayContaining([expect.objectContaining({id,grain:true})]))
 b.version=149;expect(isBrushLibrary(l)).toBe(false);b.version=218;expect(isBrushLibrary(l)).toBe(false);b.version=219;delete b.clone.sourcePolicy;expect(isBrushLibrary(l)).toBe(false)
})
it('sends textured coverage and frozen source to projection Clone',()=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor,id=`asset:${'d'.repeat(64)}` as const;b.version=219;b.clone={version:1,moveSourcePoint:true,source:'projectionCanvas',sourcePolicy:'canonical-begin-v1'};delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.texture={id,strength:.7,periodPx:8,patternSize:{width:8,height:8},application:{mode:'subtract',soft:false}};installBrushPixels(id,new Uint8Array(64).fill(128))
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),painter=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1}as unknown as BrushContext)
 const buffer=()=>({width:64,height:64,texture:{},beginDraw(){},beginReplaceDraw(){},clear(){},endDraw(){},copyRegionInto(){}}as unknown as AccumulationBuffer),coverage=buffer(),tileBuffer=buffer(),target={resolveForPaint:()=>[{originX:0,originY:0,buffer:tileBuffer,contentRect:null}],markContentPainted:vi.fn()}as unknown as ILayerBuffer
 const binding={layerId:'l',userId:'u',strokeId:'s',targetGeneration:1,prefixKey:'p',begin:{kind:'canonical' as const,firstOpId:'first',seq:1}},frozen={capability:'cloneProjection149',target,binding,assertCurrent:vi.fn()},scratch={canonicalSource:frozen,getOrCreate:()=>({original:buffer(),coverage}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0}as unknown as BehaviorScratch
 const execution=brushExecutionContext(undefined,{version:1,clone:{x:0,y:0,offsetX:1,offsetY:2},projection:[]}),runtime={capability:'cloneProjection149' as const,binding},draw=vi.spyOn(gl,'drawArrays'),uniform=vi.spyOn(gl,'uniform4f'),clone=vi.spyOn(CloneBrushPass.prototype,'paint').mockImplementation(()=>{})
 painter.initGL();try{const resources=brushPreparationResources(b);for(const r of resources)painter.prepareTexture(resources,r);painter.prepareClone()
 const dab={x:10,y:10,size:4,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0};painter.paint(target,[dab],{sizeMultiplier:1}as PencilPreset,{brush:b,pressure:{size:false,opacity:false}},[1,0,0],scratch,undefined,execution,runtime)
 expect(frozen.assertCurrent).toHaveBeenCalled();expect(uniform.mock.calls.some(([location,code])=>location.name==='u_textureApplication'&&code===2)).toBe(true);expect(clone).toHaveBeenCalledTimes(1);expect(clone.mock.calls[0][2]).toBe(coverage);expect(clone.mock.calls[0][9]).toBe(frozen);expect(draw.mock.invocationCallOrder[0]).toBeLessThan(clone.mock.invocationCallOrder[0])
 }finally{clone.mockRestore();uniform.mockRestore();draw.mockRestore();painter.destroy()}
})
it('admits textured Reset220 with its exact reset contract',()=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor,id=`asset:${'e'.repeat(64)}` as const;b.version=220;b.clone={version:1,moveSourcePoint:true,resetSourcePoint:true};delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.texture={id,strength:.7,periodPx:8,patternSize:{width:8,height:8},application:{mode:'multiply',soft:false}};l.assets=[{id,size:8,file:`${'e'.repeat(64)}.bin`}]
 expect(isBrushLibrary(l)).toBe(true);expect(brushPreparationResources(b)).toEqual(expect.arrayContaining([expect.objectContaining({id,grain:true})]))
 b.version=213;expect(isBrushLibrary(l)).toBe(false);b.version=218;expect(isBrushLibrary(l)).toBe(false);b.version=220;b.clone.moveSourcePoint=false;expect(isBrushLibrary(l)).toBe(false)
})
import{hasCloneHealing152Scope}from'@grafetto/shared'
it('admits scalar texture for local and projected Healing only in version221',()=>{
 for(const projection of [false,true]){const l=scatterLibrary148(),b=l.brushes[0].descriptor,id=`asset:${'f'.repeat(64)}` as const;b.version=221;b.clone={version:1,moveSourcePoint:true,healing:'lab-ratio-v1',sourcePolicy:'canonical-begin-v1',...(projection?{source:'projectionCanvas' as const}:{})};delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
  b.texture={id,strength:.7,periodPx:8,patternSize:{width:8,height:8},application:{mode:'multiply',soft:false}};l.assets=[{id,size:8,file:`${'f'.repeat(64)}.bin`}];expect(hasCloneHealing152Scope(b)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
  b.version=152;expect(isBrushLibrary(l)).toBe(false);b.version=221;b.clone.healing=undefined;expect(isBrushLibrary(l)).toBe(false)
 }
})
it.each([['darken',3],['overlay',4],['linearDodge',5],['linearBurn',6],['colorDodge',7],['colorBurn',8],['hardMixPhotoshop',9],['hardMixSofterPhotoshop',10]] as const)('prepares and uses native scalar alpha mode %s in Clone coverage',(mode,code)=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor,id=`asset:${'9'.repeat(64)}` as const;b.version=218;b.clone={version:1,moveSourcePoint:true};delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.texture={id,strength:.7,periodPx:8,patternSize:{width:8,height:8},application:{mode,soft:false}};l.assets=[{id,size:8,file:`${'9'.repeat(64)}.bin`}];expect(isBrushLibrary(l)).toBe(true);expect(brushPreparationPlan(b).capabilities).toContain('stampEffects');installBrushPixels(id,new Uint8Array(64).fill(128))
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),painter=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1}as unknown as BrushContext)
 const buffer=()=>({width:64,height:64,texture:{},beginDraw(){},beginReplaceDraw(){},clear(){},endDraw(){},copyRegionInto(){}}as unknown as AccumulationBuffer),coverage=buffer(),tileBuffer=buffer(),scratch={getOrCreate:()=>({original:buffer(),coverage}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0}as unknown as BehaviorScratch,target={resolveForPaint:()=>[{originX:0,originY:0,buffer:tileBuffer,contentRect:null}],markContentPainted:vi.fn()}as unknown as ILayerBuffer
 const execution=brushExecutionContext(undefined,{version:1,clone:{x:0,y:0,offsetX:1,offsetY:2}}),uniform=vi.spyOn(gl,'uniform4f'),clone=vi.spyOn(CloneBrushPass.prototype,'paint').mockImplementation(()=>{})
 painter.initGL();try{const resources=brushPreparationResources(b);for(const r of resources)painter.prepareTexture(resources,r);painter.prepareClone();painter.prepareStampEffects()
 const dab={x:10,y:10,size:4,pressure:.5,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0};painter.paint(target,[dab],{sizeMultiplier:1}as PencilPreset,{brush:b,pressure:{size:false,opacity:false}},[1,0,0],scratch,undefined,execution)
 expect(uniform.mock.calls.some(([location,value])=>location.name==='u_textureApplication'&&value===code)).toBe(true);expect(clone).toHaveBeenCalledTimes(1);expect(clone.mock.calls[0][2]).toBe(coverage)
 }finally{clone.mockRestore();uniform.mockRestore();painter.destroy()}
})
