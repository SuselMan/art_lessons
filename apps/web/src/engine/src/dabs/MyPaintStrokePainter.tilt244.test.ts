import { expect, it } from 'vitest'
import { myPaintTiltInput } from './MyPaintStrokePainter'
it('preserves old replay tilt while native Krita passes axis values to libmypaint',()=>{
 expect([-30,-.5,0,.5,30].map(x=>myPaintTiltInput(x,244))).toEqual([-1,-.5,0,.5,1])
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
