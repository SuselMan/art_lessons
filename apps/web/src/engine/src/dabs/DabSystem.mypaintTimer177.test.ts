import{it,expect}from'vitest'
import{DabSystem}from'./DabSystem'
import{mypaint177}from'../../../../../../packages/shared/src/mypaintTimer177.testFixture'
function author(rate=20,ignore=false){const d=new DabSystem(),b=mypaint177(rate,ignore);d.mypaintTiming177=b;d.inputKnots=true;d.captureSourceTime=true;d.timing=b.behavior!.timing;return d}
it('20/40Hz hostholds nothardcoded60, pressuredoesnotmodulatehoststaticrate',()=>{for(const p of[0,.2,1]){const d=author();expect(d.startStroke(0,0,p,0,0,64)[0].sourceTime).toBe(0);expect(d.continueStroke(0,0,p,0,0,64,0,0,150).map(x=>x.sourceTime)).toEqual([50,100,150]);const high=author(40);high.startStroke(0,0,p,0,0,64);expect(high.continueStroke(0,0,p,0,0,64,0,0,100).map(x=>x.sourceTime)).toEqual([25,50,75,100])}})
it('constructor UI64 gives8spacing independent of emittedpressure and laterbaseSize, unlikemovingbypass',()=>{for(const p of[.1,1]){const d=author();d.startStroke(0,0,p,0,0,64);const points=d.continueStroke(16,0,p,0,0,4,0,0,10);expect(points.map(x=>x.x)).toEqual([8,16]);expect(points.every(x=>x.pressure===p)).toBe(true)}})
it('rate0 isLONG_TIME; spacingoff discardsmovementonly but stillinterpolateshostdeadline',()=>{const zero=author(0);zero.startStroke(0,0,1,0,0,64);expect(zero.continueStroke(0,0,1,0,0,64,0,0,200)).toEqual([]);expect(zero.continueStroke(16,0,1,0,0,64,0,0,210).map(x=>x.x)).toEqual([8,16]);const off=author(20,true);off.startStroke(0,0,1,0,0,64);expect(off.continueStroke(16,0,1,0,0,64,0,0,49)).toEqual([]);const next=off.continueStroke(16,0,1,0,0,64,0,0,50);expect(next.map(x=>x.sourceTime)).toEqual([50]);expect(next[0].x).toBe(16)})
it('fork preservesconstructorclock independently; malformedprestartdoesnotresetacceptedstate',()=>{const d=author();d.startStroke(0,0,1,0,0,64);const f=d.forkForPreview();expect(f.continueStroke(0,0,1,0,0,64,0,0,100).map(x=>x.sourceTime)).toEqual([50,100]);expect(d.continueStroke(0,0,1,0,0,64,0,0,49)).toEqual([]);expect(()=>d.startStroke(0,0,1,0,0,NaN)).toThrow('MyPaint');expect(d.continueStroke(0,0,1,0,0,64,0,0,50).map(x=>x.sourceTime)).toEqual([50]);expect(()=>d.continueStroke(0,0,1,0,0,64,0,0,40)).toThrow('backwards')})
it('256 timed external erase keeps the same recorded host clock and spacing',()=>{const d=author(),b=d.mypaintTiming177!;b.version=256;b.mypaint!.erase=true;b.mypaint!.kritaEraseResetBase=true;d.startStroke(0,0,1,0,0,64);expect(d.continueStroke(0,0,1,0,0,64,0,0,150).map(x=>x.sourceTime)).toEqual([50,100,150])})
it('256 ignoreSpacing suppresses spatial requests but retains clock deadlines',()=>{const d=author(20,true),b=d.mypaintTiming177!;b.version=256;b.mypaint!.erase=true;b.mypaint!.kritaEraseResetBase=true;d.startStroke(0,0,1,0,0,64);expect(d.continueStroke(16,0,1,0,0,64,0,0,49)).toEqual([]);expect(d.continueStroke(16,0,1,0,0,64,0,0,50).map(x=>x.sourceTime)).toEqual([50])})

it('uses the same constructor spacing for Krita MyPaint without an airbrush clock', () => {
  const sampler = new DabSystem()
  sampler.mypaintNativeSpacing = true
  sampler.inputKnots = true
  sampler.captureSourceTime = true
  sampler.startStroke(0, 0, 0.3, 0, 0, 64)
  const preview = sampler.forkForPreview()
  expect(sampler.continueStroke(0, 0, 0.3, 0, 0, 64, 0, 0, 100)).toEqual([])
  expect(preview.continueStroke(16, 0, 0.3, 0, 0, 4, 0, 0, 100).map(dab => dab.x)).toEqual([8, 16])
})
