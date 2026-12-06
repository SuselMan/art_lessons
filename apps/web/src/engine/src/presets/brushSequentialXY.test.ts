import { describe, expect, it } from 'vitest'
import type { BrushDescriptor, Dab } from '@grafetto/shared'
import { packDabs, unpackDabs } from '@grafetto/shared'
import { DabSystem } from '../dabs/DabSystem'
import { PENCIL_DAB_SHAPING } from './dabShaping'
import { beginBrushBehavior, behaviorStampsForDab, brushSourceSpacingAxes } from './brushBehavior'
import { brushExecutionContext } from './brushExecutionContext'
import { digitalBrushFromPreset } from './digitalBrushPresets'
import { KritaRandomSource } from './nativeRandom'
import { brushRequestGeometry, placeBrushRequest } from './brushRequestGeometry'
const seeds={version:1 as const,sequentialSeed:123456,strokeSeed:98765}
const brush:BrushDescriptor={...digitalBrushFromPreset('hard-round'),
  tip:{kind:'round',aspect:1,hardness:1,angle:0,rotation:'fixed',profile:{kind:'gaussian',fade:1e-6,antialias:false}},
  model:'stamp',paperInteraction:0,texture:undefined,wet:undefined,mixer:undefined,
  flow:1,flowPer:'stamp',flowSpan:undefined,opacity:1,pressureSmoothingPx:0,
  sizeByPressure:[[0,.485944],[1,1]],opacityByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],
  scatter:{count:1,radius:.09,scale:1,sizeJitter:0,angleJitter:0,flowJitter:0},
  behavior:{version:2,sequentialRandom:{version:1,kind:'qt5Taus88',policy:'scatterXY'},
    scatter:{placement:'xyUniform',bothAxes:true,countJitter:0},spacing:{mode:'diameter',coefficient:.2}}}
