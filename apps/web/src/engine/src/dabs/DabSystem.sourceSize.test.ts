import { describe, expect, it } from 'vitest'
import { DabSystem } from './DabSystem'
import { codecDab } from './codecDab'
import { PENCIL_DAB_SHAPING } from '../presets/dabShaping'
import { packDabs, unpackDabs } from '@grafetto/shared'
function system(capture=true,scale=(p:number)=>.485944+(1-.485944)*p):DabSystem {
  const s=new DabSystem({spacingFactor:.1,shaping:{...PENCIL_DAB_SHAPING,size:scale,aspect:()=>1,pressureSmoothingPx:0,tiltSmoothingPx:0}})
  s.captureSourceSize=capture
  return s
}
describe('canonical source request capture',()=>{
  it('captures authored zero generator diameter and a later resized diameter independently',()=>{
    const s=system(false);s.captureGeneratorSize=true
    const first=s.startStroke(0,20,1,0,0,0)[0]
    expect(first.generatorDiameter).toBe(0)
    expect(first.size).toBe(0)
    expect(unpackDabs(packDabs([codecDab(first)]))[0].generatorDiameter).toBe(0)
    expect(s.peekEndSample(0)?.generatorDiameter).toBe(0)
    const moved=s.continueStroke(1,20,1,0,0,0)
    expect(moved.every(d=>d.generatorDiameter===0)).toBe(true)
    const resized=system(false);resized.captureGeneratorSize=true
    expect(resized.startStroke(0,20,1,0,0,.01)[0].generatorDiameter).toBe(.01)
    expect(resized.forkForPreview().captureGeneratorSize).toBe(true)
    const allocation=system(true);allocation.captureGeneratorSize=true
    const zero=allocation.startStroke(0,20,1,0,0,0)[0]
    expect(zero.generatorDiameter).toBe(0);expect(zero.sourceSize).toBe(1)
  })
  it('retains F64 generator scale through canonicalization even when another field is rounded',()=>{
    const s=system(false,()=>.010000000000000002);s.captureGeneratorSize=true
    const dab=s.startStroke(.1,20,1,0,0,0)[0]
    expect(dab.generatorSourceScale).toBe(.010000000000000002)
    const canonical=codecDab(dab)
    expect(canonical.x).toBe(Math.fround(.1))
    expect(canonical.generatorSourceScale).toBe(dab.generatorSourceScale)
    expect(unpackDabs(packDabs([canonical]))[0].generatorSourceScale).toBe(dab.generatorSourceScale)
  })
  it('records double marker geometry for author, preview and endpoint without changing legacy capture',()=>{
    const s=system(false,()=>.123456789012345);s.captureMarker258=true
    const first=s.startStroke(0,20,1,0,0,.01)[0]
    expect(first.markerSourceSize).toBe(.01);expect(first.markerSourceScale).toBe(.123456789012345)
    expect(codecDab(first).markerSourceSize).toBe(.01)
    expect(unpackDabs(packDabs([first]))[0].markerSourceScale).toBe(.123456789012345)
    s.continueStroke(30,20,1,0,0,.01)
    const preview=s.forkForPreview().continueStroke(60,20,1,0,0,.01)
    expect(preview.length).toBeGreaterThan(0)
    expect(preview.every(d=>d.markerSourceSize===.01&&d.markerSourceScale===.123456789012345)).toBe(true)
    expect(s.peekEndSample(.01)?.markerSourceSize).toBe(.01)
  })
  it('records constructor extent and sensor response independently of continuous rendered size',()=>{
    const s=system()
    const d=s.startStroke(0,20,0,0,0,2.3)[0]
    expect(d.sourceSize).toBe(2)
    expect(d.sourceScale).toBe(Math.fround(.485944))
    expect(d.size).toBeCloseTo(2.3*.485944)
    const decoded=unpackDabs(packDabs([d]))[0]
    expect(decoded).toEqual(codecDab(d))
    const zero=system(true,()=>0).startStroke(0,20,1,0,0,24)[0]
    expect(zero.sourceSize).toBe(24)
    expect(zero.sourceScale).toBe(0)
  })
  it('quantizes before F32 and retains tiny allocation without widening coverage',()=>{
    const d=system().startStroke(0,20,1,0,0,24-1e-7)[0]
    expect(Math.fround(d.size)).toBe(24)
    expect(d.sourceSize).toBe(23)
    const tiny=system().startStroke(0,20,1,0,0,.5)[0]
    expect(tiny.sourceSize).toBe(1)
    expect(tiny.size).toBe(.5)
  })
  it('copies capture policy into prediction and preserves source fields at the final input',()=>{
    const s=system();s.startStroke(0,20,.5,0,0,24)
    s.continueStroke(30,20,.5,0,0,24)
    const preview=s.forkForPreview().continueStroke(60,20,.5,0,0,2.3)
    expect(preview.length).toBeGreaterThan(0)
    expect(preview.every(d=>d.sourceSize===2)).toBe(true)
    const end=s.peekEndSample(24)!
    expect(end.sourceSize).toBe(24)
    expect(end.sourceScale).toBe(Math.fround(.742972))
    const real=s.continueStroke(60,20,.5,0,0,24)
    expect(real.every(d=>d.sourceSize===24)).toBe(true)
  })
  it('records the disabled pressure response and leaves historical dabs without new fields',()=>{
    const off=system(true,()=>1).startStroke(0,20,0,0,0,24)[0]
    expect(off.sourceScale).toBe(1)
    const old=system(false).startStroke(0,20,0,0,0,24)[0]
    expect(old).not.toHaveProperty('sourceSize')
    expect(old).not.toHaveProperty('sourceScale')
    expect(packDabs([old]).startsWith('1:')).toBe(true)
  })
})
