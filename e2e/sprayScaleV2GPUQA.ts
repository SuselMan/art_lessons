import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import type { BrushDescriptor } from '../packages/shared/src/brushes'

// Synthetic v43 Spray differs only in spray.version and id. Real WebGL pixels
// compare fixed recorded dabs under one rasterizer; this is not Krita parity.
const lut=Array.from({length:257},(_,i)=>Math.round(i/256*65535).toString(16).padStart(4,'0')).join('')
const brush=(version:1|2):BrushDescriptor=>({
 id:`imported-872000000000000${version}`,version:43,model:'stamp',category:'scatter',
 tip:{kind:'round',hardness:1,aspect:1,rotation:'fixed',angle:0},paperInteraction:0,spacing:.25,flow:1,flowPer:'stamp',opacity:1,pressureSmoothingPx:0,
 sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],
 behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}},
 spray:{version,diameter:100,scale:2,aspect:1,angle:0,count:90,jitter:0,radial:{maximum:1,samples:lut},angular:lut,
 particle:{shape:'ellipse',width:5,height:5,proportional:false},dynamics:{randomSize:false,fixedAngle:0,randomAngle:0,radialAngle:0,pathAngle:0},color:{perParticle:true,hue:0,saturation:0,value:0,randomOpacity:false}},
})
async function main(){
 const browser=await chromium.launch({args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 const context=await browser.newContext({baseURL:process.env.QA_URL??'http://127.0.0.1:15488'})
 await context.addInitScript('globalThis.__name = (fn) => fn')
 const errors:string[]=[]
 try{
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto('/create');await page.locator('form input[type=text]').first().waitFor()
  const result=await page.evaluate(async ({brushes})=>{
   const enginePath='/src/engine/index.ts',registryPath='/src/engine/brushLibrary.ts'
   const {PencilEngine}=await import(enginePath), registry=await import(registryPath)
   registry.installBrushLibrary({schemaVersion:1,brushes:brushes.map((descriptor)=>({name:'Spray scale QA',source:'qa',warnings:[],descriptor})),assets:[],skipped:[]})
   const width=512,height=512
   const open=async()=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;document.body.append(canvas);const engine=new PencilEngine(canvas,{pageWidth:width,pageHeight:height,userId:'qa-spray-scale'});await engine.paperReady();engine.setBaseLayers(['ink']);engine.setActiveLayer('ink');engine.setCompositeOrder([{id:'ink',opacity:1}]);return {canvas,engine}}
   const pixels=async(engine:InstanceType<typeof PencilEngine>)=>{const blob=await engine.exportPNG();if(!blob)throw Error('Missing export');const bitmap=await createImageBitmap(blob);const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d')!;ctx.drawImage(bitmap,0,0);bitmap.close();return ctx.getImageData(0,0,width,height).data}
   const blankRun=await open(),blank=await pixels(blankRun.engine);blankRun.engine.destroy();blankRun.canvas.remove()
   const measure=(bytes:Uint8ClampedArray)=>{let ink=0,changed=0,minX=width,minY=height,maxX=0,maxY=0;for(let i=0;i<bytes.length;i+=4){let d=0;for(let c=0;c<3;c++)d=Math.max(d,Math.abs(bytes[i+c]-blank[i+c]));if(d){changed++;ink+=d;const p=i/4,x=p%width,y=Math.floor(p/width);minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(y,minY);maxY=Math.max(y,maxY)}}return{ink,changed,box:{minX,maxX,minY,maxY}}}
   const compare=(a:Uint8ClampedArray,b:Uint8ClampedArray)=>{let different=0,max=0;for(let i=0;i<a.length;i+=4){let d=0;for(let c=0;c<3;c++)d=Math.max(d,Math.abs(a[i+c]-b[i+c]));if(d)different++;max=Math.max(max,d)}return{different,max}}
   const op=(preset:string)=>({id:'op-qa-spray',type:'stroke',userId:'qa-spray-scale',timestamp:0,seq:1,strokeId:'qa-spray-scale',strokeEnd:true,tool:'digitalBrush',preset,layerId:'ink',color:[.1,.1,.1],dabs:[{x:256,y:256,size:100,pressure:.8,tiltX:0,tiltY:0,aspectRatio:1,angle:0,opacity:1,t:0}]})
   const paint=async(i:number)=>{const run=await open();run.engine.appendOperation(op(`brush:${brushes[i].id}@43`),'remote');return {...run,bytes:await pixels(run.engine)}}
   const a=await paint(0),b=await paint(1),oldReplay=await paint(0),newReplay=await paint(1)
   const undo=async(run:typeof a)=>{const undone=run.engine.undo();return {type:undone?.type??null,ink:measure(await pixels(run.engine)).ink}}
   const summary={legacy:measure(a.bytes),corrected:measure(b.bytes),difference:compare(a.bytes,b.bytes),legacyReplay:compare(a.bytes,oldReplay.bytes),correctedReplay:compare(b.bytes,newReplay.bytes),legacyUndo:await undo(a),correctedUndo:await undo(b)}
   for(const run of[a,b,oldReplay,newReplay]){run.engine.destroy();run.canvas.remove()}
   return summary
  },{brushes:[brush(1),brush(2)]})
  const failures:string[]=[]
  if(!result.legacy.ink||!result.corrected.ink)failures.push('a stroke has no ink')
  if(!result.difference.different)failures.push('v1 and v2 are pixel-identical')
  if(result.legacyReplay.different||result.correctedReplay.different)failures.push('replay differs')
  if(!result.legacyUndo.type||result.legacyUndo.ink!==0||!result.correctedUndo.type||result.correctedUndo.ink!==0)failures.push('undo did not remove a stroke')
  if(result.corrected.box.maxX-result.corrected.box.minX>=result.legacy.box.maxX-result.legacy.box.minX)failures.push('corrected spread was not narrower')
  if(errors.length)failures.push('page errors')
  const report={result,errors,failures,limitations:'Synthetic v43 brush, one fixed recorded dab, Chromium/SwiftShader. No native Krita or physical GPU comparison; spread direction and other controls are not established by this image alone.'}
  console.log(JSON.stringify(report,null,2));await writeFile(process.env.QA_REPORT??'spray-scale-report.json',JSON.stringify(report,null,2)+'\n')
  if(failures.length)process.exitCode=1
 }finally{await context.close();await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
