import {brushExecutionContext} from './brushExecutionContext'
import { describe, expect, it } from 'vitest'
import { isBrushBehavior, type BrushDescriptor, type Dab } from '@grafetto/shared'
import { beginBrushBehavior, brushSourceSpacingAxes, brushRotationOffset, hsvAdjustColor, brushDynamicValue, behaviorStampsForDab, secondaryBrushDabs, splitBrushTail } from './brushBehavior'
import { DIGITAL_BRUSHES } from './digitalBrushPresets'
import { nominalDabSpacing } from '../dabs/dabSpacing'
const color: [
  number,
  number,
  number
] = [0.8, 0.3, 0.1]
const dabs: Dab[] = Array.from({ length: 48 }, (_, i) => ({ x: 20 + i * 4, y: 30 + Math.sin(i / 8) * 20, size: 30, pressure: 0.2 + i / 60, angle: i / 30, aspectRatio: 1, tiltX: 20, tiltY: 10, opacity: 0.6, t: i * 8 }))
it('preserves 233 thin Pixel aspect through stamp generation',()=>{
 const input={...dabs[0],aspectRatio:100,pressure:1,markerSourceSize:30,markerSourceScale:1}
 const thin:BrushDescriptor={...DIGITAL_BRUSHES[0],paperInteraction:0,version:233,tip:{kind:'procedural',profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false},hardness:1,aspect:100,angle:0,rotation:'fixed'},behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
 const stamp=behaviorStampsForDab(thin,input,beginBrushBehavior(input),color)[0]
 expect(stamp.aspect).toBe(100)
 const historical:BrushDescriptor={...thin,version:27,tip:{...thin.tip,aspect:16}}
 const old=behaviorStampsForDab(historical,input,beginBrushBehavior(input),color)[0]
 expect(old.aspect).toBe(20)
})
it('uses constructor axes for the thin Pixel cutoff and spacing, keeping the floating mask diameter',()=>{
 const brush:BrushDescriptor={...DIGITAL_BRUSHES[0],version:277,paperInteraction:0,
   tip:{kind:'procedural',hardness:1,aspect:100,generatorRatio:.01,angle:Math.PI/2,rotation:'fixed',
     profile:{kind:'standard',shape:'rectangle',horizontalFade:1,verticalFade:1,antialias:false}},
   behavior:{version:2,rendering:{mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}}
 const point={...dabs[0],angle:brush.tip.angle,markerSourceSize:20.9,markerSourceScale:.01}
 const draw=(d:Dab)=>behaviorStampsForDab(brush,d,beginBrushBehavior(d),color)
 expect(draw({...point,markerSourceScale:.009999999999999998})).toHaveLength(0)
 expect(draw(point)[0]).toMatchObject({size:20.9*.01,aspect:100})
 expect(()=>draw(dabs[0])).toThrow('source geometry')
 const full={...point,markerSourceScale:1}
 const axes=brushSourceSpacingAxes(brush,full,beginBrushBehavior(full),{mode:'diameter',coefficient:1},.01,0)
 expect(axes.x).toBeCloseTo(1);expect(axes.y).toBeCloseTo(20);expect(axes.angle).toBe(0)
})
it('applies half-strength pressure hue around neutral',()=>{
 const state=beginBrushBehavior(dabs[0])
 for(const pressure of [0,.25,.5,.75,1]){
  const control=brushDynamicValue({control:'pressure',minimum:0,jitter:0,curve:[[0,.25],[1,.75]]},{...dabs[0],pressure},state,0)
  expect(2*control-1).toBeCloseTo(.5*(2*pressure-1),12)
 }
})
const brush: BrushDescriptor = { ...DIGITAL_BRUSHES[0], flowByPressure: [[0, 0.1], [1, 1]], scatter: { count: 16, radius: 0.3, scale: 0.8, sizeJitter: 0.2, angleJitter: 0.2, flowJitter: 0.1 }, behavior: { version: 2, rotation: { follow: 0.4, random: 'stroke', flipX: true, flipY: true }, scatter: { countJitter: 0.4, bothAxes: false, roundnessJitter: 0.3 }, dynamics: { size: { control: 'fade', fade: 30, minimum: 0.1, jitter: 0.2 }, hue: { control: 'pressure', minimum: 0, jitter: 0.3 }, flow: { control: 'speed', minimum: 0.3, jitter: 0.2 } } } }
it('follows Krita HSV composition: size-like saturation, rotation-like hue with drawing angle',()=>{
 const identity:[number,number][]=[[0,0],[1,1]]
 const value={control:'off' as const,minimum:0,jitter:0,combine:{mode:'product' as const,scaling:[{control:'pressure' as const,minimum:0,jitter:0,curve:identity}],additive:[],constant:.6,policy:'native-hsv-strength-v1' as const}}
 const hue={control:'off' as const,minimum:0,jitter:0,combine:{mode:'product' as const,scaling:[],additive:[],constant:.6,absolute:{locked:false,angleOffset:0,curve:identity},policy:'native-hue-v1' as const}}
 expect(isBrushBehavior({version:2,colorAdjustment:{value,hue}})).toBe(true)
 const dab={...dabs[0],pressure:.5,angle:Math.PI/2}
 const state=beginBrushBehavior(dab)
 // (1-s)/2 + s*clamp(s*scaling)
 expect(brushDynamicValue(value,dab,state,0,'value')).toBeCloseTo(.2+.6*.3,12)
 // wrap(2*offset) with offset .75 -> -.5 -> normalized .25
 expect(brushDynamicValue(hue,dab,state,0,'hue')).toBeCloseTo(.25,12)
})
describe('v2 logical brush state', () => {
  it('retains native single-sensor scatter strength five and replays its placement',()=>{
    const input={...dabs[0],pressure:1},source={...DIGITAL_BRUSHES[0],scatter:{count:1,radius:4,scale:1,sizeJitter:0,angleJitter:0,flowJitter:0},behavior:{version:2 as const,scatter:{countJitter:0,bothAxes:true,placement:'xyUniform' as const},modulations:{scatter:[{control:'pressure' as const,minimum:0,jitter:0}]}}}
    const large={...source,scatter:{...source.scatter,radius:5}},smallStamp=behaviorStampsForDab(source,input,beginBrushBehavior(input),color)[0],largeStamp=behaviorStampsForDab(large,input,beginBrushBehavior(input),color)[0]
    expect(largeStamp.x-input.x).toBeCloseTo((smallStamp.x-input.x)*1.25)
    expect(largeStamp.y-input.y).toBeCloseTo((smallStamp.y-input.y)*1.25)
    expect(behaviorStampsForDab(large,input,beginBrushBehavior(input),color)[0]).toEqual(largeStamp)
  })
  it('scales a legacy SmudgeRadius compound before the final clamp', () => {
    const input={...dabs[0],pressure:1,tiltX:0,tiltY:0}, state=beginBrushBehavior(input)
    const control={control:'off' as const,minimum:0,jitter:0,combine:{mode:'sum' as const,constant:.01,scaling:[{control:'pressure' as const,minimum:0,jitter:0},{control:'tiltElevation' as const,minimum:0,jitter:0}],additive:[]}}
    expect(.01*brushDynamicValue(control,input,state,0)).toBeCloseTo(.02,12)
  })
  it('uses signed HSV white/black mixing and a half-turn hue range', () => {
    expect(hsvAdjustColor([1,0,0],0,0,.5)).toEqual([1,.5,.5])
    expect(hsvAdjustColor([1,0,0],0,0,-.5)).toEqual([.5,0,0])
    expect(hsvAdjustColor([1,0,0],1,0,0)).toEqual([0,1,1])
    hsvAdjustColor([.8,.5,.5],0,1,.5).forEach((v,i)=>expect(v).toBeCloseTo([.9,.4,.4][i],12))
    hsvAdjustColor([.8,.2,.2],.2,0,0).forEach((v,i)=>expect(v).toBeCloseTo([.8,.56,.2][i],12))
    hsvAdjustColor([.2,.2,.2],.8,.7,.5).forEach(v=>expect(v).toBeCloseTo(.6,12))
    expect(hsvAdjustColor([.8,.4,.4],0,-1,0)).toEqual([.8,.8,.8])
    const c={control:'random',minimum:0,jitter:0}
    expect(isBrushBehavior({version:2,colorAdjustment:{hue:c,value:c}})).toBe(true)
    expect(isBrushBehavior({version:2,colorAdjustment:{value:{...c,jitter:NaN}}})).toBe(false)
  })

  it('samples a shaped random controller before its response curve', () => {
    const input=dabs[0],state=beginBrushBehavior(input)
    const control={control:'random' as const,minimum:0,jitter:0,curve:[[0,1],[.5,.2],[1,0]] as [number,number][]}
    expect(isBrushBehavior({version:2,dynamics:{angle:control}})).toBe(true)
    expect(brushDynamicValue(control,input,state,0)).toBe(1)
    expect(brushDynamicValue(control,input,state,.5)).toBeCloseTo(.2,12)
    expect(brushDynamicValue(control,input,state,1)).toBe(0)
  })
  it('keeps raw tilt direction and its vertical-pen reference separate from slope azimuth', () => {
    const input={...dabs[0],tiltX:0,tiltY:0},state=beginBrushBehavior(input)
    const value=(x:number,y:number)=>brushDynamicValue({control:'tiltDirection',minimum:0,jitter:0},{...input,tiltX:x,tiltY:y},state,0)
    expect(value(0,0)).toBe(.25)
    expect(value(1e-13,1e-13)).toBe(.25)
    expect(value(-1e-13,1e-13)).toBe(.75)
    expect(value(45,0)).toBe(.25)
    expect(value(-45,0)).toBe(.75)
    expect(value(0,45)).toBe(.5)
    expect(value(45,10)).toBeCloseTo(.284802243636532,12)
    expect(brushDynamicValue({control:'azimuth',minimum:0,jitter:0},input,state,0)).toBe(0)
    expect(isBrushBehavior({version:2,dynamics:{angle:{control:'tiltDirection',minimum:0,jitter:0}}})).toBe(true)
  })
  it('uses recorded speed to drive saturation without changing stored color', () => {
    const b:BrushDescriptor={...brush,scatter:undefined,behavior:{version:2,colorAdjustment:{saturation:{control:'speed',minimum:0,jitter:0,curve:[[0,.29],[1,.4664]]}}}}
    const sample=(speed:number)=>{const dab={...dabs[0],normalizedSpeed:speed};return behaviorStampsForDab(b,dab,beginBrushBehavior(dab),color)[0].color}
    expect(sample(0)).not.toEqual(sample(1));expect(color).toEqual([.8,.3,.1])
  })
  it('darkens color through the captured pressure response', () => {
    const b:BrushDescriptor={...brush,scatter:undefined,behavior:{version:2,dynamics:{brightness:{control:'pressure',minimum:0,jitter:0,strength:-.4,curve:[[0,0],[1,1]]}}}}
    const sample=(pressure:number)=>{const dab={...dabs[0],pressure};return behaviorStampsForDab(b,dab,beginBrushBehavior(dab),color)[0].color}
    sample(0).forEach((v,i)=>expect(v).toBeCloseTo(color[i],10))
    sample(1).forEach((v,i)=>expect(v).toBeCloseTo(color[i]*.6,10))
  })
  it('darkens the selected color before HSV in Krita order', () => {
    const darken={control:'off' as const,minimum:0,jitter:0,combine:{mode:'product' as const,policy:'native-darken-v1' as const,constant:.5,scaling:[],additive:[]}}
    const behavior={version:2 as const,dynamics:{brightness:darken},colorAdjustment:{value:{control:'pressure' as const,minimum:0,jitter:0,curve:[[0,.75],[1,.75]] as [number,number][]}}}
    expect(isBrushBehavior({...behavior,colorOrder:'darkenBeforeHsv'})).toBe(true)
    expect(isBrushBehavior({version:2,dynamics:{brightness:darken},colorOrder:'darkenBeforeHsv'})).toBe(false)
    const sample=(b:BrushDescriptor['behavior'])=>behaviorStampsForDab({...brush,scatter:undefined,behavior:b},dabs[0],beginBrushBehavior(dabs[0]),color)[0].color
    const krita=hsvAdjustColor(color.map(v=>v*.5) as [number,number,number],0,0,.5)
    sample({...behavior,colorOrder:'darkenBeforeHsv'}).forEach((v,i)=>expect(v).toBeCloseTo(krita[i],10))
    // Records without the marker keep the earlier HSV-then-darken replay.
    hsvAdjustColor(color,0,0,.5).forEach((v,i)=>expect(sample(behavior)[i]).toBeCloseTo(v*.5,10))
  })
  it('combines pressure and fuzzy darkening before inversion', () => {
    const control={control:'off' as const,minimum:0,jitter:0,combine:{mode:'product' as const,policy:'native-darken-v1' as const,constant:.8,scaling:[{control:'pressure' as const,minimum:0,jitter:0}],additive:[{control:'random' as const,minimum:0,jitter:0}]}}
    const dab={...dabs[0],pressure:.5},state=beginBrushBehavior(dab)
    expect(isBrushBehavior({version:2,dynamics:{brightness:control}})).toBe(true)
    expect(isBrushBehavior({version:2,dynamics:{size:control}})).toBe(false)
    const first=brushDynamicValue(control,dab,state,.31)
    expect(first).toBeGreaterThanOrEqual(.6)
    expect(first).toBeLessThanOrEqual(1)
    expect(brushDynamicValue(control,{...dab,pressure:0},state,.31)).toBe(1)
    expect(brushDynamicValue(control,dab,state,.31)).toBe(first)
    expect(brushDynamicValue(control,dab,state,.72)).not.toBe(first)
  })
  it('follows the Krita size-like composition for darkening', () => {
    const p=(curve:[number,number][])=>({control:'pressure' as const,minimum:0,jitter:0,curve})
    const max={control:'off' as const,minimum:0,jitter:0,combine:{mode:'max' as const,policy:'native-darken-v1' as const,constant:.8,scaling:[p([[0,0],[1,1]]),p([[0,1],[1,1]])],additive:[]}}
    const angle={control:'off' as const,minimum:0,jitter:0,combine:{mode:'product' as const,policy:'native-darken-v1' as const,constant:.8,scaling:[],additive:[],absolute:{locked:false,angleOffset:0,curve:[[0,0],[1,1]] as [number,number][]}}}
    const dab={...dabs[0],pressure:.5},state=beginBrushBehavior(dab)
    expect(isBrushBehavior({version:2,dynamics:{brightness:max}})).toBe(true)
    expect(isBrushBehavior({version:2,dynamics:{brightness:angle}})).toBe(true)
    expect(brushDynamicValue(max,dab,state,.3)).toBeCloseTo(.2,10)
    expect(brushDynamicValue(angle,{...dab,angle:Math.PI/2},state,.3)).toBeCloseTo(1-.8*.75,10)
  })
  it('maps raw-axis tilt to a common clockwise flat-tip angle', () => {
    const b:BrushDescriptor={...brush,scatter:undefined,tip:{...brush.tip,angle:-Math.PI/2,rotation:'fixed'},behavior:{version:2,dynamics:{angle:{control:'tiltDirection',minimum:0,jitter:0,curve:[[0,0],[1,1]]}}}}
    // PointerInput's fixed-tip shaping already records the base tip angle.
    const input={...dabs[0],tiltX:0,tiltY:0,angle:-Math.PI/2}
    const angle=(x:number,y:number)=>{const dab={...input,tiltX:x,tiltY:y};return behaviorStampsForDab(b,dab,beginBrushBehavior(dab),color)[0].angle}
    expect(Math.cos(angle(0,0))).toBeCloseTo(1,12)
    expect(Math.sin(angle(0,0))).toBeCloseTo(0,12)
    expect(Math.cos(angle(45,10))).toBeCloseTo(45/Math.hypot(45,10),12)
    expect(Math.sin(angle(45,10))).toBeCloseTo(10/Math.hypot(45,10),12)
  })
  it('produces identical stamps for whole, arbitrary chunks and restored state', () => {
    const full = beginBrushBehavior(dabs[0])
    const expected = dabs.flatMap(d => behaviorStampsForDab(brush, d, full, color))
    let chunk = beginBrushBehavior(dabs[0])
    const actual = []
    for (let i = 0;i < dabs.length;i += 7) {
      actual.push(...dabs.slice(i, i + 7).flatMap(d => behaviorStampsForDab(brush, d, chunk, color)))
      chunk = structuredClone(chunk)
    }
    expect(actual).toEqual(expected)
    expect(chunk).toEqual(full)
  })
  it('validates incoming sensor curves before they reach the renderer', () => {
    const valid={version:2,modulations:{size:[{control:'tiltElevation',minimum:0,jitter:0,curve:[[0,1],[1,0]]}]}}
    expect(isBrushBehavior(valid)).toBe(true)
    for(const curve of [[[0,1],[0,0]],[[0,1],[1,NaN]],[[0,1]],[[0,1],null]]) {
      expect(isBrushBehavior({...valid,modulations:{size:[{...valid.modulations.size[0],curve}]}})).toBe(false)
    }
  })
  it('applies independent sensor curves and preserves them through chunked replay', () => {
    const source: BrushDescriptor={...brush,scatter:undefined,behavior:{version:2,modulations:{size:[{control:'pressure',minimum:0,jitter:0,curve:[[0,1],[1,0]]},{control:'tiltElevation',minimum:0,jitter:0,curve:[[0,0],[1,1]]}]}}}
    const input={...dabs[0],pressure:.25,tiltX:45,tiltY:0}
    expect(behaviorStampsForDab(source,input,beginBrushBehavior(input),color)[0].size).toBeCloseTo(input.size*.75*.5)
    const whole=beginBrushBehavior(dabs[0]),chunk=beginBrushBehavior(dabs[0])
    const expected=dabs.flatMap(d=>behaviorStampsForDab(source,d,whole,color))
    const actual=dabs.flatMap(d=>behaviorStampsForDab(structuredClone(source),d,chunk,color))
    expect(actual).toEqual(expected)
    expect(brushDynamicValue({control:'tiltX',minimum:0,jitter:0}, {...input,tiltX:-90},chunk,0)).toBe(0)
    expect(brushDynamicValue({control:'tiltY',minimum:0,jitter:0}, {...input,tiltY:90},chunk,0)).toBe(1)
  })
  it('controls Bleed independently from flow, opacity and wet colour pickup', () => {
    const base:BrushDescriptor={...brush,scatter:undefined,flowByPressure:[[0,1],[1,1]],behavior:{version:2}}
    const edge:BrushDescriptor={...base,behavior:{version:2,edgeBleed:{pressure:1,tilt:0,pressureCurve:[[0,0],[.5,.25],[1,1]]}}}
    const stamp=(b:BrushDescriptor,p:number)=>{const d={...dabs[0],pressure:p,tiltX:0,tiltY:0};return behaviorStampsForDab(b,d,beginBrushBehavior(d),color)[0]}
    expect(stamp(edge,0)).toEqual(stamp(base,0))
    const high=stamp(edge,1),dry=stamp(base,1)
    expect(high.bleed).toBe(1);expect(stamp(edge,.5).bleed).toBe(.25)
    expect(high.size).toBeCloseTo(dry.size*1.15)
    expect(high.flowScale).toBe(dry.flowScale);expect(high.opacityScale).toBe(dry.opacityScale)
    expect(high.color).toEqual(dry.color)
    expect(isBrushBehavior(edge.behavior)).toBe(true)
    expect(isBrushBehavior({version:2,edgeBleed:{pressure:NaN,tilt:0}})).toBe(false)
    expect(isBrushBehavior({version:2,edgeBleed:{pressure:1,tilt:0,pressureCurve:[[0,0],[0,1]]}})).toBe(false)
  })
  it('uses wet Grade controls for grain contrast without changing charge', () => {
    const d={...dabs[0],pressure:.5}
    const b:BrushDescriptor={...brush,behavior:{version:2,wetMix:{charge:.8,dilution:0,attack:1,pull:0,grade:-.6,blur:0,blurJitter:0,wetnessJitter:0,dynamics:{grade:[{control:'pressure',minimum:0,jitter:0}]}}}}
    const state=beginBrushBehavior(d)
    expect(behaviorStampsForDab(b,d,state,color)[0].wetGrade).toBeCloseTo(-.3)
    expect(state.charge).toBe(1)
  })
  it('uses one random rotation for the gesture, and independent random rotations for stamps', () => {
    const fixed = { ...brush, scatter: undefined, behavior: { version: 2 as const, rotation: { follow: 0, random: 'stroke' as const } } }
    const state = beginBrushBehavior(dabs[0])
    const angles = dabs.map(d => behaviorStampsForDab(fixed, d, state, color)[0].angle)
    expect(new Set(angles).size).toBe(1)
    const random = { ...fixed, behavior: { version: 2 as const, rotation: { follow: 0, random: 'stamp' as const } } }
    const other = beginBrushBehavior(dabs[0])
    expect(new Set(dabs.map(d => behaviorStampsForDab(random, d, other, color)[0].angle)).size).toBeGreaterThan(1)
  })
  it('keeps flow independent from opacity, and handles reversed pressure curves', () => {
    const b = { ...brush, scatter: undefined, flowByPressure: [[0, 1], [1, 0]] as const, behavior: { version: 2 as const } }
    const low = { ...dabs[0], pressure: 0.1 }
    const high = { ...low, pressure: 0.9 }
    expect(behaviorStampsForDab(b, low, beginBrushBehavior(low), color)[0].flowScale).toBeCloseTo(0.9)
    expect(behaviorStampsForDab(b, high, beginBrushBehavior(high), color)[0].flowScale).toBeCloseTo(0.1)
    expect(behaviorStampsForDab(b, high, beginBrushBehavior(high), color)[0].opacityScale).toBe(1)
  })
  it('keeps a bounded reversible tail and commits the same final taper across chunk boundaries', () => {
    const state = beginBrushBehavior(dabs[0])
    const all = dabs.flatMap(d => behaviorStampsForDab(brush, d, state, color)).map(s => ({ ...s, radius: s.size * 0.5, flow: s.flowScale, ceiling: 1, pressure: 1 }))
    const final = splitBrushTail(all, state.distance, 0.2, true)
    let pending: typeof all = [], committed: typeof all = []
    for (let i = 0;i < all.length;i += 11) {
      const part = all.slice(i, i + 11)
      const out = splitBrushTail([...pending, ...part], part.at(-1)!.distance, 0.2, false)
      pending = out.pending
      committed.push(...out.ready)
    }
    committed.push(...splitBrushTail(pending, state.distance, 0.2, true).ready)
    expect(committed).toEqual(final.ready)
    expect(committed.at(-1)!.radius).toBe(0)
    const huge = splitBrushTail(Array.from({ length: 5000 }, () => all[0]), 0, 1, false)
    expect(huge.pending.length).toBe(4096)
  })
  it('bounds ultra-small source spacing to the existing one-pixel dab floor', () => {
    const step = nominalDabSpacing(4096, 0.000001)
    expect(step).toBe(1)
    const length = 1000
    const maximumStamps = Math.ceil(length / step) * 16
    expect(maximumStamps).toBe(16000)
  })
  it('keeps pen azimuth distinct from path direction and combines signed tilt/speed influence', () => {
    const b: BrushDescriptor = { ...brush, scatter: undefined, behavior: {version:2,rotation:{follow:1,random:'none',azimuth:true},modulations:{size:[{control:'tilt',strength:.5,minimum:0,jitter:0},{control:'speed',strength:-.5,minimum:0,jitter:0}]}} }
    const first = {...dabs[0], x:0,y:0,tiltX:0,tiltY:45,angle:0}
    const state = beginBrushBehavior(first)
    const one = behaviorStampsForDab(b, first,state,color)[0]
    expect(one.angle).toBeCloseTo(Math.PI/2)
    expect(one.size).toBeCloseTo(first.size*.75)
    const second = {...first,x:8,t:first.t+8}
    const two = behaviorStampsForDab(b,second,state,color)[0]
    expect(two.angle).toBeCloseTo(Math.PI/2)
    expect(two.size).toBeCloseTo(second.size*.75*.75)
  })

  it('roundness compresses local Y while preserving local X width', () => {
    const b:BrushDescriptor={...brush,scatter:undefined,behavior:{version:2,dynamics:{roundness:{control:'off',minimum:0,jitter:0,curve:[[0,.25],[1,.25]]}}}}
    const input={...dabs[0],aspectRatio:2}
    const stamp=behaviorStampsForDab(b,input,beginBrushBehavior(input),color)[0]
    expect(stamp.size).toBeCloseTo(input.size*.25)
    expect(stamp.size*stamp.aspect).toBeCloseTo(input.size*input.aspectRatio)
  })
  it('keeps mask shape independent and uses its own square-root spacing',()=>{
    const primary={...brush,scatter:undefined,sizeByPressure:[[0,1],[1,1]] as [number,number][]}
    const child:BrushDescriptor={...primary,opacity:.47,tip:{...primary.tip,rotation:'fixed',angle:Math.PI/3,aspect:2},behavior:{version:2,spacing:{mode:'kritaAuto',coefficient:.4}}}
    const input=[{...dabs[0],x:0,y:0,size:100,angle:-1,aspectRatio:8,pressure:1},{...dabs[0],x:80,y:0,size:100,angle:-1,aspectRatio:8,pressure:1}]
    const output=secondaryBrushDabs(primary,child,input,{remaining:0})
    expect(output.length).toBeGreaterThan(10)
    output.forEach((d,i)=>{expect(d.angle).toBeCloseTo(Math.PI/3);expect(d.aspectRatio).toBe(2);expect(d.opacity).toBeCloseTo(.47);if(i)expect(d.x-output[i-1].x).toBeCloseTo(1/Math.hypot(Math.cos(Math.PI/3)/4,Math.sin(Math.PI/3)/(Math.sqrt(50)*.4)),5)})
    const disabled=secondaryBrushDabs({...primary,sizeByPressure:[[0,0],[1,1]]},child,[{...input[0],pressure:.1}],{remaining:0},false)
    expect(disabled[0].size).toBe(100)
  })
  it('carries a fractional ellipse spacing phase through a turn and packet split',()=>{
    const child:BrushDescriptor={...brush,scatter:undefined,sizeByPressure:[[0,1],[1,1]],tip:{...brush.tip,rotation:'fixed',angle:0,aspect:16},behavior:{version:2,spacing:{mode:'kritaAuto',coefficient:.4}}}
    const primary={...child,tip:{...child.tip,aspect:1}}
    const input=[{...dabs[0],x:0,y:0,size:100,pressure:1},{...dabs[0],x:3.5,y:0,size:100,pressure:1},{...dabs[0],x:3.5,y:2,size:100,pressure:1}]
    const full=secondaryBrushDabs(primary,child,input,{remaining:0}),state:Parameters<typeof secondaryBrushDabs>[3]={remaining:0}
    const chunked=secondaryBrushDabs(primary,child,input.slice(0,2),state)
    expect(state.remaining).toBeCloseTo(.5)
    const saved=structuredClone(state)
    chunked.push(...secondaryBrushDabs(primary,child,input.slice(2),state))
    expect(chunked).toEqual(full);expect(full[1].y).toBeCloseTo(.125)
    expect(secondaryBrushDabs(primary,child,input.slice(2),saved)).toEqual(full.slice(1))
  })
  it('samples a nonlinear child pressure response after centreline interpolation',()=>{
    const primary:BrushDescriptor={...brush,scatter:undefined,sizeByPressure:[[0,0],[1,1]],behavior:{version:2}}
    const child:BrushDescriptor={...primary,tip:{...primary.tip,rotation:'fixed'},sizeByPressure:[[0,0],[.5,.25],[1,1]],behavior:{version:2,spacing:{mode:'diameter',coefficient:0}}}
    const output=secondaryBrushDabs(primary,child,[{...dabs[0],x:0,y:0,size:25,pressure:.25},{...dabs[0],x:80,y:0,size:75,pressure:.75}],{remaining:0})
    const midpoint=output.find(d=>Math.abs(d.x-40)<.0001)!
    expect(midpoint.pressure).toBe(.5);expect(midpoint.size).toBe(25)
  })
  it('composes signed additive rotation minus scaling, preserving per-stroke channels',()=>{
    const input=dabs[0],state=beginBrushBehavior(input)
    const constant=(v:number)=>({control:'off' as const,minimum:0,jitter:0,curve:[[0,v],[1,v]] as [number,number][]})
    for(const [u,p,v] of [[.5,.5,0],[.5,1,-.31],[1,.5,.31],[1,1,0],[1,0,.62]]){
      const angle=brushRotationOffset({strength:.31,additive:[constant(u)],scaling:[constant(p)]},input,state)
      expect(angle).toBeCloseTo(Math.PI*(-1+v),12)
    }
    const c={control:'strokeRandom' as const,randomStream:42,minimum:0,jitter:0}
    expect(isBrushBehavior({version:2,dynamics:{size:c}})).toBe(true)
    expect(isBrushBehavior({version:2,dynamics:{size:{...c,randomStream:undefined}}})).toBe(false)
    const a=brushDynamicValue(c,input,state,.1)
    expect(brushDynamicValue(c,{...input,x:100},structuredClone(state),.9)).toBe(a)
    expect(brushDynamicValue({...c,randomStream:43},input,state,.1)).not.toBe(a)
  })
  it('samples a secondary brush with its own spacing across arbitrary packet splits', () => {
    const child={...brush,spacing:.11,opacity:.47}
    const full=secondaryBrushDabs(brush,child,dabs,{remaining:0})
    let state={remaining:0} as Parameters<typeof secondaryBrushDabs>[3]
    const chunked=[]
    for(let i=0;i<dabs.length;i+=7){chunked.push(...secondaryBrushDabs(brush,child,dabs.slice(i,i+7),state));state=structuredClone(state)}
    expect(chunked).toEqual(full)
    full.forEach(d=>expect(d.opacity).toBeCloseTo(.47,6))
    expect(secondaryBrushDabs(brush,{...child,spacing:.7},dabs,{remaining:0}).length).toBeLessThan(full.length)
  })

})

describe('logical dab progress',()=>{
  const d={...dabs[0],pressure:1,size:20}
  const progress={control:'dabProgress' as const,period:4,periodic:false,minimum:0,jitter:0}
  const b:BrushDescriptor={...DIGITAL_BRUSHES[0],scatter:undefined,behavior:{version:2,modulations:{opacity:[progress]}}}
  it('starts at zero and counts static transparent dabs, independent of travel and batches',()=>{
    const state=beginBrushBehavior(d)
    const first=behaviorStampsForDab(b,d,state,color)[0]
    expect(first.opacityScale).toBe(0)
    const fork=structuredClone(state)
    const rest=Array.from({length:5},(_,i)=>({...d,x:d.x+i*91,t:d.t+i*17}))
    const values=rest.map(v=>behaviorStampsForDab(b,v,state,color)[0].opacityScale)
    expect(values).toEqual([.25,.5,.75,1,1])
    const chunked=[...rest.slice(0,2).map(v=>behaviorStampsForDab(b,v,fork,color)[0].opacityScale),...rest.slice(2).map(v=>behaviorStampsForDab(b,{...v,x:d.x,t:d.t},fork,color)[0].opacityScale)]
    expect(chunked).toEqual(values)
    expect(state.dabSequence).toBe(6)
    expect(state.dabOrdinal).toBeUndefined()
  })
  it('wraps before the nonlinear curve and leaves historical distance fade unchanged',()=>{
    const state=beginBrushBehavior(d)
    const periodic={...progress,periodic:true,curve:[[0,0],[.5,.1],[1,1]] as const}
    const seen=[]
    for(let i=0;i<6;i++){
      seen.push(brushDynamicValue(periodic,d,state,.8))
      behaviorStampsForDab(b,d,state,color)
    }
    expect(seen).toEqual([0,.05,.1,.55,0,.05])
    expect(brushDynamicValue({control:'fade',fade:4,minimum:0,jitter:0},d,state,0)).toBe(1)
    expect(isBrushBehavior(b.behavior)).toBe(true)
    expect(isBrushBehavior({version:2,modulations:{opacity:[{...progress,period:2147483647}]}})).toBe(true)
    for(const invalid of [0,-1,1.5,Infinity,2147483648])expect(isBrushBehavior({version:2,modulations:{opacity:[{...progress,period:invalid}]}})).toBe(false)
    expect(isBrushBehavior({version:2,modulations:{opacity:[{...progress,control:'pressure'}]}})).toBe(false)
  })
})
it('resolves standard softness per dab independently of flow, opacity and footprint',()=>{
 const base:BrushDescriptor={...brush,scatter:undefined,tip:{kind:'procedural',hardness:1,aspect:1,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}},behavior:{version:2}};
 const input={...dabs[0],pressure:.5};
 const stamps=(b:BrushDescriptor)=>behaviorStampsForDab(b,input,beginBrushBehavior(input),color);
 const original=stamps(base)[0];
 const changed=stamps({...base,behavior:{version:2,softness:.8,modulations:{softness:[{control:'pressure',minimum:0,jitter:0}]}}})[0];
 expect(changed.softnessScale).toBe(.4);
 expect(original).not.toHaveProperty('softnessScale');
 const {softnessScale,...rest}=changed;
 expect(softnessScale).toBe(.4);
 expect(rest).toEqual(original);
 expect(stamps({...base,behavior:{version:2,softness:0}})[0].softnessScale).toBe(0);
});

