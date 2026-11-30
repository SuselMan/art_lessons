import { expect, it, vi } from 'vitest'
import candidate from './testing/hatching265.fixture.json'
import { isBrushLibrary, packDabs, strokeDabs, type BrushDescriptor } from '@grafetto/shared'
import { installBrushLibrary, installBrushPixels } from './brushLibrary'
import { createTestEngine, makeLayerAdd, makeStroke, paperReady, pointerSample } from './testing/engineTestUtils'

// Captured from the synthetic timed Hatching KPP used by the public-import test.
const brush=structuredClone(candidate) as BrushDescriptor
brush.hatching!.nativeGeometry={version:1,width:20,height:12,brushScale:1}
const preset=`brush:${brush.id}@265`

it('preflights the grayscale image bank and rejects an out-of-bounds source before upload',async()=>{
 const id=`asset:${'a'.repeat(64)}` as const
 const image=structuredClone(brush)
 image.tip={kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',imageSampling:{kind:'integer-pyramid',signal:'inverse-gray',sourceRect:{x:1,y:1,width:4,height:4}}}
 image.hatching!.nativeGeometry={version:2,width:4,height:4}
 installBrushPixels(id,new Uint8Array(64).fill(127))
 const {engine}=createTestEngine()
 try{
  await paperReady(engine)
  const painter=engine['_brush'],upload=vi.spyOn(engine['gl'],'texImage2D')
  expect(()=>painter.prepareRecordedStampResources(image)).not.toThrow()
  expect(upload).toHaveBeenCalled()
  const ordinary=structuredClone(image);ordinary.version=263
  delete ordinary.behavior!.dual;delete ordinary.behavior!.timing
  expect(()=>painter.prepareRecordedStampResources(ordinary)).not.toThrow()
  const bad=structuredClone(image);bad.tip.imageSampling!.sourceRect.x=7
  upload.mockClear()
  expect(()=>painter.prepareRecordedStampResources(bad)).toThrow(/rectangle/)
  expect(upload).not.toHaveBeenCalled()
 }finally{engine.destroy()}
})

it('captures timed hatching mask inputs through author, preview and replay',async()=>{
 const library={schemaVersion:1 as const,assets:[],skipped:[],brushes:[{descriptor:brush,name:'WIP hatching mask',source:'test',warnings:[]}]}
 expect(isBrushLibrary(library)).toBe(true)
 installBrushLibrary(library)
 const author=createTestEngine({userId:'owner',predictPointer:true}).engine,peer=createTestEngine({userId:'peer'}).engine,history=createTestEngine({userId:'history'}).engine,chunked=createTestEngine({userId:'chunks'}).engine
 try{
  for(const e of [author,peer,history,chunked]){await paperReady(e);e.appendOperation(makeLayerAdd('owner','ink'));e.setActiveLayer('ink')}
  author.setTool('digitalBrush');author.setPencil(preset);author.setSize(16)
  const geometryUniform=vi.spyOn(author['gl'],'uniform4f')
  author['_onStart'](pointerSample(8,8,{pressure:1,timeStamp:0}))
  author['_onMove'](pointerSample(20,8,{pressure:1,timeStamp:5}))
  author['_onMove'](pointerSample(32,8,{pressure:1,timeStamp:10}))
  author['_onMove'](pointerSample(44,8,{pressure:1,timeStamp:15}))
  await vi.waitFor(()=>expect(author['_authorInput'].pending).toBe(false))
  if(author['_authorInputError'])throw author['_authorInputError']
  expect(author['_strokeLayerId']).toBeTruthy()
  expect(author['_previewBuf']).toBeTruthy()
  expect(geometryUniform.mock.calls.some(([location])=>(location as unknown as {name?:string})?.name==='u_hatchBackgroundRect')).toBe(true)
  const previewPaint=vi.spyOn(author as never,'_paintDabs' as never)
  author['_onPredict']([pointerSample(56,8,{pressure:1,timeStamp:20}),pointerSample(68,8,{pressure:1,timeStamp:25}),pointerSample(80,8,{pressure:1,timeStamp:30}),pointerSample(92,8,{pressure:1,timeStamp:35})])
  expect(previewPaint).toHaveBeenCalled()
  author['_onEnd'](pointerSample(60,8,{pressure:1,timeStamp:25}))
  await vi.waitFor(()=>expect(author['_authorInput'].pending).toBe(false))
  const op=author.getOperations().find(v=>v.type==='stroke')
  if(!op||op.type!=='stroke')throw Error('Missing stroke')
  expect(op.dabsPacked).toBeTruthy()
  const dabs=strokeDabs(op);expect(dabs.length).toBeGreaterThan(0)
  expect(dabs.every(d=>d.sourceSize===16&&d.sourceScale===1&&d.sourceTime!==undefined&&d.sourceAngle!==undefined)).toBe(true)
  expect(()=>peer.appendOperation(op,'remote')).not.toThrow()
  expect(()=>history.absorbHistoricalOperations([op])).not.toThrow()
  expect(()=>history.previewOperation(op)).not.toThrow()
  const middle=Math.max(1,Math.floor(dabs.length/2))
  expect(middle).toBeLessThan(dabs.length)
  const first=makeStroke('owner','ink',[],{tool:'digitalBrush',preset,strokeId:op.strokeId,brushSource:op.brushSource,brushRandom:op.brushRandom,dabs:undefined,dabsPacked:packDabs(dabs.slice(0,middle))})
  const last=makeStroke('owner','ink',[],{tool:'digitalBrush',preset,strokeId:op.strokeId,brushSource:op.brushSource,brushRandom:op.brushRandom,strokeEnd:true,dabs:undefined,dabsPacked:packDabs(dabs.slice(middle))})
  expect(()=>chunked.appendOperation(first,'remote')).not.toThrow()
  expect(()=>chunked.appendOperation(last,'remote')).not.toThrow()
  const authorTiles=author['_layers'].get('ink')!.allResident(),peerTiles=peer['_layers'].get('ink')!.allResident()
  expect(authorTiles.length).toBeGreaterThan(0);expect(peerTiles.length).toBe(authorTiles.length)
  expect(authorTiles.some(t=>t.buffer.readPixels().some(n=>n>0))).toBe(true)
  const pixels=(tiles:typeof authorTiles)=>tiles.slice().sort((a,b)=>a.originY-b.originY||a.originX-b.originX).map(t=>({x:t.originX,y:t.originY,data:t.buffer.readPixels()}))
  expect(pixels(peerTiles)).toEqual(pixels(authorTiles))
  expect(pixels(chunked['_layers'].get('ink')!.allResident())).toEqual(pixels(authorTiles))
  // KisAutoBrush::setUserEffectiveSize changes the generator diameter, but
  // the brush's constructor allocation dimensions remain unchanged.
  const rects=()=>geometryUniform.mock.calls.filter(([location])=>(location as unknown as {name?:string})?.name==='u_hatchBackgroundRect')
  const before=rects().at(-1)!;expect(before).toBeDefined()
  geometryUniform.mockClear();author.setSize(32)
  author['_onStart'](pointerSample(8,8,{pressure:1,timeStamp:100}))
  author['_onMove'](pointerSample(20,8,{pressure:1,timeStamp:105}))
  author['_onEnd'](pointerSample(32,8,{pressure:1,timeStamp:110}))
  await vi.waitFor(()=>expect(author['_authorInput'].pending).toBe(false))
  if(author['_authorInputError'])throw author['_authorInputError']
  const after=rects().at(-1)!;expect(after).toBeDefined()
  expect(after[3]-after[1]).toBe(before[3]-before[1])
  expect(after[4]-after[2]).toBe(before[4]-before[2])
  const bad={...dabs[0],sourceSize:undefined,sourceScale:undefined}
  const invalid=makeStroke('peer','ink',[],{tool:'digitalBrush',preset,strokeId:op.strokeId,brushSource:op.brushSource,brushRandom:op.brushRandom,dabs:undefined,dabsPacked:packDabs([bad])})
  const draw=vi.spyOn(peer['gl'],'drawArrays')
  expect(()=>peer.appendOperation(invalid,'remote')).toThrow(/source/i)
  expect(()=>peer.previewOperation(invalid)).toThrow(/source/i)
  expect(()=>peer.absorbHistoricalOperations([invalid])).toThrow(/source/i)
  expect(draw).not.toHaveBeenCalled()
 }finally{author.destroy();peer.destroy();history.destroy();chunked.destroy()}
})