function dab(i=0,sourceScale=1):Dab{return {x:20+i*5,y:30,size:24*sourceScale,sourceSize:24,sourceScale,pressure:1,aspectRatio:1,angle:0,tiltX:0,tiltY:0,opacity:1,t:i*8}}
function state(d=dab()){return beginBrushBehavior(d,brushExecutionContext(seeds))}
const rgb:[number,number,number]=[1,0,0]
describe('explicit per-request sequential XY',()=>{
  it('uses integer rotated allocation extent and exactly two native sequential draws',()=>{
    const d={...dab(),angle:.8},s=state(d),random=new KritaRandomSource(seeds.sequentialSeed)
    const geometry=brushRequestGeometry(24,1,.8)
    const x=d.x+(2*random.generateNormalized()-1)*geometry.maskWidth*.09
    const y=d.y+(2*random.generateNormalized()-1)*geometry.maskHeight*.09
    const placed=behaviorStampsForDab(brush,d,s,rgb)[0]
    expect(placed.x).toBe(x);expect(placed.y).toBe(y)
    expect(placed.size).toBe(24)
    expect(s.sequentialRandom).toEqual(random.snapshot())
  })
  it('does not spend draws for too-small requests but spends them for zero effects',()=>{
    const s=state()
    expect(behaviorStampsForDab(brush,dab(0,0),s,rgb)).toEqual([])
    expect(s.sequentialRandom).toBeUndefined()
    const zero={...brush,scatter:{...brush.scatter!,radius:0},flow:0,opacity:0}
    const placed=behaviorStampsForDab(zero,{...dab(1),opacity:0},s,rgb)[0]
    expect(placed.x).toBe(25);expect(placed.y).toBe(30)
    expect(s.sequentialRandom?.draws).toBe(2)
    const tiny={...dab(2),sourceSize:1,size:.1}
    expect(behaviorStampsForDab(brush,tiny,s,rgb)[0].size).toBe(.1)
    expect(s.sequentialRandom?.draws).toBe(4)
  })
  it('uses recorded F64 generator scale for admission and sequential placement',()=>{
    const generator={...brush,tip:{...brush.tip,generatorSize:{version:1 as const,authoredDiameter:0 as const}}}
    const input={...dab(),sourceSize:24,sourceScale:Math.fround(.01),generatorDiameter:24,generatorSourceScale:.01}
    const s=state(input),random=new KritaRandomSource(seeds.sequentialSeed)
    const placed=behaviorStampsForDab(generator,input,s,rgb)
    expect(placed).toHaveLength(1)
    expect(placed[0].x).toBe(input.x+(2*random.generateNormalized()-1)*.09)
    expect(placed[0].y).toBe(input.y+(2*random.generateNormalized()-1)*.09)
    expect(s.sequentialRandom).toEqual(random.snapshot())
  })
  it('replays generator scatter across chunk snapshots without consuming RNG on rejected requests',()=>{
    const generator={...brush,tip:{...brush.tip,generatorSize:{version:1 as const,authoredDiameter:0 as const}}}
    const inputs=[.01,.009,.25,1].map((scale,i)=>({...dab(i),sourceSize:24,sourceScale:Math.fround(scale),generatorDiameter:i?24:0,generatorSourceScale:scale}))
    const render=(chunks:Dab[][])=>{let s=state(inputs[0]);const out=[];for(const chunk of chunks){out.push(...chunk.flatMap(d=>behaviorStampsForDab(generator,d,s,rgb)));s=structuredClone(s)}return {out,snapshot:s.sequentialRandom}}
    const continuous=render([inputs]),replayed=render([inputs.slice(0,1),inputs.slice(1,3),inputs.slice(3)])
    expect(replayed).toEqual(continuous)
    expect(continuous.out).toHaveLength(3)
    expect(continuous.snapshot?.draws).toBe(6)
  })
  it('probes source spacing without moving the placement cursor or gesture state',()=>{
    const d={...dab(),size:2.3,sourceSize:2},s=state(d),before=structuredClone(s)
    for(let i=0;i<10;i++) {
      const axes=brushSourceSpacingAxes(brush,d,s,{mode:'diameter',coefficient:1},1,0)
      expect(axes.x).toBe(2);expect(axes.y).toBe(2)
    }
    expect(s).toEqual(before)
    expect(behaviorStampsForDab(brush,d,s,rgb)).toEqual(behaviorStampsForDab(brush,d,state(d),rgb))
  })
  it('keeps source state through chunks and cloneable speculative previews',()=>{
    const input=Array.from({length:12},(_,i)=>dab(i,i===3?0:1))
    const whole=state(),chunk=state()
    const expected=input.flatMap(d=>behaviorStampsForDab(brush,d,whole,rgb))
    const actual=[]
    let current=chunk
    for(let i=0;i<input.length;i+=3){
      const preview=structuredClone(current)
      behaviorStampsForDab(brush,{...dab(90),sourceScale:.5},preview,rgb)
      actual.push(...input.slice(i,i+3).flatMap(d=>behaviorStampsForDab(brush,d,current,rgb)))
      current=structuredClone(current)
    }
    expect(actual).toEqual(expected)
    expect(current.sequentialRandom).toEqual(whole.sequentialRandom)
    expect(current.sequentialRandom?.draws).toBe(22)
  })
  it('rejects missing recorded geometry before any state advancement',()=>{
    const s=state(),before=structuredClone(s)
    const invalid={...dab(),sourceScale:undefined}
    expect(()=>behaviorStampsForDab(brush,invalid,s,rgb)).toThrow(/sourceScale/)
    expect(s).toEqual(before)
  })
  it('leaves historical coordinate-hash placement unchanged by unrelated explicit seeds',()=>{
    const old={...brush,behavior:{...brush.behavior!,sequentialRandom:undefined}}
    const a=beginBrushBehavior(dab(),brushExecutionContext(seeds)),b=beginBrushBehavior(dab(),brushExecutionContext({...seeds,sequentialSeed:0}))
    expect(behaviorStampsForDab(old,dab(),a,rgb)).toEqual(behaviorStampsForDab(old,dab(),b,rgb))
    expect(a.sequentialRandom).toBeUndefined()
    expect(b.sequentialRandom).toBeUndefined()
  })
})

