import {DIGITAL_BRUSHES} from '../presets/digitalBrushPresets'
import{it,expect}from'vitest'
import type{BrushDescriptor,Dab}from'@grafetto/shared'
import{BrushBehaviorPainter,type BehaviorScratch}from'./BrushBehaviorPainter'
import type{BrushContext}from'./BrushPainter'
import type{PencilPreset}from'../presets/pencilPresets'
import{beginBrushBehavior}from'../presets/brushBehavior'
import{brushExecutionContext}from'../presets/brushExecutionContext'
it('admits a captured source on first paint and rejects replacing it mid-gesture before GL',()=>{
 const context=brushExecutionContext(undefined,{version:1,clone:{x:1,y:2,offsetX:3,offsetY:4}}),dab={x:0,y:0,pressure:1,opacity:1,angle:0}as Dab
 const painter=new BrushBehaviorPainter({}as BrushContext,()=>{throw Error('unused')},()=>{throw Error('unused')},()=>{},()=>{throw Error('admitted-before-GL')})
 const brush={tip:{kind:'round'},clone:{version:1,moveSourcePoint:true},behavior:{version:2}}as BrushDescriptor,scratch={}as BehaviorScratch
 const paint=()=>painter.paint({resolveForPaint:()=>[],markContentPainted:()=>{}},[dab],{}as PencilPreset,brush,{size:true,opacity:true},[0,0,0],scratch,false,undefined,context)
 expect(paint).toThrow('admitted-before-GL')
 scratch.brushBehavior=beginBrushBehavior(dab)
 expect(paint).toThrow('sources changed')
 scratch.brushBehavior=beginBrushBehavior(dab,context)
 expect(paint).toThrow('admitted-before-GL')
})

it('rejects malformed Pixel233 before touching painter resources',()=>{
 const painter=new BrushBehaviorPainter({}as BrushContext,()=>{throw Error('resource touched')},()=>{throw Error('resource touched')},()=>{},()=>{throw Error('resource touched')})
 const scratch={}as BehaviorScratch,brush={version:233,tip:{kind:'round'}}as BrushDescriptor
 expect(()=>painter.paint({}as never,[],{}as PencilPreset,brush,{size:true,opacity:true},[0,0,0],scratch)).toThrow('Invalid Pixel233 scope')
 expect(scratch).toEqual({})
})

it('passes a 20px Pixel233 dab with a 0.2px minor axis through the painter',()=>{
 const gl=new Proxy({}, {get:(_t,key)=>key==='getShaderParameter'||key==='getProgramParameter'?()=>true:key==='getAttribLocation'?()=>0:key==='getExtension'?()=>null:()=>({})})
 const painter=new BrushBehaviorPainter({gl,paper:{}}as unknown as BrushContext,()=>{throw Error('unexpected tip')},()=>{throw Error('unexpected grain')},()=>{},()=>()=>{})
 const brush={...DIGITAL_BRUSHES[0],paperInteraction:0,version:233,tip:{kind:'procedural',profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false},hardness:1,aspect:100,angle:0,rotation:'fixed'},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}as BrushDescriptor
 const dab={x:20,y:20,size:20,pressure:1,opacity:1,angle:0,aspectRatio:100,tiltX:0,tiltY:0,t:0}as Dab
 const scratch={}as BehaviorScratch
 expect(()=>painter.paint({resolveForPaint:()=>{throw Error('thin stamp admitted')},markContentPainted:()=>{}},[dab],{sizeMultiplier:.01}as PencilPreset,brush,{size:true,opacity:true},[0,0,0],scratch)).toThrow('thin stamp admitted')
})
