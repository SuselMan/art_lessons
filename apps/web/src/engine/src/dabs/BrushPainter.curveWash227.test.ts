import{it,expect,vi}from'vitest'
import{scatterLibrary148}from'../../../../../../packages/shared/src/sensorScatter148.testFixture'
import{isBrushLibrary}from'@grafetto/shared'
import{BrushPainter,type BrushContext}from'./BrushPainter'
import{RequestWashBatch}from'./RequestWashBatch'
import{SketchLineBatch}from'./SketchLineBatch'
import{MockGL}from'../../testing/mockGL'
import{TiledLayerBuffer}from'../buffers/TiledLayerBuffer'
import type{AccumulationBuffer}from'../buffers/AccumulationBuffer'
import type{BehaviorScratch}from'./BrushBehaviorPainter'
import type{PencilPreset}from'../presets/pencilPresets'
it('Curve Wash renders one grouped request before alpha-darken and releases bounded request and rollback leases',()=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor;b.version=227;delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations;b.curveTrace={version:2,history:3,smoothing:false,connect:true,opacity:.4};b.behavior!.rendering!.accumulation='alphaDarken';expect(isBrushLibrary(l)).toBe(true)
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),leases:{released:boolean}[]=[]
 const buffer=(width=64,height=64)=>({width,height,texture:gl.createTexture(),beginDraw:vi.fn(),beginReplaceDraw:vi.fn(),endDraw:vi.fn(),clear:vi.fn(),copyRegionInto:vi.fn()})as unknown as AccumulationBuffer
 const acquire=vi.fn((width:number,height:number)=>{const rec={released:false};leases.push(rec);return{buffer:buffer(width,height),assertCurrent(){if(rec.released)throw Error('retired')},release(){rec.released=true}}})
 const p=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1,acquireSprayScratch:acquire}as unknown as BrushContext);p.initGL();p.prepareRecordedStampResources(b);p.prepareBristleWash()
 const coverage=buffer(),scratch={getOrCreate:()=>({original:buffer(),coverage}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0}as unknown as BehaviorScratch,target=Object.assign(Object.create(TiledLayerBuffer.prototype)as TiledLayerBuffer,{coarseWorldSize:()=>({w:64,h:64}),resolveForPaint:()=>[{originX:0,originY:0,buffer:buffer(),contentRect:null}],markContentPainted:vi.fn()})
 const raster=vi.spyOn(SketchLineBatch.prototype,'paintCurves'),transfer=vi.spyOn(RequestWashBatch.prototype,'transfer'),dab={x:10,y:10,size:4,pressure:.5,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,sourceTime:0,t:0}
 try{p.paint(target,[dab,{...dab,x:20,t:1,sourceTime:1},{...dab,x:30,y:20,t:2,sourceTime:2},{...dab,x:40,t:3,sourceTime:3}],{sizeMultiplier:1}as PencilPreset,{brush:b,pressure:{size:false,opacity:false}},[1,0,0],scratch);expect(raster).toHaveBeenCalled();expect(transfer).toHaveBeenCalled();expect(leases.length%5).toBe(0);expect(leases.every(x=>x.released)).toBe(true);expect(target.markContentPainted).toHaveBeenCalled()}finally{raster.mockRestore();transfer.mockRestore();p.destroy()}
})
it('retries the same input after a partial lease failure without repeating accepted requests',()=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor;b.version=227;delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations;b.curveTrace={version:2,history:3,smoothing:false,connect:true,opacity:.4};b.behavior!.rendering!.accumulation='alphaDarken'
 const dab={x:10,y:10,size:4,pressure:.5,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,sourceTime:0,t:0},input=[dab,{...dab,x:20,t:1,sourceTime:1},{...dab,x:30,y:20,t:2,sourceTime:2},{...dab,x:40,t:3,sourceTime:3}]
 function run(fail:boolean){
  const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),released:{released:boolean}[]=[],buffer=(width=64,height=64)=>({width,height,texture:gl.createTexture(),beginDraw:vi.fn(),beginReplaceDraw:vi.fn(),endDraw:vi.fn(),clear:vi.fn(),copyRegionInto:vi.fn()})as unknown as AccumulationBuffer
  let attempts=0;const acquire=vi.fn((width:number,height:number)=>{if(fail&&++attempts===7)throw Error('temporary lease failure');const rec={released:false};released.push(rec);return{buffer:buffer(width,height),assertCurrent(){if(rec.released)throw Error('retired')},release(){rec.released=true}}})
  const p=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1,acquireSprayScratch:acquire}as unknown as BrushContext);p.initGL();p.prepareRecordedStampResources(b);p.prepareBristleWash()
  const coverage=buffer(),original=buffer(),scratch={getOrCreate:()=>({original,coverage}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0}as unknown as BehaviorScratch,target=Object.assign(Object.create(TiledLayerBuffer.prototype)as TiledLayerBuffer,{coarseWorldSize:()=>({w:64,h:64}),resolveForPaint:()=>[{originX:0,originY:0,buffer:buffer(),contentRect:null}],markContentPainted:vi.fn()})
  const transfer=vi.spyOn(RequestWashBatch.prototype,'transfer'),paint=()=>p.paint(target,input,{sizeMultiplier:1}as PencilPreset,{brush:b,pressure:{size:false,opacity:false}},[1,0,0],scratch)
  try{if(fail){expect(paint).toThrow('temporary lease failure');expect(scratch.brushBehavior!.curveWashPending!.offset).toBeGreaterThan(0);scratch.brushBehavior=structuredClone(scratch.brushBehavior)}paint();expect(scratch.brushBehavior!.curveWashPending).toBeUndefined();expect(released.every(x=>x.released)).toBe(true);return{state:structuredClone(scratch.brushBehavior),transfers:transfer.mock.calls.length}}finally{transfer.mockRestore();p.destroy()}
 }
 expect(run(true)).toEqual(run(false))
})
it('a failure after drawing begins rolls back published tiles before retry',()=>{
 const l=scatterLibrary148(),b=l.brushes[0].descriptor;b.version=227;delete b.scatter;delete b.behavior!.scatter;delete b.behavior!.modulations;b.curveTrace={version:2,history:3,smoothing:false,connect:true,opacity:.4};b.behavior!.rendering!.accumulation='alphaDarken'
 const backups:AccumulationBuffer[]=[]
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),buffer=(width=64,height=64)=>({width,height,texture:gl.createTexture(),beginDraw:vi.fn(),beginReplaceDraw:vi.fn(),endDraw:vi.fn(),clear:vi.fn(),copyRegionInto:vi.fn()})as unknown as AccumulationBuffer,acquire=(width:number,height:number)=>{const lease=buffer(width,height);backups.push(lease);return{buffer:lease,assertCurrent(){},release(){}}}
 const p=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1,acquireSprayScratch:acquire}as unknown as BrushContext);p.initGL();p.prepareRecordedStampResources(b);p.prepareBristleWash()
 const scratch={getOrCreate:()=>({original:buffer(),coverage:buffer()}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0}as unknown as BehaviorScratch,target=Object.assign(Object.create(TiledLayerBuffer.prototype)as TiledLayerBuffer,{coarseWorldSize:()=>({w:64,h:64}),resolveForPaint:()=>[{originX:0,originY:0,buffer:buffer(),contentRect:null}],markContentPainted:vi.fn()}),dab={x:10,y:10,size:4,pressure:.5,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,sourceTime:0,t:0},input=[dab,{...dab,x:20,t:1,sourceTime:1},{...dab,x:30,y:20,t:2,sourceTime:2},{...dab,x:40,t:3,sourceTime:3}],paint=()=>p.paint(target,input,{sizeMultiplier:1}as PencilPreset,{brush:b,pressure:{size:false,opacity:false}},[1,0,0],scratch)
 const transfer=vi.spyOn(RequestWashBatch.prototype,'transfer').mockImplementationOnce(()=>{throw Error('draw failed')})
 try{expect(paint).toThrow('draw failed');expect(scratch.brushBehavior!.curveWashPending!.poisoned).toBeUndefined();expect(backups[3].copyRegionInto).toHaveBeenCalled();expect(backups[4].copyRegionInto).toHaveBeenCalled();expect(paint()).toBeUndefined();expect(scratch.brushBehavior!.curveWashPending).toBeUndefined()}finally{transfer.mockRestore();p.destroy()}
})