describe('sequential Pixel opacity and flow', () => {
  it('uses Opacity then Flow without drawing during spacing probes or rejected requests', () => {
    const fuzzy = {control:'random', minimum:0, jitter:0} as const
    const pixel: BrushDescriptor = {
      ...brush,
      version: 33,
      scatter: undefined,
      behavior: {
        version: 2,
        spacing: brush.behavior!.spacing,
        modulations: {opacity: [fuzzy], flow: [fuzzy]},
        sequentialRandom: {version:1, kind:'qt5Taus88', policy:'opacityFlow'},
      },
    }
    const input = dab()
    const stroke = state(input)
    const random = new KritaRandomSource(seeds.sequentialSeed)
    brushSourceSpacingAxes(pixel,input,stroke,{mode:'diameter',coefficient:1},1,0)
    expect(behaviorStampsForDab(pixel,dab(0,0),stroke,rgb)).toEqual([])
    expect(stroke.sequentialRandom).toBeUndefined()
    for (let request = 0; request < 2; request++) {
      const [stamp] = behaviorStampsForDab(pixel,input,stroke,rgb)
      expect(stamp.opacityScale).toBe(random.generateNormalized())
      expect(stamp.flowScale).toBe(random.generateNormalized())
    }
    expect(stroke.sequentialRandom).toEqual(random.snapshot())
  })
  it('draws once for compound Fuzzy opacity and does not draw for pressure flow', () => {
    const pressure = {control:'pressure' as const, minimum:0, jitter:0}
    const fuzzy = {control:'random' as const, minimum:0, jitter:0}
    const pixel: BrushDescriptor = {
      ...brush,
      version: 33,
      scatter: undefined,
      behavior: {
        version: 2,
        spacing: brush.behavior!.spacing,
        modulations: {
          opacity: [{control:'off', minimum:0, jitter:0, combine:{
            mode:'product', scaling:[pressure], additive:[fuzzy],
          }}],
          flow: [pressure],
        },
        sequentialRandom: {version:1, kind:'qt5Taus88', policy:'opacityFlow'},
      },
    }
    const input = {...dab(), pressure:.5}
    const stroke = state(input)
    const random = new KritaRandomSource(seeds.sequentialSeed)
    const [stamp] = behaviorStampsForDab(pixel,input,stroke,rgb)
    expect(stamp.opacityScale).toBeCloseTo(.5 * random.generateNormalized(), 14)
    expect(stamp.flowScale).toBe(.5)
    expect(stroke.sequentialRandom).toEqual(random.snapshot())
  })

  it('uses deterministic Size for geometry before drawing Fuzzy opacity', () => {
    const pixel: BrushDescriptor = {
      ...brush,
      version: 33,
      scatter: undefined,
      behavior: {
        version: 2,
        spacing: brush.behavior!.spacing,
        modulations: {
          size: [{control:'pressure', minimum:0, jitter:0}],
          opacity: [{control:'random', minimum:0, jitter:0}],
        },
        sequentialRandom: {version:1, kind:'qt5Taus88', policy:'opacityFlow'},
      },
    }
    const input = {...dab(), pressure:.5}
    const stroke = state(input)
    const random = new KritaRandomSource(seeds.sequentialSeed)
    const axes = brushSourceSpacingAxes(pixel,input,stroke,{mode:'diameter',coefficient:1},1,0)
    expect(axes.x).toBe(12)
    expect(stroke.sequentialRandom).toBeUndefined()
    const [stamp] = behaviorStampsForDab(pixel,input,stroke,rgb)
    expect(stamp.sourceDiameter).toBe(12)
    expect(stamp.opacityScale).toBe(random.generateNormalized())
    expect(stroke.sequentialRandom).toEqual(random.snapshot())
  })

  it('draws Fuzzy Scatter, then XY placement, then Opacity and Flow', () => {
    const fuzzy = {control:'random' as const, minimum:0, jitter:0}
    const pixel: BrushDescriptor = {
      ...brush,
      version: 33,
      behavior: {
        ...brush.behavior!,
        modulations: {scatter:[fuzzy], opacity:[fuzzy], flow:[fuzzy]},
        sequentialRandom: {version:1, kind:'qt5Taus88', policy:'opacityFlow'},
      },
    }
    const input = dab()
    const stroke = state(input)
    const random = new KritaRandomSource(seeds.sequentialSeed)
    brushSourceSpacingAxes(pixel,input,stroke,{mode:'diameter',coefficient:1},1,0)
    expect(stroke.sequentialRandom).toBeUndefined()
    const amplitude = brush.scatter!.radius * random.generateNormalized()
    const x = input.x + (2 * random.generateNormalized() - 1) * 24 * amplitude
    const y = input.y + (2 * random.generateNormalized() - 1) * 24 * amplitude
    const [stamp] = behaviorStampsForDab(pixel,input,stroke,rgb)
    expect(stamp.x).toBe(x)
    expect(stamp.y).toBe(y)
    expect(stamp.opacityScale).toBe(random.generateNormalized())
    expect(stamp.flowScale).toBe(random.generateNormalized())
    expect(stroke.sequentialRandom).toEqual(random.snapshot())
  })

  it('uses the captured axis direction and exactly one placement draw', () => {
    const fuzzy = {control:'random' as const, minimum:0, jitter:0}
    const pixel: BrushDescriptor = {
      ...brush,
      version:34,
      behavior:{
        ...brush.behavior!,
        strokeInput:{version:1, initialDirection:'cursorHistory'},
        scatter:{placement:'pathUniform', bothAxes:false, countJitter:0},
        modulations:{opacity:[fuzzy]},
        sequentialRandom:{version:1, kind:'qt5Taus88', policy:'opacityFlow'},
      },
    }
    const input = {...dab(), sourceAngle:Math.PI/2}
    const random = new KritaRandomSource(seeds.sequentialSeed)
    const stroke = state(input)
    const along = Math.fround((2 * random.generateNormalized() - 1) * 24 * brush.scatter!.radius)
    const [stamp] = behaviorStampsForDab(pixel,input,stroke,rgb)
    expect(stamp.x).toBeCloseTo(input.x, 14)
    expect(stamp.y).toBe(input.y + along)
    expect(stamp.opacityScale).toBe(random.generateNormalized())
    expect(stroke.sequentialRandom).toEqual(random.snapshot())
  })

  it('samples Rotation and Ratio after Size and before Scatter and deposition', () => {
    const fuzzy = {control:'random' as const, minimum:0, jitter:0}
    const pixel: BrushDescriptor = {
      ...brush,
      version:33,
      behavior:{
        ...brush.behavior!,
        rotation:{follow:0, random:'none', composition:{strength:1, additive:[fuzzy]}},
        modulations:{size:[fuzzy], roundness:[fuzzy], opacity:[fuzzy]},
        sequentialRandom:{version:1, kind:'qt5Taus88', policy:'opacityFlow'},
      },
    }
    const input = dab()
    const replay = state(input)
    const random = new KritaRandomSource(seeds.sequentialSeed)
    const size = random.generateNormalized()
    const angle = brush.tip.angle - Math.PI + Math.PI * (2 * random.generateNormalized() - 1)
    const ratio = random.generateNormalized()
    const geometry = brushRequestGeometry(input.sourceSize!, input.sourceScale! * size, angle,false,ratio)
    const expected = placeBrushRequest(geometry,input.x,input.y,brush.scatter!.radius,random.snapshot())
    const [stamp] = behaviorStampsForDab(pixel,input,replay,rgb)
    expect(stamp.angle).toBeCloseTo(angle)
    expect(stamp.size).toBeCloseTo(input.size * size * Math.max(.02,ratio))
    expect(stamp.x).toBeCloseTo(expected.x)
    expect(stamp.y).toBeCloseTo(expected.y)
    expect(stamp.opacityScale).toBe(KritaRandomSource.restore(expected.snapshot).generateNormalized())
  })

  it('samples standard mask Softness after Flow and before Spacing', () => {
    const fuzzy = {control:'random' as const, minimum:0, jitter:0}
    const pixel: BrushDescriptor = {
      ...brush,
      version:64,
      tip:{...brush.tip, kind:'procedural', profile:{
        kind:'standard', shape:'ellipse', horizontalFade:.5, verticalFade:.5, antialias:false,
      }},
      scatter:undefined,
      behavior:{
        ...brush.behavior!,
        scatter:undefined,
        softness:.8,
        spacing:{mode:'diameter', coefficient:1, dynamics:[fuzzy]},
        modulations:{opacity:[fuzzy], flow:[fuzzy], softness:[fuzzy]},
        sequentialRandom:{version:1, kind:'qt5Taus88', policy:'opacityFlow'},
      },
    }
    const input = dab()
    const replay = state(input)
    const random = new KritaRandomSource(seeds.sequentialSeed)
    const [stamp] = behaviorStampsForDab(pixel,input,replay,rgb)
    expect(stamp.opacityScale).toBe(random.generateNormalized())
    expect(stamp.flowScale).toBe(random.generateNormalized())
    expect(stamp.softnessScale).toBe(.8 * random.generateNormalized())
    expect(stamp.sourceSpacingFactor).toBe(random.generateNormalized())
    expect(replay.sequentialRandom).toEqual(random.snapshot())
  })

  it('consumes Gaussian Softness without changing the mask', () => {
    const fuzzy = {control:'random' as const, minimum:0, jitter:0}
    const pixel: BrushDescriptor = {
      ...brush,
      version:33,
      scatter:undefined,
      behavior:{
        ...brush.behavior!,
        scatter:undefined,
        spacing:{mode:'diameter', coefficient:1, dynamics:[fuzzy]},
        modulations:{softness:[fuzzy]},
        sequentialRandom:{version:1, kind:'qt5Taus88', policy:'opacityFlow'},
      },
    }
    const input = dab()
    const replay = state(input)
    const random = new KritaRandomSource(seeds.sequentialSeed)
    random.generateNormalized()
    const [stamp] = behaviorStampsForDab(pixel,input,replay,rgb)
    expect(stamp.softnessScale).toBeUndefined()
    expect(stamp.sourceSpacingFactor).toBe(random.generateNormalized())
    expect(replay.sequentialRandom).toEqual(random.snapshot())
  })

  it('reads the previously registered Distance, including requests too small to paint', () => {
    const pixel: BrushDescriptor = {
      ...brush,
      version:33,
      behavior:{
        ...brush.behavior!,
        modulations:{
          size:[{control:'random', minimum:0, jitter:0}],
          opacity:[{control:'distance', minimum:0, jitter:0, period:20}],
        },
        sequentialRandom:{version:1, kind:'qt5Taus88', policy:'opacityFlow'},
      },
    }
    const replay = state()
    expect(behaviorStampsForDab(pixel,dab(0),replay,rgb)[0].opacityScale).toBe(0)
    expect(behaviorStampsForDab(pixel,dab(1,0),replay,rgb)).toEqual([])
    expect(behaviorStampsForDab(pixel,dab(2),replay,rgb)[0].opacityScale).toBe(.25)
    expect(behaviorStampsForDab(pixel,dab(3),replay,rgb)[0].opacityScale).toBe(.5)
  })

  it('uses the same Size and deposition draws for author spacing and replay', () => {
    const fuzzy = {control:'random' as const, minimum:0, jitter:0}
    const profile = {mode:'diameter' as const, coefficient:1, dynamics:[fuzzy]}
    const pixel: BrushDescriptor = {
      ...brush,
      version:33,
      behavior:{
        ...brush.behavior!,
        spacing:profile,
        modulations:{size:[fuzzy], opacity:[fuzzy], flow:[fuzzy]},
        sequentialRandom:{version:1, kind:'qt5Taus88', policy:'opacityFlow'},
      },
    }
    const input = dab()
    const author = state(input)
    const replay = state(input)
    const random = new KritaRandomSource(seeds.sequentialSeed)
    const small = dab(0,0)
    expect(brushSourceSpacingAxes(pixel,small,author,profile,1,0,undefined,true).x).toBe(.5)
    expect(behaviorStampsForDab(pixel,small,replay,rgb)).toEqual([])
    random.generateNormalized()
    expect(author.sequentialRandom).toEqual(random.snapshot())
    expect(replay.sequentialRandom).toEqual(author.sequentialRandom)
    const diameter = 24 * random.generateNormalized()
    // Scatter consumes the next two draws before opacity, flow and spacing.
    random.generateNormalized()
    random.generateNormalized()
    random.generateNormalized()
    random.generateNormalized()
    const spacingFactor = random.generateNormalized()
    const axes = brushSourceSpacingAxes(pixel,input,author,profile,1,0,undefined,true)
    const [stamp] = behaviorStampsForDab(pixel,input,replay,rgb)
    expect(axes.x).toBe(Math.max(.5,diameter*spacingFactor))
    expect(stamp.sourceDiameter).toBe(diameter)
    expect(author.sequentialRandom).toEqual(random.snapshot())
    expect(replay.sequentialRandom).toEqual(author.sequentialRandom)
  })

})

