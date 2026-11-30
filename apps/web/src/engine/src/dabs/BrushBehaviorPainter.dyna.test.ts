import {expect,it} from 'vitest'
import type{BrushDescriptor,Dab} from '@grafetto/shared'
import {BrushBehaviorPainter,type BehaviorScratch} from './BrushBehaviorPainter'
import type{AccumulationBuffer} from '../buffers/AccumulationBuffer'
import type{BrushContext} from './BrushPainter'
import type{PencilPreset} from '../presets/pencilPresets'

/** One fake GL that records the polygon fans of the Dyna path. A fan upload
 * is the only vertex payload of more than 12 floats in this path, so every
 * such upload is one rasterised circle. Its mean vertex is the circle
 * centre, because the fan repeats only the first polygon point. */
const recordingGl=(stop:Error,onFan:(centre:{x:number;y:number})=>void)=>{
 const cache=new Map<string|number|symbol,unknown>()
 cache.set('FRAMEBUFFER_COMPLETE',9999)
 let upload:Float32Array|undefined
 const gl=new Proxy({}as Record<string,unknown>,{get(_target,key){
  if(cache.has(key))return cache.get(key)
  if(typeof key==='string'&&/^[A-Z][A-Z0-9_]*$/.test(key)){const value=cache.size+1;cache.set(key,value);return value}
  const fn=(_program?:unknown,...args:unknown[])=>{
   if(key==='getParameter')return new Int32Array(4)
   if(key==='checkFramebufferStatus')return cache.get('FRAMEBUFFER_COMPLETE')
   if(key==='getShaderParameter'||key==='getProgramParameter')return true
   if(key==='getAttribLocation')return 0
   if(key==='getUniformLocation')return (_p:unknown,name:string)=>name
   if(key==='bufferData'){const data=args[0];if(data instanceof Float32Array)upload=data;return undefined}
   if(key==='drawArrays'){
    const data=upload
    if(data&&data.length>12&&data.length%6===0){
     const points=new Map<string,{x:number;y:number}>()
     for(let i=0;i+1<data.length;i+=2){const key=`${data[i].toFixed(4)},${data[i+1].toFixed(4)}`;if(!points.has(key))points.set(key,{x:data[i],y:data[i+1]})}
     const list=[...points.values()],x=list.reduce((sum,p)=>sum+p.x,0)/list.length,y=list.reduce((sum,p)=>sum+p.y,0)/list.length
     onFan({x,y})
    }
    return undefined
   }
   return undefined
  }
  cache.set(key,fn)
  return fn
 }})
 return gl as unknown as WebGLRenderingContext
}

const dynaBrush=(twoCircles:boolean):BrushDescriptor=>({
 id:'dyna-test',version:210,model:'stamp',category:'digital',
 tip:{kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0} as BrushDescriptor['tip'],
 paperInteraction:0,spacing:.1,flow:1,flowPer:'pass',
 sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],
 pressureSmoothingPx:0,opacity:1,
 behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}},
 dyna:{version:2,mass:0,drag:.65,diameter:20,twoCircles}
})

const dab=(x:number):Dab=>({x,y:20,size:20,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:0})

/** Runs the real painter and returns the centres of the circles that reached
 * the canvas, in the order they were composited. */
const paintedCircles=(brush:BrushDescriptor,dabs:Dab[],expected:number)=>{
 const stop=new Error('Dyna circles captured')
 const centres:{x:number;y:number}[]=[]
 const gl=recordingGl(stop,centre=>{
  const last=centres.at(-1)
  if(last&&Math.abs(last.x-centre.x)<1e-6&&Math.abs(last.y-centre.y)<1e-6)return
  centres.push(centre)
  if(centres.length>=expected)throw stop
 })
 const ctx={gl,quadBuf:()=>({}),paper:{texture:{},worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1} as unknown as BrushContext
 const painter=new BrushBehaviorPainter(ctx,()=>({})as WebGLTexture,()=>({})as WebGLTexture,()=>{},()=>()=>{})
 painter.initGL()
 const buffer=()=>({width:64,height:64,texture:{},beginDraw(){},clear(){},endDraw(){},beginReplaceDraw(){},copyRegionInto(){}}) as unknown as AccumulationBuffer
 const scratch={getOrCreate:()=>({original:buffer(),coverage:buffer()}),brushCeiling:()=>buffer(),brushCeilingCopy:()=>buffer(),noteBrushEdgePx:()=>0} as unknown as BehaviorScratch
 const target={resolveForPaint:()=>[{originX:0,originY:0,buffer:buffer(),contentRect:null}],markContentPainted:()=>{}}
 try{painter.paint(target as never,dabs,{sizeMultiplier:1}as PencilPreset,brush,{size:true,opacity:true},[.8,.1,.2],scratch)}catch(error){if(error!==stop)throw error}
 return centres
}

it('draws both Dyna circles of a segment, the previous filtered position first',()=>{
 const centres=paintedCircles(dynaBrush(true),[dab(0),dab(10)],2)
 expect(centres.length).toBe(2)
 // The circle of the previous filtered position, then the circle of the
 // current one: the native second circle trails the first by one step.
 expect(centres[0].x).toBeCloseTo(0,6);expect(centres[0].y).toBeCloseTo(20,6)
 expect(centres[1].x).toBeGreaterThan(centres[0].x)
 expect(centres[1].x).toBeCloseTo(1.155,3);expect(centres[1].y).toBeCloseTo(20,6)
})

it('draws exactly one Dyna circle per segment without the native second circle',()=>{
 const centres=paintedCircles(dynaBrush(false),[dab(0),dab(10)],1)
 expect(centres.length).toBe(1)
 expect(centres[0].x).toBeCloseTo(0,6);expect(centres[0].y).toBeCloseTo(20,6)
})

it('keeps the historical single-circle batch behavior for version 1 records',()=>{
 const brush=dynaBrush(false)
 brush.dyna={version:1,mass:0,drag:.65,diameter:20}
 const centres=paintedCircles(brush,[dab(0),dab(10),dab(20)],2)
 expect(centres).toHaveLength(1)
 expect(centres[0].x).toBeCloseTo(1.155,3)
})
