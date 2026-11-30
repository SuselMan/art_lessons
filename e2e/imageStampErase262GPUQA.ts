/** Private QA only: requires isolated frontend with 262 gates lifted. */
import {chromium} from '@playwright/test'
import fixture from './fixtures/imageStampErase262.json'
async function main(){
 const url=process.env.QA_URL;if(!url)throw Error('Set QA_URL to isolated frontend')
 const browser=await chromium.launch({args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage();page.on('pageerror',error=>console.error('pageerror',error));await page.addInitScript("globalThis.__name = (fn) => fn")
  await page.goto(new URL('/create',url).href)
  const report=await page.evaluate(async fixture=>{
   const enginePath='/src/engine/index.ts',registryPath='/src/engine/brushLibrary.ts',presetPath='/src/engine/src/presets/digitalBrushPresets.ts'
   const [{PencilEngine},registry,presets]=await Promise.all([import(enginePath),import(registryPath),import(presetPath)])
   for(const [id,encoded] of Object.entries(fixture.pixels))registry.installBrushPixels(id,Uint8Array.from(atob(encoded as string),c=>c.charCodeAt(0)))
   const paint=structuredClone(presets.digitalBrushFromPreset('hard-round'));paint.id='imported-aaaaaaaaaaaaaaaaaaaaaaaa';paint.version=1
   const library=structuredClone(fixture.library);library.brushes.push({name:'Solid QA',source:'solid',warnings:[],descriptor:paint} as any)
   const erase=fixture.library.brushes[0].descriptor,alternate=structuredClone(erase);alternate.id='imported-bbbbbbbbbbbbbbbbbbbbbbbb';alternate.tip.color.planes.reverse()
   library.brushes.push({name:'Alternate RGB QA',source:'alternate',warnings:[],descriptor:alternate} as any);registry.installBrushLibrary(library)
   const open=async()=>{const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;document.body.append(canvas);const engine=new PencilEngine(canvas,{pageWidth:128,pageHeight:128,userId:'qa'});await engine.paperReady();engine.setBaseLayers(['ink']);engine.setActiveLayer('ink');engine.setCompositeOrder([{id:'ink',opacity:1}]);return {engine,canvas}}
   const read=async(engine:any)=>{const blob=await engine.exportPNG();if(!blob)throw Error('Missing export');const bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(bitmap,0,0);bitmap.close();return ctx.getImageData(0,0,canvas.width,canvas.height).data}
   const diff=(a:Uint8ClampedArray,b:Uint8ClampedArray)=>{let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;return n}
   const dab=(x:number,y:number,size:number,t:number)=>({x,y,size,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t})
   const common={type:'stroke',userId:'qa',timestamp:0,tool:'digitalBrush',layerId:'ink',color:[.2,.5,.8],brushRandom:{version:1,sequentialSeed:0,strokeSeed:1}}
   const solid={...common,id:'solid',seq:1,strokeId:'br1.solidqatest.00000000.00000001',strokeEnd:true,preset:`brush:${paint.id}@1`,dabs:[dab(64,64,100,0)]}
   const requests=[dab(48,64,32,0),dab(64,64,32,10),dab(80,64,32,20)]
   const eraser={...common,id:'erase',seq:2,strokeId:'br1.eraseqatest.00000000.00000001',strokeEnd:true,preset:`brush:${erase.id}@262`,dabs:requests}
   const a=await open(),b=await open(),c=await open()
   try{a.engine.appendOperation(solid,'remote');b.engine.appendOperation(solid,'remote');c.engine.appendOperation(solid,'remote');const before=await read(a.engine)
    a.engine.appendOperation({...eraser,id:'erase-a',strokeEnd:false,dabs:requests.slice(0,2)},'remote');a.engine.appendOperation({...eraser,id:'erase-b',seq:3,dabs:requests.slice(2)},'remote')
    b.engine.appendOperation(eraser,'remote');c.engine.appendOperation({...eraser,preset:`brush:${alternate.id}@262`},'remote');const erased=await read(a.engine),replay=await read(b.engine),alternateRgb=await read(c.engine)
    return {changed:diff(before,erased),replay:diff(erased,replay),rgbDependence:diff(replay,alternateRgb)}
   }finally{a.engine.destroy();b.engine.destroy();c.engine.destroy();a.canvas.remove();b.canvas.remove();c.canvas.remove()}
  },fixture)
  console.log(JSON.stringify(report));if(!report.changed||report.replay||report.rgbDependence)process.exitCode=1
 }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
