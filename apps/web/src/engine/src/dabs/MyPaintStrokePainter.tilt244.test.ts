import {MYPAINT_SCHEMA} from '@grafetto/shared'
import type { BehaviorScratch } from './BrushBehaviorPainter'
import { expect, it } from 'vitest'
import { myPaintTiltInput } from './MyPaintStrokePainter'
it('preserves old replay tilt while native Krita passes axis values to libmypaint',()=>{
 expect([-30,-.5,0,.5,30].map(x=>myPaintTiltInput(x,244))).toEqual([-1,-.5,0,.5,1])
 for(const version of [55,156,177,195,244,255,256,257])
  expect([-.5,0,30].map(x=>myPaintTiltInput(x,version,true))).toEqual([-.5,0,1])
 expect([-30,0,30].map(x=>myPaintTiltInput(x,55))).toEqual([-.5,0,.5])
})

it('rejects forged 244 timing and surface policy before state or target mutation', async()=>{
 const { MyPaintStrokePainter }=await import('./MyPaintStrokePainter')
 const { vi }=await import('vitest')
 const destroy=vi.fn(), resolveForPaint=vi.fn(), painter=new MyPaintStrokePainter()
 const scratch={brushNative:{destroy}}, target={resolveForPaint,markContentPainted:vi.fn()}
 for(const field of ['surface','timing']){
  const mypaint={version:1,kernel:'libmypaint-1.6.1',baseRadius:4,erase:false,settings:[],...(field==='surface'?{surfacePolicy:'krita-legacy-v1'}:{})}
  const behavior={version:2,...(field==='timing'?{timing:{version:1,rate:60,ignoreDistanceSpacing:false}}:{})}
  const descriptor={version:244,model:'stamp',paperInteraction:0,mypaint,behavior}
  expect(()=>painter.paint(target as never,[] ,descriptor as never,[0,0,0],{size:true,opacity:true},scratch as never)).toThrow('tilt244')
 }
 expect(destroy).not.toHaveBeenCalled();expect(resolveForPaint).not.toHaveBeenCalled();painter.destroy()
})

it.each(['krita-freehand-v1','krita-freehand-v2'] as const)('rechecks native contact and selects recorded radius and achromatic hue for %s', async policy => {
 const {vi}=await import('vitest')
 const native=await import('../presets/mypaintKernel')
 const {MyPaintStrokePainter}=await import('./MyPaintStrokePainter')
 const {mypaint177}=await import('../../../../../../packages/shared/src/mypaintTimer177.testFixture')
 const stroke=vi.fn(), started=vi.fn().mockReturnValueOnce(0).mockReturnValueOnce(1).mockReturnValueOnce(0)
 const kernel={grafetto_create:()=>1,grafetto_destroy:vi.fn(),grafetto_base:vi.fn(),grafetto_mapping:vi.fn(),
  grafetto_point:vi.fn(),grafetto_begin:vi.fn(),grafetto_end:vi.fn(),grafetto_stroke:stroke,grafetto_stroke_started:started}
 const spy=vi.spyOn(native,'mypaintKernel').mockReturnValue(kernel as never)
 const descriptor=mypaint177()
 descriptor.mypaint!.inputPolicy=policy
 const painter=new MyPaintStrokePainter(), scratch={} as BehaviorScratch, target={resolveForPaint:()=>[],markContentPainted:vi.fn()}
 const execution={brushRandom:{version:1 as const,strokeSeed:1,sequentialSeed:2}}
 const sample=(pressure:number,sourceTime:number)=>({x:1,y:2,size:2*Math.exp(-2),pressure,opacity:1,t:0,sourceTime,tiltX:30,tiltY:-.5,angle:0,aspectRatio:1})
 try {
  painter.paint(target,[sample(.7,10)],descriptor,[.5,.5,.5],{size:true,opacity:true},scratch,execution)
  painter.paint(target,[sample(0,30),sample(.45,60)],descriptor,[.5,.5,.5],{size:true,opacity:true},scratch,execution,true,sample(0,90))
  expect(kernel.grafetto_base).toHaveBeenCalledWith(1,3,policy==='krita-freehand-v2'?-2:Math.log(.2))
  const hueId=MYPAINT_SCHEMA.settings.find(setting=>setting.name==='color_h')!.id
  expect(kernel.grafetto_base).toHaveBeenCalledWith(1,hueId,policy==='krita-freehand-v2'?-1/360:0)
  expect(stroke.mock.calls.map(args=>args.slice(3))).toEqual([
   [.7,1,-.5,1],[.7,1,-.5,.015],[0,1,-.5,.02],[.45,1,-.5,1],[.45,1,-.5,.015],
  ])
 } finally { scratch.brushNative?.destroy();painter.destroy();spy.mockRestore() }
})
