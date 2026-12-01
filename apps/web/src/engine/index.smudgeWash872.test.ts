import {expect,it,vi} from 'vitest'
import {type BrushDescriptor,type Dab} from '@grafetto/shared'
import {digitalBrushFromPreset} from './src/presets/digitalBrushPresets'
import {installBrushLibrary} from './brushLibrary'
import {createTestEngine,dab,expectPixelsEqual,fillStroke,makeLayerAdd,makeStroke,paperReady,readLayerPixels,simulateStroke} from './testing/engineTestUtils'

// #872: saved Krita Color Smudge Wash paints through a stroke-local scratch.
let serial=0x872000
function brush(wash:boolean,blendMode:'normal'|'multiply'='normal'):BrushDescriptor{
 const b=structuredClone(digitalBrushFromPreset('hard-round'))
 b.id='imported-'+(++serial).toString(16).padStart(24,'0');b.version=193;b.model='mixer';b.paperInteraction=0
 b.flow=1;b.flowPer='stamp';b.flowByPressure=[[0,1],[1,1]];b.opacityByPressure=[[0,1],[1,1]];b.sizeByPressure=[[0,1],[1,1]]
 b.tip={kind:'procedural',hardness:1,aspect:1,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:true}}
 b.behavior={version:2,rendering:{mode:'buildUp',accumulation:wash?'alphaDarken':'directOver',blendMode,wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}}
 b.mixer={load:0,initialLoad:0,pickup:.7,strength:1,source:'previousCanvas',smearAlpha:true,foreground:{rate:.6},algorithm:'krita-mask',colorRateComposite:wash?'alphaDarken':'normal'}
 installBrushLibrary({schemaVersion:1,brushes:[{name:'Wash872',source:'qa',warnings:[],descriptor:b}],assets:[],skipped:[]})
 return b
}
const preset=(b:BrushDescriptor)=>`brush:${b.id}@193`
const line=():Dab[]=>[14,18,22,26,30,34,38,42,46,50].map((x,i)=>dab(x,32,{size:10,sourceSize:10,sourceScale:1,sourceAngle:0,sourceTwist:180,sourceTangentialPressure:.5,t:i}))
async function setup(userId='peer',remote=true){
 const {engine}=createTestEngine({userId},{width:64,height:64})
 await paperReady(engine)
 if(remote){engine.appendOperation(makeLayerAdd('peer','ink'),'remote');engine.appendOperation(fillStroke('peer','ink',14,32,8),'remote')}
 return engine
}
const op=(b:BrushDescriptor,dabs:Dab[],end:boolean)=>makeStroke('peer','ink',dabs,{tool:'digitalBrush',preset:preset(b),color:[1,0,0],strokeId:'wash872',...(end?{strokeEnd:true}:{})})
const spies=(e:ReturnType<typeof createTestEngine>['engine'])=>({present:vi.spyOn(e['_brush'] as unknown as {presentColorSmudgeWash:(...a:unknown[])=>void},'presentColorSmudgeWash'),paint:vi.spyOn(e['_smudge'] as unknown as {paint:(...a:unknown[])=>void},'paint')})
const pixels=async(wash?:boolean)=>{const e=await setup();try{const s=spies(e);if(wash!==undefined)e.appendOperation(op(brush(wash),line(),true),'remote');return {px:readLayerPixels(e,'ink')!,present:s.present.mock.calls.length}}finally{e.destroy()}}

// MockGL stores one scalar per texel, so colour-rate output is not observable here;
// what is observable is which device the smudge reads and writes.
it('non-overlay Wash smudges its own stroke scratch, so layer content is not dragged along',async()=>{
 const base=await pixels(),build=await pixels(false),wash=await pixels(true)
 expect(build.px).not.toEqual(base.px);expect(build.present).toBe(0)
 expectPixelsEqual(wash.px,base.px);expect(wash.present).toBeGreaterThan(0)
})
it('Wash merges once per call with the preset composite and stroke opacity, dabs at unit opacity',async()=>{
 const e=await setup(),b=brush(true,'multiply')
 try{
  const s=spies(e),draw=vi.spyOn(e['_smudge'] as unknown as {drawTransferDab:(...a:unknown[])=>void},'drawTransferDab')
  e.appendOperation(op(b,line().map(d=>({...d,opacity:.4})),true),'remote')
  expect(s.present).toHaveBeenCalledTimes(1)
  const [,,,,merged,opacity]=s.present.mock.calls[0] as [unknown,unknown,unknown,unknown,BrushDescriptor,number]
  expect(merged.behavior!.rendering).toMatchObject({accumulation:'alphaDarken',blendMode:'multiply'});expect(opacity).toBeCloseTo(.4)
  expect(draw.mock.calls.length).toBeGreaterThan(0);for(const c of draw.mock.calls)expect((c[1] as Dab).opacity).toBe(1)
 }finally{e.destroy()}
})
it('chunked Wash replay keeps one stroke scratch and equals one-pass replay',async()=>{
 const b=brush(true),whole=await setup(),chunked=await setup()
 try{
  const s=spies(chunked)
  whole.appendOperation(op(b,line(),true),'remote')
  chunked.appendOperation(op(b,line().slice(0,4),false),'remote');chunked.appendOperation(op(b,line().slice(4),true),'remote')
  const scratches=s.paint.mock.calls.map(c=>c[8])
  expect(scratches).toHaveLength(2);expect(scratches[0]).toBeDefined();expect(scratches[1]).toBe(scratches[0])
  expectPixelsEqual(readLayerPixels(chunked,'ink'),readLayerPixels(whole,'ink'))
 }finally{whole.destroy();chunked.destroy()}
})
it('live Wash authoring uses its stroke scratch and equals its committed replay',async()=>{
 const b=brush(true),live=await setup('owner',false),peer=await setup('observer',false)
 try{
  const s=spies(live)
  live.appendOperation(makeLayerAdd('owner','ink'));live.appendOperation(fillStroke('owner','ink',14,32,8))
  live.setActiveLayer('ink');live.setTool('digitalBrush');live.setPencil(preset(b));live.setColor([1,0,0]);live.setSize(10)
  simulateStroke(live,[14,20,26,32,38,44,50].map(x=>({x,y:32})),{pressure:1,timeStamp:0})
  expect(live.getOperations().filter(o=>o.type==='stroke').at(-1)).toMatchObject({tool:'digitalBrush',preset:preset(b)})
  expect(s.present.mock.calls.length).toBeGreaterThan(0);expect(s.paint.mock.calls.every(c=>c[8]!==undefined)).toBe(true)
  for(const o of live.getOperations())peer.appendOperation(o,'remote')
  expectPixelsEqual(readLayerPixels(live,'ink'),readLayerPixels(peer,'ink'))
 }finally{live.destroy();peer.destroy()}
})
