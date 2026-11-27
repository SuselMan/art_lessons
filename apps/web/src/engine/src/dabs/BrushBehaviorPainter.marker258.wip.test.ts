import { expect, it } from 'vitest'
import type { BrushDescriptor, Dab } from '@grafetto/shared'
import { BrushBehaviorPainter, type BehaviorScratch } from './BrushBehaviorPainter'
import type { BrushContext } from './BrushPainter'
import type { PencilPreset } from '../presets/pencilPresets'
import { DIGITAL_BRUSHES } from '../presets/digitalBrushPresets'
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
 const brush:BrushDescriptor={...DIGITAL_BRUSHES[0],version:258,model:'stamp',scatter:undefined,flow:1,flowPer:'stamp',paperInteraction:0,tip:{kind:'procedural',profile:{kind:'circleBand',antialias:true},hardness:1,aspect:1,angle:0,rotation:'fixed'},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'maxAlpha',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
 const scratch={} as BehaviorScratch
 const target={resolveForPaint:()=>[],markContentPainted:()=>{}}
 const dab=(x:number,size:number,scale:number):Dab=>({x,y:20,size:size*scale,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0,markerSourceSize:size,markerSourceScale:scale})
 const paint=(d:Dab)=>painter.paint(target,[d],{sizeMultiplier:1}as PencilPreset,brush,{size:true,opacity:true},[1,0,0],scratch)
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
 expect(scratch.brushBehavior?.previousCoverageCircle?.x).toBe(10)
 expect(scratch.brushBehavior?.previous?.x).toBe(10)
 paint(dab(20,30,.01))
 expect(scratch.brushBehavior?.previousCoverageCircle?.x).toBe(10)
 expect(scratch.brushBehavior?.previous?.x).toBe(10)
 paint(dab(30,.1,1))
 expect(scratch.brushBehavior?.previousCoverageCircle?.x).toBe(30)
 expect(scratch.brushBehavior?.previous?.x).toBe(30)
 painter.destroy()
})
