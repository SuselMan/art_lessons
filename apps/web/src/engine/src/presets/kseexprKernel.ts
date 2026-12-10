import type {BrushFilter} from '@grafetto/shared'
import {KSEEXPR_WASM_SHA256} from './kseexprKernelBuild'

interface SeExprExports {
  memory:WebAssembly.Memory
  _initialize():void
  grafetto_alloc(bytes:number):number
  grafetto_free(pointer:number):void
  grafetto_seexpr_render(script:number,length:number,x:number,y:number,dx:number,dy:number,
    imageWidth:number,imageHeight:number,width:number,height:number,pixels:number):number
}

let kernel:SeExprExports|undefined
let pending:Promise<void>|undefined

export const kseexprKernelReady=()=>!!kernel

export function usesKSeExpr(filter:BrushFilter|undefined):boolean {
  return filter?.kind==='halftone' && (filter.channels??[filter]).some(channel=>!!channel.seexpr)
}

export function prepareKSeExprKernel():Promise<void> {
  if(kernel)return Promise.resolve()
  return pending??=(async()=>{
    const response=await fetch(`${import.meta.env.BASE_URL}brush-kernels/kseexpr-4.0.4.wasm`)
    if(!response.ok)throw Error('KSeExpr kernel download failed')
    const bytes=await response.arrayBuffer()
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
    if(Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('')!==KSEEXPR_WASM_SHA256)
      throw Error('KSeExpr kernel integrity mismatch')
    const env={emscripten_notify_memory_growth:()=>{}}
    let exports:SeExprExports
    const wasi_snapshot_preview1={
      proc_exit:(code:number)=>{throw Error('KSeExpr kernel abort '+code)},
      environ_sizes_get:(count:number,size:number)=>{
        const words=new Uint32Array(exports.memory.buffer)
        words[count>>>2]=0
        words[size>>>2]=0
        return 0
      },
      environ_get:()=>0,
      fd_close:()=>8,
      fd_seek:()=>8,
      fd_read:()=>8,
      fd_write:(_fd:number,iov:number,count:number,written:number)=>{
        const words=new Uint32Array(exports.memory.buffer)
        let bytes=0
        for(let i=0;i<count;i++)bytes+=words[(iov>>>2)+i*2+1]
        words[written>>>2]=bytes
        return 0
      },
    }
    const module=await WebAssembly.compile(bytes)
    const imports={env,wasi_snapshot_preview1}
    const allowed=new Set(Object.entries(imports).flatMap(([scope,functions])=>
      Object.keys(functions).map(name=>scope+'.'+name)))
    if(WebAssembly.Module.imports(module).some(entry=>entry.kind!=='function'||!allowed.has(entry.module+'.'+entry.name)))
      throw Error('Unexpected KSeExpr kernel imports')
    const instance=await WebAssembly.instantiate(module,imports)
    exports=instance.exports as unknown as SeExprExports
    exports._initialize()
    kernel=exports
  })().finally(()=>{pending=undefined})
}

export function renderKSeExpr(script:string,x:number,y:number,regionWidth:number,regionHeight:number,
  imageWidth:number,imageHeight:number) {
  if(!script)return undefined
  if(!kernel)throw Error('KSeExpr kernel is not prepared')
  const scale=Math.min(1,512/Math.max(regionWidth,regionHeight))
  const width=Math.max(1,Math.round(regionWidth*scale)),height=Math.max(1,Math.round(regionHeight*scale))
  const dx=regionWidth/width,dy=regionHeight/height
  const source=new TextEncoder().encode(script)
  const input=kernel.grafetto_alloc(source.length)
  if(!input)throw Error('KSeExpr allocation failed')
  let output=0
  try {
    output=kernel.grafetto_alloc(width*height)
    if(!output)throw Error('KSeExpr allocation failed')
    new Uint8Array(kernel.memory.buffer,input,source.length).set(source)
    if(!kernel.grafetto_seexpr_render(input,source.length,x+dx/2,y+dy/2,dx,dy,imageWidth,imageHeight,width,height,output))
      return undefined
    return {width,height,values:new Uint8Array(kernel.memory.buffer,output,width*height).slice()}
  } finally {
    if(output)kernel.grafetto_free(output)
    kernel.grafetto_free(input)
  }
}
