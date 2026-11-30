import {expect,it,vi} from 'vitest'
import {realMaskChild190} from '../../../../../../packages/shared/src/brushSketchSpray194.testFixture'
import * as imported from '../presets/importedBrushes'
import {assertWideRandomMask190} from './wideRandomMask190'
import {BrushPainter,type BrushContext} from './BrushPainter'
import {MockGL} from '../../testing/mockGL'
import {brushPreparationBytes,brushPreparationResources,brushPreparationTransientBytes,BRUSH_PREPARATION_BYTES} from './BrushPreparation'
import {createTestEngine,paperReady} from '../../testing/engineTestUtils'
import {childSize187} from '../../../../../../packages/shared/src/childAbsoluteSize187.testFixture'
import {brushExecutionContext} from '../presets/brushExecutionContext'
import {isBrushLibrary} from '@grafetto/shared'
import type {BehaviorScratch} from './BrushBehaviorPainter'
import type {AccumulationBuffer} from '../buffers/AccumulationBuffer'
import type {ILayerBuffer} from '../buffers/ILayerBuffer'
import type {PencilPreset} from '../presets/pencilPresets'

it('admits a bounded wide child and rejects an oversized or uneven bank before GPU work',()=>{
 const id='asset:'+'a'.repeat(64),other='asset:'+'b'.repeat(64)
 const root=structuredClone(realMaskChild190),child=structuredClone(realMaskChild190)
 child.id='imported-child';child.tip={kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',animation:{mode:'random',frames:Array(257).fill(id)}}
 root.behavior!.dual={brush:child,blendMode:'multiply',sampling:'independent'}
 const sizes=vi.spyOn(imported,'importedAssetPixels').mockImplementation(()=>new Uint8Array(4))
 try{
  expect(assertWideRandomMask190(root)).toBe(true)
  sizes.mockImplementation(()=>new Uint8Array(4096))
  expect(()=>assertWideRandomMask190(root)).toThrow('Invalid wide random Mask190 frame bank')
  sizes.mockImplementation(key=>new Uint8Array(key===other?16:4));child.tip.animation!.frames[1]=other
  expect(()=>assertWideRandomMask190(root)).toThrow('Invalid wide random Mask190 frame bank')
 }finally{sizes.mockRestore()}
})

it('shared portable validator admits the bounded wide child and rejects mismatched frame sizes',()=>{
 const id='asset:'+'4'.repeat(64),other='asset:'+'5'.repeat(64),root=structuredClone(realMaskChild190),child=structuredClone(realMaskChild190)
 root.id='imported-190190190190190190190196';child.id='imported-190190190190190190190197'
 child.tip={kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',animation:{mode:'random',frames:Array(257).fill(id)}};root.behavior!.dual={brush:child,blendMode:'multiply',sampling:'independent'}
 const library={schemaVersion:1 as const,assets:[{id,size:2,file:id.slice(6)+'.bin'},{id:other,size:4,file:other.slice(6)+'.bin'}],skipped:[],brushes:[{name:'Wide',source:'own',warnings:[],descriptor:root}]}
 expect(isBrushLibrary(library)).toBe(true)
 child.tip.animation!.frames[1]=other;expect(isBrushLibrary(library)).toBe(false)
})

it('charges the full unique parent and child resource union, including non-wide frames',()=>{
 const id='asset:'+'a'.repeat(64),large='asset:'+'b'.repeat(64),tiny=new Uint8Array(4),huge=new Uint8Array(2048*2048)
 const root=structuredClone(realMaskChild190),child=structuredClone(realMaskChild190)
 root.tip={kind:'bitmap',mask:large,hardness:1,aspect:1,angle:0,rotation:'fixed'}
 child.id='imported-child';child.tip={kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',animation:{mode:'random',frames:Array(257).fill(id)}}
 root.behavior!.dual={brush:child,blendMode:'multiply',sampling:'independent'}
 const raw=vi.spyOn(imported,'importedAssetPixels').mockImplementation(key=>key===large?huge:tiny)
 try{
  const resources=brushPreparationResources(root)
  expect(resources.filter(r=>r.id===id)).toHaveLength(1)
  expect(resources.some(r=>r.id===large)).toBe(true)
  expect(brushPreparationBytes(resources,key=>key===large?2048:key.startsWith('asset:')?2:256)+brushPreparationTransientBytes(resources)).toBeGreaterThan(BRUSH_PREPARATION_BYTES)
  expect(()=>assertWideRandomMask190(root)).toThrow('exceeds texture budget')
 }finally{raw.mockRestore()}
})

it('rejects an oversized complete union before any lease or texture upload',()=>{
 const id='asset:'+'c'.repeat(64),large='asset:'+'d'.repeat(64),tiny=new Uint8Array(4),huge=new Uint8Array(2048*2048)
 const root=structuredClone(realMaskChild190),child=structuredClone(realMaskChild190)
 root.tip={kind:'bitmap',mask:large,hardness:1,aspect:1,angle:0,rotation:'fixed'}
 child.id='imported-child';child.tip={kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',animation:{mode:'random',frames:Array(257).fill(id)}}
 root.behavior!.dual={brush:child,blendMode:'multiply',sampling:'independent'}
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),painter=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1}as unknown as BrushContext)
 painter.initGL()
 const raw=vi.spyOn(imported,'importedAssetPixels').mockImplementation(key=>key===large?huge:tiny),lease=vi.spyOn(painter['textures'],'leaseRequired'),upload=vi.spyOn(gl,'texImage2D')
 try{expect(()=>painter.prepareRecordedStampResources(root)).toThrow('exceeds texture budget');expect(lease).not.toHaveBeenCalled();expect(upload).not.toHaveBeenCalled()}
 finally{raw.mockRestore();lease.mockRestore();upload.mockRestore();painter.destroy()}
})

it('selected preparation rejects an invalid wide child before cancelling another plan or uploading',async()=>{
 const id='asset:'+'e'.repeat(64),other='asset:'+'f'.repeat(64),tiny=new Uint8Array(4),uneven=new Uint8Array(16)
 const root=structuredClone(realMaskChild190),child=structuredClone(realMaskChild190)
 root.id='imported-190190190190190190190190';child.id='imported-190190190190190190190191'
 child.tip={kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',animation:{mode:'random',frames:Array(257).fill(id)}};child.tip.animation!.frames[1]=other
 root.behavior!.dual={brush:child,blendMode:'multiply',sampling:'independent'}
 imported.installBrushLibrary({schemaVersion:1,assets:[],skipped:[],brushes:[{name:'Wide',source:'own',warnings:[],descriptor:root}]})
 const {engine}=createTestEngine();try{
  await paperReady(engine)
  const raw=vi.spyOn(imported,'importedAssetPixels').mockImplementation(key=>key===other?uneven:tiny)
  const upload=vi.spyOn(engine['gl'],'texImage2D'),cancel=vi.spyOn(engine['_brushPreparation'],'cancel')
  try{await expect(engine.prepareBrush(`brush:${root.id}@190`)).rejects.toThrow('Invalid wide random Mask190 frame bank');expect(upload).not.toHaveBeenCalled();expect(cancel).not.toHaveBeenCalled()}
  finally{raw.mockRestore();upload.mockRestore();cancel.mockRestore()}
 }finally{engine.destroy()}
})

it('rejects a small wide bank when the parent texture exceeds the GPU dimension limit',async()=>{
 const id='asset:'+'1'.repeat(64),large='asset:'+'2'.repeat(64),tiny=new Uint8Array(4),parent=new Uint8Array(512*512)
 const root=structuredClone(realMaskChild190),child=structuredClone(realMaskChild190)
 root.id='imported-190190190190190190190192';child.id='imported-190190190190190190190193'
 root.tip={kind:'bitmap',mask:large,hardness:1,aspect:1,angle:0,rotation:'fixed'}
 child.tip={kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',animation:{mode:'random',frames:Array(257).fill(id)}}
 root.behavior!.dual={brush:child,blendMode:'multiply',sampling:'independent'}
 imported.installBrushLibrary({schemaVersion:1,assets:[],skipped:[],brushes:[{name:'Wide',source:'own',warnings:[],descriptor:root}]})
 const {engine}=createTestEngine();try{
  await paperReady(engine)
  const raw=vi.spyOn(imported,'importedAssetPixels').mockImplementation(key=>key===large?parent:tiny),gl=engine['gl'],get=gl.getParameter.bind(gl)
  const maximum=vi.spyOn(gl,'getParameter').mockImplementation(key=>key===gl.MAX_TEXTURE_SIZE?256:get(key)),upload=vi.spyOn(gl,'texImage2D'),lease=vi.spyOn(engine['_brush']['textures'],'leaseRequired')
  try{
   await expect(engine.prepareBrush(`brush:${root.id}@190`)).rejects.toThrow('exceeds GPU texture dimensions')
   expect(()=>engine['_brush'].prepareRecordedStampResources(root)).toThrow('exceeds GPU texture dimensions')
   expect(upload).not.toHaveBeenCalled();expect(lease).not.toHaveBeenCalled()
  }finally{raw.mockRestore();maximum.mockRestore();upload.mockRestore();lease.mockRestore()}
 }finally{engine.destroy()}
})

it('selected preparation reserves the complete bank before jobs and releases it after completion',async()=>{
 const id='asset:'+'3'.repeat(64),root=structuredClone(realMaskChild190),child=structuredClone(realMaskChild190)
 root.id='imported-190190190190190190190194';child.id='imported-190190190190190190190195'
 child.tip={kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',animation:{mode:'random',frames:Array(257).fill(id)}};root.behavior!.dual={brush:child,blendMode:'multiply',sampling:'independent'}
 imported.installBrushPixels(id,new Uint8Array(4).fill(255));imported.installBrushLibrary({schemaVersion:1,assets:[],skipped:[],brushes:[{name:'Wide',source:'own',warnings:[],descriptor:root}]})
 const {engine}=createTestEngine();try{
  await paperReady(engine)
  const painter=engine['_brush'],cache=painter['textures'],held=cache.leaseRequired([{key:'other-live-owner',bytes:BRUSH_PREPARATION_BYTES}]),gl=engine['gl'],upload=vi.spyOn(gl,'texImage2D'),compile=vi.spyOn(gl,'createProgram'),cancel=vi.spyOn(engine['_brushPreparation'],'cancel')
  try{await expect(engine.prepareBrush(`brush:${root.id}@190`)).rejects.toThrow('lease exceeds budget');expect(upload).not.toHaveBeenCalled();expect(compile).not.toHaveBeenCalled();expect(cancel).not.toHaveBeenCalled();expect(cache['strictLeases'].size).toBe(1)}finally{held()}
  const prepare=painter.prepareTexture.bind(painter),checks=vi.spyOn(painter,'prepareTexture').mockImplementation((group,resource)=>{expect(cache['strictLeases'].size).toBeGreaterThan(0);return prepare(group,resource)})
  try{
   await expect(engine.prepareBrush(`brush:${root.id}@190`)).resolves.toEqual({status:'ready'});expect(checks).toHaveBeenCalled();expect(cache['strictLeases'].size).toBe(0)
   const fail=Error('progress failed');await expect(engine.prepareBrush(`brush:${root.id}@190`,{onProgress:()=>{throw fail}})).rejects.toBe(fail);expect(cache['strictLeases'].size).toBe(0)
   const abort=new AbortController();await expect(engine.prepareBrush(`brush:${root.id}@190`,{signal:abort.signal,onProgress:()=>abort.abort()})).resolves.toEqual({status:'cancelled'});expect(cache['strictLeases'].size).toBe(0)
  }finally{checks.mockRestore();upload.mockRestore();compile.mockRestore();cancel.mockRestore()}
 }finally{engine.destroy()}
})

it('prewarms all 257 distinct child frames and paints with no lazy texture upload',()=>{
 const root=childSize187(),child=root.behavior!.dual!.brush
 root.version=child.version=190;root.tip={kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed'}
 child.behavior!.modulations=undefined;child.sizeByPressure=[[0,1],[1,1]]
 const frames=Array.from({length:257},(_,i)=>`asset:${(i+1).toString(16).padStart(64,'0')}`)
 for(const id of frames)imported.installBrushPixels(id,new Uint8Array(4).fill(255))
 child.tip={kind:'bitmap',mask:frames[0],hardness:1,aspect:1,angle:0,rotation:'fixed',animation:{mode:'random',frames}}
 const gl=Object.assign(new MockGL(),{blendColor:vi.fn()}),painter=new BrushPainter({gl,quadBuf:()=>gl.createBuffer(),paper:{texture:gl.createTexture(),worldSize:()=>({w:64,h:64}),scale:1},segmentLength:()=>1}as unknown as BrushContext);painter.initGL()
 try{
  painter.prepareRecordedStampResources(root)
  const resources=brushPreparationResources(root);expect(resources.filter(r=>frames.includes(r.id))).toHaveLength(257);expect(resources.every(r=>painter.hasPreparedTexture(r))).toBe(true)
  const buffer=()=>({width:64,height:64,texture:{},beginDraw(){},beginReplaceDraw(){},clear(){},endDraw(){},copyRegionInto(){}}as unknown as AccumulationBuffer),rootBuffer=buffer(),childBuffer=buffer()
  const make=()=>({getOrCreate:()=>({original:buffer(),coverage:buffer()}),brushCeiling:buffer,brushCeilingCopy:buffer,noteBrushEdgePx:()=>0})as unknown as BehaviorScratch,childScratch=make(),scratch=make()
  scratch.brushSecondary=()=>({scratch:childScratch,sampling:{remaining:0},tile:()=>childBuffer})
  const target={resolveForPaint:()=>[{originX:0,originY:0,buffer:rootBuffer,contentRect:null}],markContentPainted:()=>{}}as unknown as ILayerBuffer
  const dab={x:10,y:10,size:4,pressure:1,opacity:1,angle:0,sourceSize:4,sourceScale:1,sourceAngle:Math.PI/2,sourceTwist:180,sourceTangentialPressure:.5,aspectRatio:1,tiltX:0,tiltY:0,t:0},execution=brushExecutionContext({version:1,sequentialSeed:0,strokeSeed:0xffffffff})
  const upload=vi.spyOn(gl,'texImage2D'),secondary:number[]=[],one=vi.spyOn(gl,'uniform1f').mockImplementation((loc,value)=>{loc.program.uniforms.set(loc.name,value);if(loc.name==='u_secondaryEnabled')secondary.push(value)}),stop=Error('wide child reached'),draw=vi.spyOn(gl,'drawArrays').mockImplementation(()=>{if(secondary.at(-1)===1)throw stop})
  try{expect(()=>painter.paint(target,[dab],{sizeMultiplier:1}as PencilPreset,{brush:root,pressure:{size:true,opacity:true}},[1,0,0],scratch,undefined,execution)).toThrow(stop);expect(childScratch.brushBehavior?.execution?.maskRole190?.role).toBe('child');expect(upload).not.toHaveBeenCalled()}
  finally{upload.mockRestore();one.mockRestore();draw.mockRestore()}
  const held=painter['textures'].leaseRequired([{key:'another-live-owner',bytes:BRUSH_PREPARATION_BYTES}]),noUpload=vi.spyOn(gl,'texImage2D')
  try{expect(()=>painter.prepareRecordedStampResources(root)).toThrow('lease exceeds budget');expect(noUpload).not.toHaveBeenCalled()}
  finally{held();noUpload.mockRestore()}
 }finally{painter.destroy()}
})
