import{beforeAll,expect,it,vi}from'vitest'
import{readFileSync}from'node:fs'
import{mypaintKernel,prepareMyPaintKernel,withMyPaintTiles}from'./mypaintKernel'

beforeAll(async()=>{const bytes=readFileSync(new URL('../../../../public/brush-kernels/mypaint-1.6.1.wasm',import.meta.url)),old=globalThis.fetch;globalThis.fetch=vi.fn(async()=>new Response(bytes));try{await prepareMyPaintKernel()}finally{globalThis.fetch=old}})
function sample(center:number,whiteX:number,whiteY:number,transparent=false,partial=false){
 const k=mypaintKernel(),handle=k.grafetto_create(3),out=k.grafetto_alloc(16),pages=new Map<string,number>()
 const get=(tx:number,ty:number)=>{
  const key=tx+','+ty,existing=pages.get(key);if(existing)return existing
  const p=k.grafetto_alloc(64*64*12);pages.set(key,p);const data=new Uint16Array(k.memory.buffer,p,64*64*4)
  if(!transparent)for(let i=3;i<data.length;i+=4)data[i]=32768
  const lx=whiteX-tx*64,ly=whiteY-ty*64;if(lx>=0&&lx<64&&ly>=0&&ly<64){const i=(ly*64+lx)*4;if(partial){data[i]=data[i+3]=Math.round(128*32768/255)}else data[i]=data[i+1]=data[i+2]=data[i+3]=32768}
  return p
 }
 try{withMyPaintTiles(get,()=>k.grafetto_krita_sample(handle,center,center,4,out));return [...new Float32Array(k.memory.buffer,out,4)]}
 finally{for(const p of pages.values())k.grafetto_free(p);k.grafetto_free(out);k.grafetto_destroy(handle)}
}
it('source-derived square corner retains weight 255 across page boundaries',()=>{
 // Krita radius=4 at (16,16): rectangle 8×8, total weight 6002;
 // its exterior corner (12,12) has weight 255. 255*255/6002 rounds to 11.
 for(const center of [16,64]){const rgba=sample(center,center-4,center-4);expect(rgba.slice(0,3).map(v=>Math.round(v*255))).toEqual([11,11,11]);expect(rgba[3]).toBe(1)}
})
it('uses native float32 reciprocal and Qt5 negative-half rounding',()=>{
 const k=mypaintKernel();expect(k.grafetto_krita_weight(3,4,0,0,11.248408317565918)).toBe(190)
 expect(k.grafetto_krita_round(-.5)).toBe(0);expect(k.grafetto_krita_round(-1.5)).toBe(-1);expect(k.grafetto_krita_round(.5)).toBe(1)
})
it('transparent background yields white straight color and weighted alpha',()=>{
 const rgba=sample(16,12,12,true);expect(rgba.slice(0,3)).toEqual([1,1,1]);expect(Math.round(rgba[3]*255)).toBe(11)
})
it('partially transparent red is alpha weighted before native U8 rounding',()=>{
 // 255-weight corner alpha 128 amid 5747-weight opaque black.
 // KoMixColors U8: red rounds to 6 and alpha to 250.
 const rgba=sample(16,12,12,false,true);expect(rgba.map(v=>Math.round(v*255))).toEqual([6,0,0,250])
})
it('sample flushes queued dabs before reading the page',()=>{
 const k=mypaintKernel(),handle=k.grafetto_create(4),out=k.grafetto_alloc(16),pages=new Map<string,number>()
 const get=(tx:number,ty:number)=>{const key=tx+','+ty;let p=pages.get(key);if(!p){p=k.grafetto_alloc(64*64*12);pages.set(key,p)}return p}
 try{withMyPaintTiles(get,()=>{
  k.grafetto_base(handle,3,Math.log(4));k.grafetto_begin(handle);k.grafetto_stroke(handle,16,16,1,0,0,1);k.grafetto_stroke(handle,20,16,1,0,0,.1)
  k.grafetto_krita_sample(handle,18,16,4,out);const before=[...new Float32Array(k.memory.buffer,out,4)]
  k.grafetto_end(handle);k.grafetto_krita_sample(handle,18,16,4,out);const after=[...new Float32Array(k.memory.buffer,out,4)]
  expect(before[3]).toBeGreaterThan(0);expect(after).toEqual(before)
 })}finally{for(const p of pages.values())k.grafetto_free(p);k.grafetto_free(out);k.grafetto_destroy(handle)}
})
