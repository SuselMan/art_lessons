import {chromium} from '@playwright/test'
import {particle134} from '../packages/shared/src/particleWash134.testFixture'
import {realSpray194} from '../packages/shared/src/brushSketchSpray194.testFixture'

/** Private-stage WebGL experiment. It does not exercise public 212 import,
 * engine undo/replay, native Krita or a physical GPU. */
const root=particle134();root.version=212
root.behavior!.dual={...structuredClone(realSpray194.behavior!.dual!),sizePolicy:{kind:'resource',diameter:20}}
const transparent=structuredClone(root);transparent.behavior!.dual!.brush.opacity=0
const tapered=structuredClone(root);delete tapered.behavior!.dual!.brush.behavior!.rendering!.accumulation;tapered.behavior!.dual!.brush.behavior!.taper={start:0,end:.2,size:1,opacity:1,pressure:false}
async function main(){
const browser=await chromium.launch({args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage()
 await page.addInitScript('globalThis.__name = (fn) => fn')
 await page.goto(process.env.QA_URL??'http://127.0.0.1:5498/create')
 const report=await page.evaluate(async ({root,transparent,tapered})=>{
  const dabsPath='/src/engine/src/dabs/BrushPainter.ts',bufferPath='/src/engine/src/buffers/AccumulationBuffer.ts',poolPath='/src/engine/src/buffers/RibbonScratchPool.ts',scratchPath='/src/engine/src/buffers/RibbonStrokeScratch.ts',layerPath='/src/engine/src/buffers/TiledLayerBuffer.ts',stagePath='/src/engine/src/dabs/Particle212StagePainter.ts',contextPath='/src/engine/src/presets/brushExecutionContext.ts',utilsPath='/src/engine/src/raster/utils.ts'
  const [{BrushPainter},{AccumulationBuffer},{RibbonScratchPool},{RibbonStrokeScratch},{TiledLayerBuffer},{paintParticle212Staged,paintParticle212DiscoverTiles},{brushExecutionContext},{createQuadBuffer}]=await Promise.all([import(dabsPath),import(bufferPath),import(poolPath),import(scratchPath),import(layerPath),import(stagePath),import(contextPath),import(utilsPath)])
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128
  const gl=canvas.getContext('webgl',{preserveDrawingBuffer:true});if(!gl)throw Error('WebGL unavailable')
  const quad=createQuadBuffer(gl),paper=gl.createTexture();if(!paper)throw Error('paper texture unavailable')
  gl.bindTexture(gl.TEXTURE_2D,paper);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]))
  const painter=new BrushPainter({gl,quadBuf:()=>quad,paper:{texture:paper,worldSize:()=>({w:128,h:128}),scale:1},segmentLength:()=>1,acquireSprayScratch:(w:number,h:number)=>{const buffer=new AccumulationBuffer(gl,w,h);let released=false;return {buffer,assertCurrent(){if(released)throw Error('lease released')},release(){if(!released){released=true;buffer.destroy()}}}}})
  painter.initGL();painter.prepareParticleWash()
  const seed=brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:1})
  const dabs=Array.from({length:24},(_,i)=>({x:30+i*3,y:64,size:40,pressure:1,opacity:1,angle:0,aspectRatio:1,tiltX:0,tiltY:0,t:i*8,sourceSize:40,sourceScale:1,sourceAngle:0,sourceTwist:0,sourceTangentialPressure:.5}))
  function run(brush:typeof root,chunks:typeof dabs[],finish=false,tileWidth=128,dynamicTiles=false,discover=false,publicPath=false){
   const pool=new RibbonScratchPool(gl),layer=new TiledLayerBuffer(gl,tileWidth,128),scratch=new RibbonStrokeScratch(pool,false)
   try{
    painter.prepareRecordedStampResources(brush)
    if(publicPath)painter.ctx.particle212Staging=()=>({pool,authority:{gl,assertCurrent:()=>{if(gl!.isContextLost())throw Error('context lost')}},maxBytes:16*128*128*4,reserve:()=>()=>{}})
    const requests=finish?[...chunks,[]]:chunks
    for(let i=0;i<requests.length;i++){
     const tiles=layer.resolveForPaint({minX:0,minY:0,maxX:dynamicTiles&&i===0?tileWidth:128,maxY:128}),authority={gl,assertCurrent:()=>{if(gl!.isContextLost())throw Error('context lost')}}
     const ending=finish&&i===requests.length-1,endpoint=ending?{...dabs[dabs.length-1],x:105,t:200,baseSize:40}:undefined
     const args={painter:painter.behavior,target:layer,scratch,pool,authority,maxBytes:16*128*128*4,brush,preset:{sizeMultiplier:1},pressure:{size:true,opacity:true},color:[1,0,0],dabs:requests[i],execution:seed,finish:ending,endpoint}
     if(publicPath){if(ending)painter.finish(scratch,endpoint);else painter.paint(layer,requests[i],args.preset,{brush,pressure:args.pressure},args.color,scratch,undefined,seed)}
     else {const result=discover?paintParticle212DiscoverTiles(args):paintParticle212Staged({...args,tiles});if(result.cleanupErrors.length||result.unresolved.size)throw Error('cleanup errors')}
    }
    const parts=layer.allResident().sort((a:{originX:number},b:{originX:number})=>a.originX-b.originX).map((tile:{buffer:{readPixels:()=>Uint8Array}})=>tile.buffer.readPixels())
    const pixel=new Uint8Array(parts.reduce((n:number,part:Uint8Array)=>n+part.length,0));let offset=0
    const coloredPerTile:number[]=[]
    for(const part of parts){pixel.set(part,offset);offset+=part.length;let n=0;for(let i=3;i<part.length;i+=4)if(part[i])n++;coloredPerTile.push(n)}
    let alpha=0,colored=0;for(let i=3;i<pixel.length;i+=4){alpha+=pixel[i];if(pixel[i])colored++}
    return {alpha,colored,coloredPerTile,pixel}
   }finally{delete painter.ctx.particle212Staging;scratch.destroy();layer.destroy();pool.destroy()}
  }
  try{
   const normal=run(root,[dabs]),repeat=run(root,[dabs]),chunked=run(root,[dabs.slice(0,12),dabs.slice(12)]),hidden=run(transparent,[dabs]),finished=run(root,[dabs],true),finishedChunks=run(root,[dabs.slice(0,12),dabs.slice(12)],true),tiled=run(root,[dabs],false,64),tiledChunks=run(root,[dabs.slice(0,12),dabs.slice(12)],false,64),newTile=run(root,[dabs.slice(0,7),dabs.slice(7)],false,64,true),discovered=run(root,[dabs.slice(0,7),dabs.slice(7)],false,64,true,true),publicResult=run(root,[dabs.slice(0,7),dabs.slice(7)],false,64,true,true,true)
   const taperedOpen=run(tapered,[dabs]),taperedFinished=run(tapered,[dabs],true),taperedChunks=run(tapered,[dabs.slice(0,12),dabs.slice(12)],true),taperedPublic=run(tapered,[dabs.slice(0,12),dabs.slice(12)],true,128,false,true,true)
   const diff=(a:Uint8Array,b:Uint8Array)=>{let changed=0,max=0;for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d){changed++;max=Math.max(max,d)}}return {changed,max}}
   return {normal:{alpha:normal.alpha,colored:normal.colored},transparent:{alpha:hidden.alpha,colored:hidden.colored},repeat:diff(normal.pixel,repeat.pixel),chunked:diff(normal.pixel,chunked.pixel),finishEffect:diff(normal.pixel,finished.pixel),taperedFinish:diff(taperedOpen.pixel,taperedFinished.pixel),taperedChunks:diff(taperedFinished.pixel,taperedChunks.pixel),taperedPublic:diff(taperedFinished.pixel,taperedPublic.pixel),finishedChunks:diff(finished.pixel,finishedChunks.pixel),tiled:{coloredPerTile:tiled.coloredPerTile,chunked:diff(tiled.pixel,tiledChunks.pixel),newTile:diff(tiled.pixel,newTile.pixel),discovered:diff(tiled.pixel,discovered.pixel),publicPath:diff(tiled.pixel,publicResult.pixel)},renderer:gl.getParameter(gl.RENDERER),glError:gl.getError()}
  }
  finally{painter.destroy();gl.deleteTexture(paper);gl.deleteBuffer(quad)}
 },{root,transparent,tapered})
 console.log(JSON.stringify(report,null,2))
 if(report.normal.colored<30||report.transparent.alpha!==0||report.repeat.changed||report.chunked.changed||report.finishedChunks.changed||!report.taperedFinish.changed||report.taperedChunks.changed||report.taperedPublic.changed||report.tiled.coloredPerTile.length!==2||report.tiled.coloredPerTile.some(n=>n===0)||report.tiled.chunked.changed||report.tiled.newTile.changed||report.tiled.discovered.changed||report.tiled.publicPath.changed||report.glError!==0)process.exitCode=1
}finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
