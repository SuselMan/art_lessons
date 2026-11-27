import { expect, it, vi } from 'vitest'
import { isBrushLibrary, packDabs, strokeDabs, type BrushDescriptor } from '@grafetto/shared'
import { installBrushLibrary } from './brushLibrary'
import { createTestEngine, makeLayerAdd, makeStroke, paperReady, pointerSample } from './testing/engineTestUtils'

const brush:BrushDescriptor={id:'imported-258aaaaaaaaaaaaaaaaaaaaa',version:258,model:'stamp',category:'paint',flow:1,flowPer:'stamp',paperInteraction:0,opacity:1,pressureSmoothingPx:0,spacing:.1,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],tip:{kind:'procedural',profile:{kind:'circleBand',antialias:true},hardness:1,aspect:1,angle:0,rotation:'fixed'},behavior:{version:2,spacing:{mode:'diameter',coefficient:.1,isotropic:true},rendering:{mode:'buildUp',blendMode:'normal',accumulation:'maxAlpha',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
const preset=`brush:${brush.id}@258`

it('captures author double geometry and validates missing geometry on remote, preview and history',async()=>{
 const library={schemaVersion:1 as const,assets:[],skipped:[],brushes:[{descriptor:brush,name:'WIP marker',source:'test',warnings:[]}]}
 expect(isBrushLibrary(library)).toBe(true)
 installBrushLibrary(library)
 const author=createTestEngine({userId:'owner',predictPointer:true}).engine,peer=createTestEngine({userId:'peer'}).engine,history=createTestEngine({userId:'history'}).engine,chunked=createTestEngine({userId:'chunks'}).engine
 try{
  for(const e of [author,peer,history,chunked]){await paperReady(e);e.appendOperation(makeLayerAdd('owner','ink'));e.setActiveLayer('ink')}
  author.setTool('digitalBrush');author.setPencil(preset);author.setSize(.01)
  author['_onStart'](pointerSample(8,8,{pressure:1,timeStamp:0}))
  author['_onMove'](pointerSample(9,8,{pressure:1,timeStamp:5}))
  const preview=author['_dabs'].forkForPreview().continueStroke(12,8,1,0,0,.01)
  expect(preview.length).toBeGreaterThan(0)
  expect(preview.every(d=>d.markerSourceSize===.01&&d.markerSourceScale===1)).toBe(true)
  const previewPaint=vi.spyOn(author as never,'_paintDabs' as never)
  author['_onPredict']([pointerSample(12,8,{pressure:1,timeStamp:10})])
  expect(previewPaint).toHaveBeenCalled()
  author['_onEnd'](pointerSample(8,8,{pressure:1,timeStamp:20}))
  const op=author.getOperations().find(v=>v.type==='stroke')
  if(!op||op.type!=='stroke')throw Error('Missing stroke')
  expect(op.dabsPacked?.startsWith('7:')).toBe(true)
  const dabs=strokeDabs(op);expect(dabs.length).toBeGreaterThan(0)
  expect(dabs.every(d=>d.markerSourceSize===.01&&d.markerSourceScale===1)).toBe(true)
  expect(()=>peer.appendOperation(op,'remote')).not.toThrow()
  expect(()=>history.absorbHistoricalOperations([op])).not.toThrow()
  expect(()=>history.previewOperation(op)).not.toThrow()
  const middle=Math.max(1,Math.floor(dabs.length/2))
  expect(middle).toBeLessThan(dabs.length)
  const first=makeStroke('owner','ink',[],{tool:'digitalBrush',preset,strokeId:'marker-258-chunks',dabs:undefined,dabsPacked:packDabs(dabs.slice(0,middle))})
  const last=makeStroke('owner','ink',[],{tool:'digitalBrush',preset,strokeId:'marker-258-chunks',strokeEnd:true,dabs:undefined,dabsPacked:packDabs(dabs.slice(middle))})
  expect(()=>chunked.appendOperation(first,'remote')).not.toThrow()
  expect(()=>chunked.appendOperation(last,'remote')).not.toThrow()
  const authorTiles=author['_layers'].get('ink')!.allResident(),peerTiles=peer['_layers'].get('ink')!.allResident()
  expect(authorTiles.length).toBeGreaterThan(0);expect(peerTiles.length).toBe(authorTiles.length)
  expect(authorTiles.some(t=>t.buffer.readPixels().some(n=>n>0))).toBe(true)
  expect(peerTiles.map(t=>t.buffer.readPixels())).toEqual(authorTiles.map(t=>t.buffer.readPixels()))
  expect(chunked['_layers'].get('ink')!.allResident().map(t=>t.buffer.readPixels())).toEqual(authorTiles.map(t=>t.buffer.readPixels()))
  const bad={...dabs[0],markerSourceSize:undefined,markerSourceScale:undefined}
  const invalid=makeStroke('peer','ink',[],{tool:'digitalBrush',preset,dabs:undefined,dabsPacked:packDabs([bad])})
  const draw=vi.spyOn(peer['gl'],'drawArrays')
  expect(()=>peer.appendOperation(invalid,'remote')).toThrow(/sourceSize and sourceScale/)
  expect(()=>peer.previewOperation(invalid)).toThrow(/sourceSize and sourceScale/)
  expect(()=>peer.absorbHistoricalOperations([invalid])).toThrow(/sourceSize and sourceScale/)
  expect(draw).not.toHaveBeenCalled()
 }finally{author.destroy();peer.destroy();history.destroy();chunked.destroy()}
})