it('combines a single Fuzzy rotation draw with the maximum pressure so far', () => {
  const pixel: BrushDescriptor = {
    ...brush,
    version:33,
    scatter:undefined,
    behavior:{
      version:2,
      rotation:{follow:0, random:'none', composition:{
        strength:1,
        additive:[{control:'random', minimum:0, jitter:0}],
        scaling:[{control:'pressureIn', minimum:0, jitter:0}],
      }},
      sequentialRandom:{version:1, kind:'qt5Taus88', policy:'opacityFlow'},
    },
  }
  const inputs = unpackDabs(packDabs([.25, 1, .25].map((pressure,i) => ({...dab(i), pressure}))))
  let replay = state(inputs[0])
  const random = new KritaRandomSource(seeds.sequentialSeed)
  for (const [i, input] of inputs.entries()) {
    replay = structuredClone(replay)
    const pressure = i === 0 ? input.pressure : 1
    const fuzzy = random.generateNormalized()
    expect(behaviorStampsForDab(pixel,input,replay,rgb)[0].angle).toBeCloseTo(-Math.PI + 2*Math.PI*(fuzzy-pressure))
    expect(replay.sequentialRandom).toEqual(random.snapshot())
  }
})

describe('ordered Pixel spacing refreshes', () => {
  it('records refresh draws on the next request and replays across packed chunks', () => {
    const fuzzy = {control:'random' as const, minimum:0, jitter:0}
    const profile = {mode:'diameter' as const, coefficient:1, dynamics:[fuzzy], isotropic:true}
    const pixel: BrushDescriptor = {
      ...brush,
      version:33,
      scatter:undefined,
      behavior:{
        version:2,
        spacing:profile,
        modulations:{opacity:[fuzzy]},
        sequentialRandom:{version:1, kind:'qt5Taus88', policy:'opacityFlow', updateSpacingBetweenDabs:true},
      },
    }
    const sampler = new DabSystem({spacingFactor:1, shaping:{...PENCIL_DAB_SHAPING, size:()=>1, aspect:()=>1}})
    sampler.captureSourceSize = true
    sampler.brushExecution = brushExecutionContext(seeds)
    sampler.autoSpacing = {...profile, brush:pixel, sizeMultiplier:1}
    const [first] = sampler.startStroke(20,30,1,0,0,24,0,0,0)
    expect(sampler.continueStroke(20,30,1,0,0,24,0,0,49)).toEqual([])
    expect(sampler.continueStroke(20,30,1,0,0,24,0,0,50)).toEqual([])
    expect(sampler.continueStroke(20,30,1,0,0,24,0,0,100)).toEqual([])
    const next = sampler.continueStroke(60,30,1,0,0,24,0,0,110)
    expect(next[0].spacingRandomDraws).toBe(2)
    expect(next.slice(1).every(d => d.spacingRandomDraws === undefined)).toBe(true)
    const random = new KritaRandomSource(seeds.sequentialSeed)
    const replay = state(first)
    const [firstStamp] = behaviorStampsForDab(pixel,unpackDabs(packDabs([first]))[0],replay,rgb)
    expect(firstStamp.opacityScale).toBe(random.generateNormalized())
    random.generate()
    random.generate()
    const refreshedSpacing = Math.max(.5,24 * random.generateNormalized())
    const [second] = unpackDabs(packDabs(next))
    expect(second.x).toBeCloseTo(20 + refreshedSpacing, 4)
    expect(behaviorStampsForDab(pixel,second,replay,rgb)[0].opacityScale).toBe(random.generateNormalized())
  })

  it('jumps to the same Taus88 state as consecutive draws', () => {
    const ordinary = new KritaRandomSource(seeds.sequentialSeed)
    const advanced = ordinary.clone()
    for (let i=0; i<12345; i++) ordinary.generate()
    advanced.advance(12345)
    expect(advanced.snapshot()).toEqual(ordinary.snapshot())
  })
})
