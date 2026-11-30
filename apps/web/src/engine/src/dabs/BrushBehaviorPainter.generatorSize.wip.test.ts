import {expect,it} from 'vitest'
import {BrushBehaviorPainter,type BehaviorScratch} from './BrushBehaviorPainter'
import type {BrushContext} from './BrushPainter'
import type {PencilPreset} from '../presets/pencilPresets'
import {childSize187} from '../../../../../../packages/shared/src/childAbsoluteSize187.testFixture'

it('rejects unfinished generator option on root and child before state or GPU access',()=>{
 const painter=new BrushBehaviorPainter({} as BrushContext,()=>{throw Error('GPU accessed')},()=>{throw Error('GPU accessed')},()=>{},()=>()=>{})
 for(const role of ['root','child'] as const){
  const brush=childSize187(),scratch={} as BehaviorScratch
  const tip=role==='root'?brush.tip:brush.behavior!.dual!.brush.tip
  tip.generatorSize={version:1,authoredDiameter:0}
  expect(()=>painter.paint({} as never,[],{} as PencilPreset,brush,{size:true,opacity:true},[0,0,0],scratch)).toThrow('not yet supported')
  expect(scratch.brushBehavior).toBeUndefined()
 }
})
