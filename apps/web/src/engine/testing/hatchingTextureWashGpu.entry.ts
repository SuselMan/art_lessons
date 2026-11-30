import candidate from './hatching265.fixture.json'
import { PencilEngine } from '../index'
import { installBrushLibrary, installBrushPixels } from '../brushLibrary'
import { makeLayerAdd, paperReady, pointerSample } from './engineTestUtils'
import type { BrushDescriptor } from '@grafetto/shared'

async function run(invert=false,masked=false,erase=false) {
 const hex=(masked?(invert?'b':'a'):(invert?'d':'c')).repeat(64)
 const id=`asset:${hex}`
 const brush=structuredClone(candidate) as BrushDescriptor
 brush.id=`imported-${hex.slice(0,24)}`
 if(!masked){brush.version=267;delete brush.behavior!.dual;delete brush.behavior!.timing}
 brush.tip={kind:'procedural',hardness:1,aspect:1,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false},autoNoise:{version:1,density:.35,randomness:.75}}
 brush.hatching!.nativeGeometry={version:1,width:24,height:24,brushScale:1}
 const textureHex=(invert?'f':'e').repeat(64),textureId=`asset:${textureHex}`
 const pixels=new Uint8Array(64);for(let i=0;i<64;i++)pixels[i]=invert||erase?255:((i%8)<4?255:0)
 installBrushPixels(textureId,pixels)
 brush.texture={id:textureId,periodPx:8,strength:1,application:{mode:'multiply',soft:false},patternSize:{width:8,height:8},offset:{x:0,y:0,randomX:false,randomY:false}}
 const eraseHex='9'.repeat(64),eraseId=`asset:${eraseHex}`
 installBrushPixels(eraseId,Uint8Array.from(pixels,(v,i)=>erase?((i%8)<4?255:0):255-v))
 brush.texture.eraseId=eraseId
 const eraser=structuredClone(brush);eraser.id=`imported-${'8'.repeat(24)}`;eraser.behavior!.erase=true
 installBrushLibrary({schemaVersion:1,assets:[{id:textureId,size:8,file:textureHex+'.bin'},{id:eraseId,size:8,file:eraseHex+'.bin'}],skipped:[],brushes:[{descriptor:brush,name:'noise',source:'test',warnings:[]},{descriptor:eraser,name:'erase',source:'test',warnings:[]}]})
 const preset=`brush:${brush.id}@${brush.version}`
 const create=async(userId:string)=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=128;document.body.appendChild(canvas);const e=new PencilEngine(canvas,{userId,predictPointer:true});(e as any)._sliceLimits.budgetMs=Infinity;await paperReady(e);e.appendOperation(makeLayerAdd('owner','ink'));e.setActiveLayer('ink');return e as any}
 const author=await create('owner'),peer=await create('peer')
 try{
  author.setTool('digitalBrush');author.setPencil(preset);author.setSize(32)
  author._onStart(pointerSample(20,40,{pressure:1,timeStamp:0}));author._onMove(pointerSample(40,40,{pressure:1,timeStamp:10}));author._onMove(pointerSample(60,40,{pressure:1,timeStamp:20}));author._onEnd(pointerSample(80,40,{pressure:1,timeStamp:30}))
  for(let i=0;i<100&&author._authorInput.pending;i++)await new Promise(r=>setTimeout(r,10))
  if(author._authorInputError)throw author._authorInputError
  const pixels=(e:any)=>e._layers.get('ink').allResident().sort((a:any,b:any)=>a.originY-b.originY||a.originX-b.originX).flatMap((t:any)=>Array.from(t.buffer.readPixels()) as number[])
  const before=pixels(author)
  if(erase){
   author.setPencil(`brush:${eraser.id}@${eraser.version}`)
   author._onStart(pointerSample(20,40,{pressure:1,timeStamp:40}));author._onMove(pointerSample(60,40,{pressure:1,timeStamp:50}));author._onEnd(pointerSample(80,40,{pressure:1,timeStamp:60}))
   for(let i=0;i<100&&author._authorInput.pending;i++)await new Promise(r=>setTimeout(r,10))
   if(author._authorInputError)throw author._authorInputError
  }
  const ops=author.getOperations().filter((x:any)=>x.type==='stroke');if(ops.length!==(erase?2:1))throw Error('missing stroke');if(!ops.every((op:any)=>op.brushRandom&&op.brushSource?.background))throw Error('missing captured seed or background')
  for(const op of ops)peer.appendOperation(op,'remote')
  const a=pixels(author),b=pixels(peer)
  return {pixels:a,changed:a.filter((v:number)=>v!==0).length,erased:before.reduce((n:number,v:number,i:number)=>n+(i%4===3&&v>(a[i]??0)?1:0),0),different:a.reduce((n:number,v:number,i:number)=>n+(v!==b[i]?1:0),Math.abs(a.length-b.length))}
 } finally {author.destroy();peer.destroy()}
}
 ;(window as any).result=run().then(async a=>[a,await run(true),await run(false,false,true)] as const).then(([a,b,e])=>({changed:a.changed,different:a.different,neutralReplay:b.different,erased:e.erased,eraseReplay:e.different,noiseEffect:a.pixels.reduce((n:number,v:number,i:number)=>n+(v!==b.pixels[i]?1:0),Math.abs(a.pixels.length-b.pixels.length))})).catch((e:unknown)=>({error:String(e),stack:(e as Error)?.stack}))
