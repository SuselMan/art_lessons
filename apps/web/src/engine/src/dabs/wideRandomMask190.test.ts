import {expect,it,vi} from 'vitest'
import {realMaskChild190} from '../../../../../../packages/shared/src/brushSketchSpray194.testFixture'
import * as imported from '../presets/importedBrushes'
import {assertWideRandomMask190} from './wideRandomMask190'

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
