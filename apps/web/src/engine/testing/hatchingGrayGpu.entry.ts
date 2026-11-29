import candidate from './hatching265.fixture.json'
import { PencilEngine } from '../index'
import { installBrushLibrary, installBrushPixels } from '../brushLibrary'
import { makeLayerAdd, paperReady, pointerSample } from './engineTestUtils'
import type { BrushDescriptor } from '@grafetto/shared'

async function run(invert=false) {
 const hex=(invert?'b':'a').repeat(64)
 const id=`asset:${hex}`
 const brush=structuredClone(candidate) as BrushDescriptor
 if(invert)brush.id=`imported-${'b'.repeat(24)}`
 brush.tip={kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',imageSampling:{kind:'integer-pyramid',signal:'inverse-gray',sourceRect:{x:1,y:1,width:4,height:4}}}
 brush.hatching!.nativeGeometry={version:2,width:4,height:4}
 installBrushPixels(id,new Uint8Array(64).map((_,i)=>(i%8<3)!==invert?20:230))
 installBrushLibrary({schemaVersion:1,assets:[{id,size:8,file:`${hex}.bin`}],skipped:[],brushes:[{descriptor:brush,name:'gray',source:'test',warnings:[]}]})
 const preset=`brush:${brush.id}@265`
 const create=async(userId:string)=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=128;document.body.appendChild(canvas);const e=new PencilEngine(canvas,{userId,predictPointer:true});(e as any)._sliceLimits.budgetMs=Infinity;await paperReady(e);e.appendOperation(makeLayerAdd('owner','ink'));e.setActiveLayer('ink');return e as any}
 const author=await create('owner'),peer=await create('peer')
 try{
  author.setTool('digitalBrush');author.setPencil(preset);author.setSize(32)
  author._onStart(pointerSample(20,40,{pressure:1,timeStamp:0}));author._onMove(pointerSample(40,40,{pressure:1,timeStamp:10}));author._onMove(pointerSample(60,40,{pressure:1,timeStamp:20}));author._onEnd(pointerSample(80,40,{pressure:1,timeStamp:30}))
  for(let i=0;i<100&&author._authorInput.pending;i++)await new Promise(r=>setTimeout(r,10))
  if(author._authorInputError)throw author._authorInputError
  const op=author.getOperations().find((x:any)=>x.type==='stroke');if(!op)throw Error('missing stroke')
  peer.appendOperation(op,'remote')
  const pixels=(e:any)=>e._layers.get('ink').allResident().sort((a:any,b:any)=>a.originY-b.originY||a.originX-b.originX).flatMap((t:any)=>Array.from(t.buffer.readPixels()) as number[])
  const a=pixels(author),b=pixels(peer)
  return {pixels:a,changed:a.filter((v:number)=>v!==0).length,different:a.reduce((n:number,v:number,i:number)=>n+(v!==b[i]?1:0),Math.abs(a.length-b.length))}
 } finally {author.destroy();peer.destroy()}
}
;(window as any).result=run().then(async a=>[a,await run(true)] as const).then(([a,b])=>({changed:a.changed,different:a.different,invertedReplay:b.different,grayEffect:a.pixels.reduce((n:number,v:number,i:number)=>n+(v!==b.pixels[i]?1:0),Math.abs(a.pixels.length-b.pixels.length))})).catch((e:unknown)=>({error:String(e),stack:(e as Error)?.stack}))
