import{it,expect,beforeAll,vi}from'vitest'
import{readFileSync}from'node:fs'
import type{BrushDescriptor,Dab}from'@grafetto/shared'
import{MYPAINT_SCHEMA}from'@grafetto/shared'
import{mypaint177}from'../../../../../../packages/shared/src/mypaintTimer177.testFixture'
import{prepareMyPaintKernel}from'../presets/mypaintKernel'
import{MyPaintStrokePainter}from'./MyPaintStrokePainter'
import type{BehaviorScratch}from'./BrushBehaviorPainter'
import type{ILayerBuffer}from'../buffers/ILayerBuffer'

beforeAll(async()=>{const bytes=readFileSync(new URL('../../../../public/brush-kernels/mypaint-1.6.1.wasm',import.meta.url)),old=globalThis.fetch;globalThis.fetch=vi.fn(async()=>new Response(bytes));try{await prepareMyPaintKernel()}finally{globalThis.fetch=old}})
function draw(version:number,base:number,points:[number,number][],reset:boolean,chunks:number,colorize=0,initialAlpha=255,opacity=1,passes=1,outer=true){
 const side=64,data=new Uint8Array(side*side*4).fill(initialAlpha)
 const buffer={contentRevision:0,width:side,height:side,readPixelsRegion(x:number,y:number,w:number,h:number){const out=new Uint8Array(w*h*4);for(let i=0;i<h;i++)out.set(data.subarray(((y+i)*side+x)*4,((y+i)*side+x+w)*4),i*w*4);return out},writePixelsRegion(x:number,y:number,w:number,h:number,v:Uint8Array){this.contentRevision++;for(let i=0;i<h;i++)data.set(v.subarray(i*w*4,(i+1)*w*4),((y+i)*side+x)*4)}}
 const target={resolveForPaint:()=>[{buffer,originX:0,originY:0}],resolveExistingForPaint:()=>[{buffer,originX:0,originY:0}],markContentPainted:()=>{}}as unknown as ILayerBuffer
 const id=MYPAINT_SCHEMA.settings.find(x=>x.name==='eraser')!.id
 const brush={version,model:'stamp',paperInteraction:0,tip:{kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}},mypaint:{version:1,kernel:'libmypaint-1.6.1',baseRadius:4,erase:outer,...(version===255?{kritaEraseResetBase:reset}:{}),settings:[{id,base,inputs:[{id:0,points}]},{id:MYPAINT_SCHEMA.settings.find(x=>x.name==='colorize')!.id,base:colorize,inputs:[]}]}}as unknown as BrushDescriptor
 const dabs=Array.from({length:12*passes},(_,i)=>({x:10+(i%12)*3,y:32,size:8,pressure:.5,opacity,tiltX:0,tiltY:0,sourceTime:i*16})as Dab),scratch={}as BehaviorScratch,painter=new MyPaintStrokePainter(),execution={brushRandom:{version:1 as const,strokeSeed:5,sequentialSeed:1}}
 try{for(let i=0;i<dabs.length;i+=chunks)painter.paint(target,dabs.slice(i,i+chunks),brush,[1,0,0],{size:true,opacity:true},scratch,execution,i+chunks>=dabs.length);return data}finally{scratch.brushNative?.destroy();painter.destroy()}
}
it('external erase ignores internal eraser mappings, preserving old replay and chunks',()=>{
 const zero:[[number,number],[number,number]]=[[0,0],[1,0]],negative:[[number,number],[number,number]]=[[0,-1],[1,-1]]
 const external=draw(255,.3,negative,true,12)
 expect(external.some((v,i)=>i%4===3&&v<255)).toBe(true)
 expect(draw(255,.3,zero,true,12)).toEqual(external)
 expect(draw(255,.3,negative,true,1)).toEqual(external)
 expect(draw(255,.3,negative,false,12)).toEqual(external)
 expect(draw(55,.3,negative,true,12)).not.toEqual(external)
},15000)
it('Krita mask suppresses erasure at full colorize',()=>{
 const pixels=draw(255,0,[[0,0],[1,0]],true,12,1)
 expect(pixels.every(v=>v===255)).toBe(true)
})
it('rejects direct runtime use with an unsupported compositor before touching state',()=>{
 const brush=mypaint177();brush.version=255;delete brush.behavior!.timing;delete brush.behavior!.spacing;delete brush.mypaint!.surfacePolicy;brush.mypaint!.settings=[];brush.mypaint!.erase=true;brush.mypaint!.kritaEraseResetBase=true;brush.behavior!.rendering!.blendMode='multiply'
 const painter=new MyPaintStrokePainter(),destroy=vi.fn(),scratch={brushNative:{destroy}}as unknown as BehaviorScratch
 try{expect(()=>painter.paint({}as ILayerBuffer,[],brush,[1,0,0],{size:true,opacity:true},scratch)).toThrow('Invalid MyPaint external erase255 policy');expect(destroy).not.toHaveBeenCalled()}finally{painter.destroy()}
})

it('composites overlapping partial erasures on translucent white without depositing red',()=>{
 const points:[number,number][]=[[0,0],[1,0]]
 const once=draw(255,.5,points,true,12,0,128,.4)
 const twice=draw(255,.5,points,true,24,0,128,.4,2)
 let stronger=false
 for(let i=0;i<twice.length;i+=4){
  const alpha=twice[i+3]
  expect(Array.from(twice.subarray(i,i+3))).toEqual([alpha,alpha,alpha])
  expect(alpha).toBeLessThanOrEqual(128)
  if(alpha<once[i+3]&&alpha>0)stronger=true
 }
 expect(stronger).toBe(true)
 expect(draw(255,1,points,false,1,0,128,.4,2)).toEqual(twice)
 const internal=draw(55,.5,points,false,12,0,128,.4,1,false)
 expect(internal.some((red,i)=>i%4===0&&red>internal[i+1])).toBe(true)
})
