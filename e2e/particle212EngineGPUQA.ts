import {chromium} from '@playwright/test'
import {particle134} from '../packages/shared/src/particleWash134.testFixture'
import {realSpray194} from '../packages/shared/src/brushSketchSpray194.testFixture'

const brush=particle134();brush.id='imported-2120000000000001';brush.version=212
brush.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:20}}
const main=async()=>{
 const browser=await chromium.launch({args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage();page.on('pageerror',error=>console.error('pageerror',error));page.on('console',message=>{if(message.type()==='error')console.error('browser error',message.text())});await page.addInitScript("globalThis.__name = (fn) => fn; window.addEventListener('error', e => console.error('CAUSE', e.error?.cause?.stack || e.error?.cause))");await page.goto(process.env.QA_URL??'http://127.0.0.1:5498/create')
  const report=await page.evaluate(async brush=>{
   const enginePath='/src/engine/index.ts',registryPath='/src/engine/brushLibrary.ts'
   const [{PencilEngine},registry]=await Promise.all([import(enginePath),import(registryPath)])
   registry.installBrushLibrary({schemaVersion:1,brushes:[{name:'Particle212 QA',source:'qa',warnings:[],descriptor:brush}],assets:[],skipped:[]})
   const dabs=Array.from({length:24},(_,i)=>({x:30+i*3,y:64,size:40,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:i*8,sourceSize:40,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5}))
   const operation={id:'particle212-qa-op',type:'stroke',userId:'qa',timestamp:0,seq:1,strokeId:'br1.particle212qa.00000000.00000001',strokeEnd:true,tool:'digitalBrush',preset:`brush:${brush.id}@212`,layerId:'ink',color:[1,0,0],brushRandom:{version:1,sequentialSeed:0,strokeSeed:1},dabs}
   const open=async()=>{
    const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;document.body.append(canvas)
    const engine=new PencilEngine(canvas,{pageWidth:128,pageHeight:128,userId:'qa'})
    await engine.paperReady();engine.setBaseLayers(['ink']);engine.setActiveLayer('ink');engine.setCompositeOrder([{id:'ink',opacity:1}])
    return {engine,canvas}
   }
   const read=async(engine:any)=>{const blob=await engine.exportPNG();if(!blob)throw Error('Missing export');const bitmap=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(bitmap,0,0);bitmap.close();return ctx.getImageData(0,0,canvas.width,canvas.height).data}
   const diff=(a:Uint8ClampedArray,b:Uint8ClampedArray)=>{let n=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])n++;return n}
   const a=await open(),b=await open(),c=await open()
   try{
    const blank=await read(a.engine)
    a.engine.appendOperation({...operation,id:'particle212-qa-op-a',strokeEnd:false,dabs:dabs.slice(0,12)},'remote');a.engine.appendOperation({...operation,id:'particle212-qa-op-b',seq:2,dabs:dabs.slice(12)},'remote');const painted=await read(a.engine)
    b.engine.appendOperation(operation,'remote');const replay=await read(b.engine)
    const held=c.engine._particle212StagingOwner().reserve(256*1024*1024);if(!held)throw Error('Could not hold staging budget');c.engine.appendOperation(operation,'remote');await new Promise(resolve=>setTimeout(resolve,100))
    const blocked=c.engine._rebuildJobs.get('ink')?.gridBlocked?.reason,blockedPixels=await read(c.engine)
    held()
    let recovered=blockedPixels;for(let i=0;i<100&&diff(painted,recovered);i++){await new Promise(resolve=>setTimeout(resolve,50));recovered=await read(c.engine)}
    const undo=a.engine.undo(),afterUndo=await read(a.engine),redo=a.engine.redo(),afterRedo=await read(a.engine)
    const ext=a.engine.gl.getExtension('WEBGL_lose_context');if(!ext)throw Error('Context loss extension unavailable')
    const event=(name:string)=>Promise.race([new Promise<void>(resolve=>a.canvas.addEventListener(name,()=>resolve(),{once:true})),new Promise<void>((_,reject)=>setTimeout(()=>reject(Error(name+' timeout')),8000))])
    const lost=event('webglcontextlost');ext.loseContext();await lost;await new Promise(resolve=>setTimeout(resolve,100))
    const restored=event('webglcontextrestored');ext.restoreContext();await restored
    await new Promise(resolve=>setTimeout(resolve,5000));const afterRestore=await read(a.engine)
    return {blocked,blockedInk:diff(blank,blockedPixels),recovered:diff(painted,recovered),restore:diff(painted,afterRestore),reserved: a.engine._particle212ReservedBytes,ink:diff(blank,painted),replay:diff(painted,replay),undo:diff(blank,afterUndo),redo:diff(painted,afterRedo),undoType:undo?.type,redoType:redo?.type}
   }finally{a.engine.destroy();b.engine.destroy();c.engine.destroy();a.canvas.remove();b.canvas.remove();c.canvas.remove()}
  },brush)
  console.log(JSON.stringify(report,null,2))
  if(report.blocked!=='resource'||report.blockedInk||report.recovered||report.restore||report.reserved||!report.ink||report.replay||report.undo||report.redo||!report.undoType||!report.redoType)process.exitCode=1
 }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
