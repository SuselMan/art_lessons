import{describe,it,expect}from'vitest'
import{hasSketch194Scope,hasSpray194Scope,isBrushLibrary,isSketchSpray194Component,type BrushDescriptor,type BrushLibrary}from'./brushes.js'
import{sketch173}from'./sketchProcedural173.testFixture.js'
import{sprayRectangle155}from'./brushSprayRectangle155.testFixture.js'
import{hasValidRecordedPenOperation,packDabs}from'./dabCodec.js'
import{library174}from'./sketchGih174.testFixture.js'
import{dab173}from'./sketchProcedural173.testFixture.js'
import{realMaskChild190,realSketch194,realSpray194}from'./brushSketchSpray194.testFixture.js'
const library=(d:BrushDescriptor):BrushLibrary=>({schemaVersion:1,brushes:[{name:'Native consumer',source:'own194.kpp',warnings:[],descriptor:d}],assets:[],skipped:[]})
function sketch():BrushDescriptor{const d=sketch173();d.version=194;d.sketch={...d.sketch!,maskSignal:'native-dab-v1',composite:'copy'};return d}
function spray():BrushDescriptor{const d=sprayRectangle155();d.version=194;d.spray={...d.spray!,composite:'grainExtract'};return d}
function maskChild190():BrushDescriptor{return structuredClone(realMaskChild190)}
function masked(d:BrushDescriptor):BrushDescriptor{d.behavior!.rendering!.accumulation='alphaDarken';d.behavior!.dual={brush:maskChild190(),blendMode:'multiply',sampling:'independent'};return d}
describe('whole native Sketch/Spray194 contract',()=>{
 it('accepts both historical and corrected Spray geometry revisions',()=>{const d=spray();expect(isBrushLibrary(library(d))).toBe(true);d.spray!.version=2;expect(hasSpray194Scope(d)).toBe(true);expect(isBrushLibrary(library(d))).toBe(true)})
 it('admits native noise, spikes, intrinsic aspect, Wash and captured BEGIN source together',()=>{
  const d=spray();d.tip.aspect=2;d.tip.autoShape={version:1,spikes:7};d.behavior!.rendering!.accumulation='alphaDarken';d.spray!.color={...d.spray!.color,sampleInput:true,mixBackground:true,sourcePolicy:'canonical-begin-v1'}
  expect(hasSpray194Scope(d)).toBe(true);expect(isBrushLibrary(library(d))).toBe(true)
 })
 it('admits prepared Sketch Gaussian/noise selection without Pixel pigment semantics',()=>{
  const d=sketch();d.tip.profile={kind:'gaussian2D',shape:'ellipse',horizontalFade:.3,verticalFade:.7,antialias:true};d.tip.aspect=2;d.tip.autoNoise={version:1,density:.4,randomness:.6};d.behavior!.rendering!.accumulation='alphaDarken'
  expect(hasSketch194Scope(d)).toBe(true);expect(isBrushLibrary(library(d))).toBe(true)
 })
 it('keeps composition explicit, rejecting unknown and contradictory native operations',()=>{
  const d=sketch();delete d.sketch!.composite;expect(isBrushLibrary(library(d))).toBe(false)
  d.sketch!.composite='copy';d.behavior!.erase=true;expect(isBrushLibrary(library(d))).toBe(false)
  d.sketch!.composite='normal';expect(isBrushLibrary(library(d))).toBe(true)
  d.behavior!.rendering!.blendMode='multiply';expect(isBrushLibrary(library(d))).toBe(false)
 })
 it('cannot smuggle a second engine or unsupported Pixel-only resource stage into native scope',()=>{
  const d=sketch();d.spray=spray().spray;expect(isBrushLibrary(library(d))).toBe(false);delete d.spray
  d.behavior!.modulations={flow:[{control:'pressure',minimum:0,jitter:0}]};expect(isBrushLibrary(library(d))).toBe(false)
  delete d.behavior!.modulations;d.behavior!.timing={version:1,rate:20,ignoreDistanceSpacing:false};expect(isBrushLibrary(library(d))).toBe(false)
 })
 it('rejects native consumers as dual children while retaining the ordinary parent',()=>{
  const parent=sprayRectangle155();delete parent.spray;parent.version=25;parent.tip={kind:"round",hardness:1,aspect:1,angle:0,rotation:"fixed"};parent.behavior={version:2};
  expect(isBrushLibrary(library(parent))).toBe(true)
  for(const child of[sketch(),spray()]){parent.behavior.dual={brush:child,blendMode:'multiply',sampling:'independent'};expect(isBrushLibrary(library(parent))).toBe(false)}
 })
 it('requires original dimensions for an animated Sketch mask',()=>{
  const l=library174(),d=l.brushes[0].descriptor;d.version=194;d.sketch!.maskSignal='native-dab-v1';d.sketch!.composite='normal';delete d.sketch!.maskSize
  expect(isBrushLibrary(l)).toBe(false)
  d.tip.animation!.geometry={version:1,frames:[0,1].map(()=>({sourceWidth:4,sourceHeight:4,maskBounds:{x:0,y:0,width:1,height:1}}))};expect(isBrushLibrary(l)).toBe(true)
 })
 it('does not grant historical tokens the new mask/composite contract',()=>{
  const d=sketch();d.version=173;expect(isBrushLibrary(library(d))).toBe(false)
  expect(isBrushLibrary(library(sketch173()))).toBe(true);expect(isBrushLibrary(library(sprayRectangle155()))).toBe(true)
 })
 it('requires all five canonical source channels before operation permission shortcuts',()=>{
  const dab={...dab173,sourceSize:8,sourceScale:1,sourceAngle:.25,sourceTwist:0,sourceTangentialPressure:.5};const op={type:'stroke',preset:'brush:own194@194',dabs:[dab]}
  expect(hasValidRecordedPenOperation(op)).toBe(true);expect(hasValidRecordedPenOperation({...op,dabs:undefined,dabsPacked:packDabs([dab])})).toBe(true)
  for(const key of ['sourceSize','sourceScale','sourceAngle','sourceTwist','sourceTangentialPressure']as const){const bad={...dab};delete bad[key];expect(hasValidRecordedPenOperation({...op,dabs:[bad]})).toBe(false)}
 })
 it('admits a native Wash masking child as an independent GrayA dual for both families',()=>{
  for(const d of[masked(sketch()),masked(spray())]){
   expect(d.sketch?hasSketch194Scope(d):hasSpray194Scope(d)).toBe(true)
   expect(isBrushLibrary(library(d))).toBe(true)
   expect(isSketchSpray194Component(d,d.behavior!.dual!.brush)).toBe(true)
   expect(isSketchSpray194Component(d,structuredClone(d.behavior!.dual!.brush))).toBe(false)
  }
 })
 it('admits the real importer descriptors of both families',()=>{
  for(const d of[realSketch194,realSpray194]){
   expect(d.sketch?hasSketch194Scope(d):hasSpray194Scope(d)).toBe(true)
   expect(isBrushLibrary(library(d))).toBe(true)
   expect(d.behavior!.dual!.brush.version).toBe(190)
   expect(isSketchSpray194Component(d,d.behavior!.dual!.brush)).toBe(true)
   expect(isSketchSpray194Component(d,structuredClone(d.behavior!.dual!.brush))).toBe(false)
  }
 })
 it('admits rank-one alpha mask tensor products through 1024',()=>{const d=masked(spray()),c=library174(),child=d.behavior!.dual!.brush;child.tip=structuredClone(c.brushes[0].descriptor.tip);child.tip.animation={mode:'dimensions',frames:[...child.tip.animation!.frames],dimensions:[{mode:'pressure',rank:1},{mode:'incremental',rank:16},{mode:'constant',rank:16}]};const l=library(d);l.assets=c.assets;expect(isBrushLibrary(l)).toBe(true);child.tip.animation.dimensions![1].rank=32;expect(isBrushLibrary(l)).toBe(true);child.tip.animation.dimensions![1].rank=65;expect(isBrushLibrary(l)).toBe(false)})
 it('admits bounded surplus frames in an alpha native mask tensor',()=>{const d=masked(spray()),c=library174(),child=d.behavior!.dual!.brush;child.tip=structuredClone(c.brushes[0].descriptor.tip);const id=child.tip.mask!;child.tip.animation={mode:'dimensions',frames:[id,id,id,id,id],dimensions:[{mode:'pressure',rank:2},{mode:'constant',rank:1},{mode:'incremental',rank:2}]};const l=library(d);l.assets=c.assets;expect(isBrushLibrary(l)).toBe(true);child.tip.animation.frames.push(id);expect(isBrushLibrary(l)).toBe(false)})
 it('rejects a masking dual outside indirect Wash or with a broken component',()=>{
  const direct=masked(sketch());direct.behavior!.rendering!.accumulation='directOver';expect(isBrushLibrary(library(direct))).toBe(false)
  const child194=masked(sketch());child194.behavior!.dual!.brush.version=194;expect(isBrushLibrary(library(child194))).toBe(false)
  const inline=masked(sketch());(inline.behavior!.dual as {sampling:string}).sampling='inline';expect(isBrushLibrary(library(inline))).toBe(false)
  const blend=masked(sketch());(blend.behavior!.dual as {blendMode:string}).blendMode='normal';expect(isBrushLibrary(library(blend))).toBe(false)
  const nested=masked(sketch());nested.behavior!.dual!.brush.behavior!.dual={brush:maskChild190(),blendMode:'multiply',sampling:'independent'};expect(isBrushLibrary(library(nested))).toBe(false)
  const size=masked(sketch());size.behavior!.dual!.sizePolicy={kind:'resource',diameter:.001};expect(isBrushLibrary(library(size))).toBe(false)
  const timer=masked(sketch());timer.behavior!.timing={version:1,rate:20,ignoreDistanceSpacing:false};expect(isBrushLibrary(library(timer))).toBe(false)
 })
})