it('resolves dynamic radial-curve softness without treating it as standard fade or opacity',()=>{
 const input={...dabs[0],pressure:.25},id=`asset:${'e'.repeat(64)}` as const
 const b:BrushDescriptor={...brush,scatter:undefined,tip:{kind:'procedural',hardness:1,aspect:1,angle:0,rotation:'fixed',profile:{kind:'radialCurveSoftness',lookup:id,resolution:15,encoding:'softness-affine-unorm32be-v1',minimum:-1,span:2,antialias:false}},behavior:{version:2,softness:.8,modulations:{softness:[{control:'pressure',minimum:0,jitter:0}]}}}
 const first=behaviorStampsForDab(b,input,beginBrushBehavior(input),color)[0]
 expect(first.softnessScale).toBe(.2)
 const second=behaviorStampsForDab(b,{...input,pressure:.75},beginBrushBehavior(input),color)[0]
 expect(second.softnessScale).toBeCloseTo(.6,14)
 expect(b.tip.profile).toHaveProperty('minimum',-1)
})
it('uses native square characteristic spacing for spikes while Ratio changes only source axes',()=>{
 const b:BrushDescriptor={...brush,scatter:undefined,tip:{kind:'procedural',hardness:1,aspect:5,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false},autoShape:{version:1,spikes:4}},behavior:{version:2,dynamics:{roundness:{control:'pressure',minimum:0,jitter:0}}}}
 const profile={mode:'diameter' as const,coefficient:.2}
 const input={...dabs[0],size:20,aspectRatio:5,angle:0,pressure:.25}
 const low=brushSourceSpacingAxes(b,input,beginBrushBehavior(input),profile,.2,0)
 const high=brushSourceSpacingAxes(b,{...input,pressure:1},beginBrushBehavior(input),profile,.2,0)
 expect(low.x).toBeCloseTo(low.y,12)
 expect(high.x).toBeCloseTo(high.y,12)
 expect(low.x).toBeCloseTo(high.x,12)
 const legacy={...b,tip:{...b.tip,autoShape:undefined}}
 const old=brushSourceSpacingAxes(legacy,input,beginBrushBehavior(input),profile,.2,0)
 expect(old.x).toBeGreaterThan(old.y)
})
it('evaluates inline child mirror once per logical dab with a versioned independent mask result',()=>{
 const child:BrushDescriptor={...brush,behavior:{version:2,mirror:{horizontal:true,vertical:false,value:1,dynamics:[{control:'pressure',minimum:0,jitter:0}]}}}
 const parent:BrushDescriptor={...brush,version:73,behavior:{version:2,mirror:{horizontal:false,vertical:true,value:1},dual:{brush:child,blendMode:'multiply'}}}
 const input={...dabs[0],pressure:.8}
 const high=behaviorStampsForDab(parent,input,beginBrushBehavior(input),color)
 expect(high.length).toBeGreaterThan(1)
 for(const s of high){expect([s.dualFlipX,s.dualFlipY]).toEqual([-1,1]);expect([s.flipX,s.flipY]).toEqual([1,-1])}
 const low=behaviorStampsForDab(parent,{...input,pressure:.2},beginBrushBehavior(input),color)
 for(const s of low)expect([s.dualFlipX,s.dualFlipY]).toEqual([1,1])
 const old=behaviorStampsForDab({...parent,version:72},input,beginBrushBehavior(input),color)
 for(const s of old)expect(s).not.toHaveProperty('dualFlipX')
})

