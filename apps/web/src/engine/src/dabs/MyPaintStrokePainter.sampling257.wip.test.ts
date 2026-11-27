import{beforeAll,expect,it,vi}from'vitest'
import{readFileSync}from'node:fs'
import{MYPAINT_SCHEMA,isBrushLibrary}from'@grafetto/shared'
import type{Dab}from'@grafetto/shared'
import{library177}from'../../../../../../packages/shared/src/mypaintTimer177.testFixture'
import{prepareMyPaintKernel}from'../presets/mypaintKernel'
import{MyPaintStrokePainter}from'./MyPaintStrokePainter'
import type{BehaviorScratch}from'./BrushBehaviorPainter'
import type{ILayerBuffer}from'../buffers/ILayerBuffer'

beforeAll(async()=>{const bytes=readFileSync(new URL('../../../../public/brush-kernels/mypaint-1.6.1.wasm',import.meta.url)),old=globalThis.fetch;globalThis.fetch=vi.fn(async()=>new Response(bytes));try{await prepareMyPaintKernel()}finally{globalThis.fetch=old}})
function brush(version=257){
 const lib=library177(),d=lib.brushes[0].descriptor;d.version=version;delete d.behavior!.timing;delete d.behavior!.spacing;delete d.mypaint!.surfacePolicy;d.mypaint!.erase=false
 d.mypaint!.settings=[{id:MYPAINT_SCHEMA.settings.find(x=>x.name==='smudge')!.id,base:1,inputs:[]}];if(version===257)d.mypaint!.kritaSampling='rectangle-v1'
 return lib
}
function paint(version:number,chunks:number){
 const side=64,data=new Uint8Array(side*side*4)
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){const i=(y*side+x)*4;data[i]=x<32?255:0;data[i+2]=x<32?0:255;data[i+3]=255}
 const buffer={contentRevision:0,width:side,height:side,readPixelsRegion(x:number,y:number,w:number,h:number){const out=new Uint8Array(w*h*4);for(let i=0;i<h;i++)out.set(data.subarray(((y+i)*side+x)*4,((y+i)*side+x+w)*4),i*w*4);return out},writePixelsRegion(x:number,y:number,w:number,h:number,v:Uint8Array){this.contentRevision++;for(let i=0;i<h;i++)data.set(v.subarray(i*w*4,(i+1)*w*4),((y+i)*side+x)*4)}}
 const target={resolveForPaint:()=>[{buffer,originX:0,originY:0}],resolveExistingForPaint:()=>[{buffer,originX:0,originY:0}],markContentPainted:()=>{}}as unknown as ILayerBuffer
 const d=brush(version).brushes[0].descriptor,painter=new MyPaintStrokePainter(),scratch={}as BehaviorScratch,execution={brushRandom:{version:1 as const,strokeSeed:5,sequentialSeed:1}},dabs=Array.from({length:12},(_,i)=>({x:10+i*3,y:32,size:8,pressure:1,opacity:1,tiltX:0,tiltY:0,sourceTime:i*16})as Dab)
 try{for(let i=0;i<dabs.length;i+=chunks)painter.paint(target,dabs.slice(i,i+chunks),d,[1,0,0],{size:true,opacity:true},scratch,execution,i+chunks>=dabs.length);return data}finally{scratch.brushNative?.destroy();painter.destroy()}
}
it('rejects the WIP descriptor before touching brush state or target',()=>{
 const lib=brush(),d=lib.brushes[0].descriptor,painter=new MyPaintStrokePainter(),destroy=vi.fn(),target={resolveForPaint:vi.fn()},scratch={brushNative:{destroy}}as unknown as BehaviorScratch
 expect(isBrushLibrary(lib)).toBe(false)
 try{expect(()=>painter.paint(target as unknown as ILayerBuffer,[],d,[1,0,0],{size:true,opacity:true},scratch)).toThrow('sampling257');expect(destroy).not.toHaveBeenCalled();expect(target.resolveForPaint).not.toHaveBeenCalled()}finally{painter.destroy()}
})
it.skip('WIP: bounded smudge sampling preserves packet-independent output and old revision',()=>{
 const lib=brush();expect(isBrushLibrary(lib)).toBe(true);const whole=paint(257,12);expect(paint(257,1)).toEqual(whole);expect(paint(244,12)).not.toEqual(whole)
},15000)
it.skip('WIP: rejects over-budget batch before touching existing brush state or target',()=>{
 const d=brush().brushes[0].descriptor,painter=new MyPaintStrokePainter(),destroy=vi.fn(),target={resolveForPaint:vi.fn()},scratch={brushNative:{destroy}}as unknown as BehaviorScratch
 const dab=(x:number,time:number)=>({x,y:0,size:8,pressure:1,opacity:1,tiltX:0,tiltY:0,sourceTime:time})as Dab
 try{expect(()=>painter.paint(target as unknown as ILayerBuffer,[dab(0,0),dab(100000,1)],d,[1,0,0],{size:true,opacity:true},scratch,{brushRandom:{version:1,strokeSeed:1,sequentialSeed:2}})).toThrow('tile budget');expect(destroy).not.toHaveBeenCalled();expect(target.resolveForPaint).not.toHaveBeenCalled()}finally{painter.destroy()}
})
