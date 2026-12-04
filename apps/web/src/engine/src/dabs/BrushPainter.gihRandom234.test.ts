import {expect,it,vi} from 'vitest'
import {BrushPainter} from './BrushPainter'
import * as imported from '../presets/importedBrushes'
import {DIGITAL_BRUSHES} from '../presets/digitalBrushPresets'
import type {BrushDescriptor} from '@grafetto/shared'

it('rejects oversized or uneven wide GIH before leasing or touching GL',()=>{
 const id='asset:'+ 'a'.repeat(64),other='asset:'+ 'b'.repeat(64)
 const brush:BrushDescriptor={...DIGITAL_BRUSHES[0],version:234,paperInteraction:0,tip:{kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',animation:{mode:'random',frames:Array(257).fill(id)}},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
 const painter=Object.create(BrushPainter.prototype) as BrushPainter
 const large=new Uint8Array(512*512)
 brush.tip.animation!.frames=Array.from({length:257},(_,i)=>i===0?id:'asset:'+i.toString(16).padStart(64,'0'))
 const sizes=vi.spyOn(imported,'importedAssetPixels').mockReturnValue(large)
 try{
  expect(()=>Reflect.apply(Reflect.get(painter,'recordedStampResources'),painter,[brush])).toThrow('Invalid wide random GIH frame bank')
  sizes.mockImplementation(id=>new Uint8Array(id===other?16:4));brush.tip.animation!.frames[1]=other
  expect(()=>Reflect.apply(Reflect.get(painter,'recordedStampResources'),painter,[brush])).toThrow('Invalid wide random GIH frame bank')
 }finally{sizes.mockRestore()}
})