it('captures Auto-mask noise identity on logical stamps independently of render batch cuts',()=>{
 const input={...dabs[0],pressure:.5},execution=brushExecutionContext({version:1,strokeSeed:123,sequentialSeed:456})
 const b:BrushDescriptor={...brush,version:74,scatter:undefined,tip:{kind:'procedural',hardness:1,aspect:1,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false},autoNoise:{version:1,density:.5,randomness:.5}},behavior:{version:2}}
 expect(()=>behaviorStampsForDab(b,input,beginBrushBehavior(input),color)).toThrow('captured stroke seed')
 const state=beginBrushBehavior(input,execution)
 const first=behaviorStampsForDab(b,input,state,color)[0]
 const checkpoint=structuredClone(state)
 const next={...input,x:input.x+5,t:input.t+10}
 const second=behaviorStampsForDab(b,next,state,color)[0]
 const replay=behaviorStampsForDab(b,next,checkpoint,color)[0]
 expect(first.autoNoiseKey).toBeDefined()
 expect(second.autoNoiseKey).not.toBe(first.autoNoiseKey)
 expect(replay.autoNoiseKey).toBe(second.autoNoiseKey)
 const absent=behaviorStampsForDab({...b,tip:{...b.tip,autoNoise:undefined}},input,beginBrushBehavior(input),color)[0]
 expect(absent).not.toHaveProperty('autoNoiseKey')
})

it('rejects malformed Pixel233 before changing behavior state',()=>{
 const input=dabs[0],state=beginBrushBehavior(input),before=structuredClone(state)
 const invalid={...DIGITAL_BRUSHES[0],version:233} as BrushDescriptor
 expect(()=>behaviorStampsForDab(invalid,input,state,color)).toThrow('Invalid Pixel233 scope')
 expect(state).toEqual(before)
})
