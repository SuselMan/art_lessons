/** Opt-in experiment: only run against a private worktree with 260 gates
 * temporarily lifted. This is not a public-support assertion. */
import {chromium} from '@playwright/test'
import library from '../apps/web/src/engine/src/presets/masterMask260.fixture.json'

async function main(){
 const url=process.env.QA_URL;if(!url)throw Error('Set QA_URL to isolated frontend')
 const browser=await chromium.launch({args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage();page.on('pageerror',error=>console.error('pageerror',error))
  await page.addInitScript("globalThis.__name = (fn) => fn")
  await page.goto(new URL('/create',url).href)
  const report=await page.evaluate(async library=>{
   const enginePath='/src/engine/index.ts',registryPath='/src/engine/brushLibrary.ts'
   const [{PencilEngine},registry]=await Promise.all([import(enginePath),import(registryPath)])
   registry.installBrushLibrary(library)
   const brush=library.brushes[0].descriptor
   const dabs=Array.from({length:12},(_,i)=>({x:24+i*4,y:64,size:93.75,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:i*8,sourceSize:3000,sourceScale:.03125,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5}))
   const operation={id:'master260-op',type:'stroke',userId:'qa',timestamp:0,seq:1,strokeId:'br1.master260qa.00000000.00000001',strokeEnd:true,tool:'digitalBrush',preset:`brush:${brush.id}@260`,layerId:'ink',color:[1,0,0],brushRandom:{version:1,sequentialSeed:0,strokeSeed:1},dabs}
   const open=async()=>{const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;document.body.append(canvas);const engine=new PencilEngine(canvas,{pageWidth:128,pageHeight:128,userId:'qa'});await engine.paperReady();engine.setBaseLayers(['ink']);engine.setActiveLayer('ink');engine.setCompositeOrder([{id:'ink',opacity:1}]);return {engine,canvas}}
   const read=async(engine:any)=>{const blob=await engine.exportPNG();if(!blob)throw Error('Missing export');const bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(bitmap,0,0);bitmap.close();return ctx.getImageData(0,0,canvas.width,canvas.height).data}
   const diff=(a:Uint8ClampedArray,b:Uint8ClampedArray)=>{let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;return n}
   const a=await open(),b=await open()
   try{const blank=await read(a.engine);a.engine.appendOperation({...operation,id:'master260-a',strokeEnd:false,dabs:dabs.slice(0,6)},'remote');a.engine.appendOperation({...operation,id:'master260-b',seq:2,dabs:dabs.slice(6)},'remote');const drawn=await read(a.engine);b.engine.appendOperation(operation,'remote');const replay=await read(b.engine);return {ink:diff(blank,drawn),replay:diff(drawn,replay)}}
   finally{a.engine.destroy();b.engine.destroy();a.canvas.remove();b.canvas.remove()}
  },library)
  console.log(JSON.stringify(report));if(!report.ink||report.replay)process.exitCode=1
 }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
