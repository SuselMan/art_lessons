import { expect, it } from 'vitest'
import type { BrushDescriptor, Dab } from '@grafetto/shared'
import { BrushBehaviorPainter, type BehaviorScratch } from './BrushBehaviorPainter'
import type { BrushContext } from './BrushPainter'
import type { PencilPreset } from '../presets/pencilPresets'
import { beginBrushBehavior } from '../presets/brushBehavior'

it('does not advance the previous native circle for a rejected small dab',()=>{
 const gl=new Proxy({}, {get:(_t,key)=>{
   if(key==='getUniformLocation')return (_p:unknown,name:string)=>name
   if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true
   if(key==='getAttribLocation')return ()=>0
   if(key==='getExtension')return ()=>null
   if(String(key).startsWith('create'))return ()=>({})
   return ()=>{}
 }}) as WebGLRenderingContext
 const painter=new BrushBehaviorPainter({gl,quadBuf:()=>({}),paper:{texture:{},worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1} as unknown as BrushContext,()=>({})as WebGLTexture,()=>({})as WebGLTexture,()=>{},()=>()=>{})
 painter.initGL()
 const brush:BrushDescriptor={id:'imported-aaaaaaaaaaaaaaaaaaaaaaaa',version:258,model:'stamp',category:'paint',flow:1,flowPer:'stamp',paperInteraction:0,opacity:1,pressureSmoothingPx:0,spacing:.1,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],tip:{kind:'procedural',profile:{kind:'circleBand',antialias:true},hardness:1,aspect:1,angle:0,rotation:'fixed'},behavior:{version:2,spacing:{mode:'diameter',coefficient:.1,isotropic:true},rendering:{mode:'buildUp',blendMode:'normal',accumulation:'maxAlpha',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
 const scratch={} as BehaviorScratch
 const target={resolveForPaint:()=>[],markContentPainted:()=>{}}
 const dab=(x:number,size:number,scale:number):Dab=>({x,y:20,size:size*scale,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0,markerSourceSize:size,markerSourceScale:scale})
 const paint=(d:Dab)=>painter.paint(target,[d],{sizeMultiplier:1}as PencilPreset,brush,{size:true,opacity:true},[1,0,0],scratch)
 const forged=structuredClone(brush);forged.markerComposite='copy';forged.behavior!.rendering!.blendMode='multiply'
 expect(()=>painter.paint(target,[dab(1,.1,1)],{sizeMultiplier:1}as PencilPreset,forged,{size:true,opacity:true},[1,0,0],scratch)).toThrow(/Invalid Round Marker258 scope/)
 expect(scratch.brushBehavior).toBeUndefined()
 const missing=dab(5,.1,1);delete missing.markerSourceSize
 expect(()=>paint(missing)).toThrow(/requires canonical/)
 expect(scratch.brushBehavior).toBeUndefined()
 paint({...dab(5,30,.01),opacity:.2,angle:.7})
 expect(scratch.brushBehavior).toBeUndefined()
 const first={...dab(10,.1,1),opacity:1,angle:.3}
 paint(first)
 expect(scratch.brushBehavior?.opacity).toBe(1)
 expect(scratch.brushBehavior?.firstAngle).toBe(.3)
 expect(scratch.brushBehavior?.seed).toBe(beginBrushBehavior(first).seed)
 const other=structuredClone(brush);other.id='imported-bbbbbbbbbbbbbbbbbbbbbbbb'
 expect(()=>painter.paint(target,[first],{sizeMultiplier:1}as PencilPreset,other,{size:true,opacity:true},[1,0,0],scratch)).toThrow(/identity changed/)
 const legacy=structuredClone(brush);legacy.version=28
 expect(()=>painter.paint(target,[first],{sizeMultiplier:1}as PencilPreset,legacy,{size:true,opacity:true},[1,0,0],scratch)).toThrow(/identity changed/)
 brush.version=28
 expect(()=>paint(first)).toThrow(/identity changed/)
 brush.version=258
 const originalId=brush.id;brush.id='imported-bbbbbbbbbbbbbbbbbbbbbbbb'
 expect(()=>paint(first)).toThrow(/identity changed/)
 brush.id=originalId
 const originalCurve=brush.sizeByPressure;brush.sizeByPressure=[[0,.5],[1,.5]]
 expect(()=>paint(first)).toThrow(/identity changed/)
 brush.sizeByPressure=originalCurve
 const reorder=(value:unknown):unknown=>Array.isArray(value)?value.map(reorder):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).reverse().map(([k,v])=>[k,reorder(v)])):value
 const equivalent=reorder(brush) as BrushDescriptor
 expect(()=>painter.paint(target,[first],{sizeMultiplier:1}as PencilPreset,equivalent,{size:true,opacity:true},[1,0,0],scratch)).not.toThrow()
 expect(scratch.brushBehavior?.previousCoverageCircle?.x).toBe(10)
 expect(scratch.brushBehavior?.previous?.x).toBe(10)
 paint(dab(20,30,.01))
 expect(scratch.brushBehavior?.previousCoverageCircle?.x).toBe(10)
 expect(scratch.brushBehavior?.previous?.x).toBe(10)
 paint({...dab(30,.1,1),size:10})
 expect(scratch.brushBehavior?.previousCoverageCircle?.radius).toBe(.05)
 expect(scratch.brushBehavior?.previousCoverageCircle?.x).toBe(30)
 expect(scratch.brushBehavior?.previous?.x).toBe(30)
 painter.destroy()
})
