import{it,expect,vi}from'vitest'
import{isBrushLibrary,hasHatchingTexture222Scope}from'@grafetto/shared'
import{scatterLibrary148}from'../../../../../../packages/shared/src/sensorScatter148.testFixture'
import{installBrushPixels}from'./importedBrushes'
import{brushPreparationResources,brushPreparationPlan}from'../dabs/BrushPreparation'
import{BrushPainter,type BrushContext}from'../dabs/BrushPainter'
import{MockGL}from'../../testing/mockGL'
import{hatchingStampFragment}from'../raster/brushHatchingShader'
import{createBrushStampFragment}from'../raster/brushBehaviorShaders'
import type{ILayerBuffer}from'../buffers/ILayerBuffer'
import type{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import type{BehaviorScratch}from'../dabs/BrushBehaviorPainter'
import type{PencilPreset}from'./pencilPresets'
const modes=[['darken',3],['overlay',4],['linearDodge',5],['linearBurn',6],['colorDodge',7],['colorBurn',8],['hardMixPhotoshop',9],['hardMixSofterPhotoshop',10],['height',11],['linearHeight',12],['heightPhotoshop',13],['linearHeightPhotoshop',14]] as const
it('applies extended alpha to the mask before hatching coverage',()=>{const shader=hatchingStampFragment(createBrushStampFragment(true,true,true,true));expect(shader).toContain('brushTextureAlphaExtended');expect(shader.indexOf('shape=brushTextureAlpha(shape,')).toBeLessThan(shader.indexOf('shape*=hatch;'));expect(shader.indexOf('shape*=hatch;')).toBeLessThan(shader.indexOf('float amount = shape * v_opacity;'))})
// KisTextureOption routes Height enums 12..15 through the same masking
// composite factory as the scalar alpha operations for every brush-based op.
it.each(modes.slice(8))('accepts Hatching222 height alpha texture %s',(mode)=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor,id=`asset:${'8'.repeat(64)}` as const;b.version=222;delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.hatching={version:1,angle:0,separation:8,thickness:2,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true};b.texture={id,strength:.7,periodPx:8,patternSize:{width:8,height:8},application:{mode,soft:false}};l.assets=[{id,size:8,file:`${'8'.repeat(64)}.bin`}]
 expect(hasHatchingTexture222Scope(b)).toBe(true);expect(isBrushLibrary(l)).toBe(true);b.version=47;expect(isBrushLibrary(l)).toBe(false)
})
it.each(modes)('prepares and renders Hatching alpha texture %s',(mode,code)=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor,id=`asset:${'8'.repeat(64)}` as const;b.version=222;delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations
 b.hatching={version:1,angle:0,separation:8,thickness:2,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true};b.texture={id,strength:.7,periodPx:8,patternSize:{width:8,height:8},application:{mode,soft:false}};l.assets=[{id,size:8,file:`${'8'.repeat(64)}.bin`}]
 expect(hasHatchingTexture222Scope(b)).toBe(true);expect(isBrushLibrary(l)).toBe(true);const plan=brushPreparationPlan(b);expect(plan.capabilities).toContain('hatching');installBrushPixels(id,new Uint8Array(64).fill(128))
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),p=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1}as unknown as BrushContext),buffer=()=>({width:64,height:64,texture:{},beginDraw(){},beginReplaceDraw(){},clear(){},endDraw(){},copyRegionInto(){}}as unknown as AccumulationBuffer),coverage=buffer(),target={resolveForPaint:()=>[{originX:0,originY:0,buffer:buffer(),contentRect:null}],markContentPainted:vi.fn()}as unknown as ILayerBuffer,scratch={getOrCreate:()=>({original:buffer(),coverage}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0}as unknown as BehaviorScratch
 p.initGL();try{const resources=brushPreparationResources(b);for(const r of resources)p.prepareTexture(resources,r);p.prepareHatching(true);const uniform=vi.spyOn(gl,'uniform4f'),draw=vi.spyOn(gl,'drawArrays'),dab={x:10,y:10,size:4,pressure:.5,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0}
 p.paint(target,[dab],{sizeMultiplier:1}as PencilPreset,{brush:b,pressure:{size:false,opacity:false}},[1,0,0],scratch);expect(uniform.mock.calls.some(([location,value])=>location.name==='u_textureApplication'&&value===code)).toBe(true);expect(draw).toHaveBeenCalled();expect(target.markContentPainted).toHaveBeenCalled();uniform.mockRestore();draw.mockRestore()
 }finally{p.destroy()}
 b.version=47;expect(isBrushLibrary(l)).toBe(false)
})
