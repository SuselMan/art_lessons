import {describe,it,expect}from'vitest'
import{hasColorSmudge193Scope,isColorSmudge193Wash,COLOR_SMUDGE193_COMPOSITES,COLOR_SMUDGE193_WASH_COMPOSITES,resolveStationary195Role,isBrushLibrary,hasBrushSourceInputs,type BrushDescriptor}from'./brushes.js'
import{BRUSH_BLEND_MODES,type BrushBlendMode}from'./brushBehavior.js'
import{filter147}from'./filterSmudge147.testFixture.js'
import{library192,FILTER192_MASK,FILTER192_FRAME}from'./filterMask192.testFixture.js'
function smudge(modern=false):BrushDescriptor{
 const d=filter147();delete d.filter;d.version=193;d.mixer={load:0,initialLoad:0,strength:1,pickup:.6,smearAlpha:true,source:'previousCanvas',colorRateComposite:'normal',...(modern?{algorithm:'krita-mask' as const}:{})};return d
}
describe('whole Color Smudge193 combinations',()=>{
 it('admits each foreground operation with both strategies, both source choices and dulling',()=>{
  for(const modern of[false,true])for(const mode of COLOR_SMUDGE193_COMPOSITES)for(const source of['previousCanvas','projectionCanvas']as const){
   const d=smudge(modern);d.mixer!.colorRateComposite=mode;d.mixer!.source=source;d.mixer!.sampling={mode:modern?'maskMean':'adaptiveMean',radius:modern?.7:2};d.mixer!.foreground={gradient:{rate:.7,value:.6}};if(mode==='erase')d.behavior!.erase=true
   expect(hasColorSmudge193Scope(d),`${modern}/${mode}/${source}`).toBe(true);expect(isBrushLibrary(library192(d)),`${modern}/${mode}/${source}`).toBe(true)
  }
 })
 it('retains procedural shapes and actual unequal selected-frame resources',()=>{
  const d=smudge(true);d.tip={kind:'procedural',hardness:1,aspect:1.4,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'rectangle',horizontalFade:.2,verticalFade:.7,antialias:true},autoNoise:{version:1,density:.5,randomness:.3},autoShape:{version:1,spikes:5}};expect(isBrushLibrary(library192(d))).toBe(true)
  d.tip={kind:'bitmap',hardness:1,aspect:1,angle:0,rotation:'fixed',mask:FILTER192_MASK,maskBounds:{x:0,y:0,width:1,height:1},animation:{mode:'pressure',rank:2,frames:[FILTER192_MASK,FILTER192_FRAME],geometry:{version:1,frames:[{sourceWidth:4,sourceHeight:4,maskBounds:{x:0,y:0,width:1,height:1}},{sourceWidth:2,sourceHeight:4,maskBounds:{x:0,y:0,width:1,height:1}}]}}};expect(isBrushLibrary(library192(d))).toBe(true)
  d.mixer!.algorithm='krita-stamp';d.tip.color={planes:[FILTER192_MASK,FILTER192_MASK,FILTER192_MASK],frames:[[FILTER192_MASK,FILTER192_MASK,FILTER192_MASK],[FILTER192_FRAME,FILTER192_FRAME,FILTER192_FRAME]]};expect(isBrushLibrary(library192(d))).toBe(true)
  d.tip.color={gradient:{gray:FILTER192_MASK,grayFrames:[FILTER192_MASK,FILTER192_FRAME]}};expect(isBrushLibrary(library192(d))).toBe(true)
  d.tip.animation!.frames[1]=`asset:${'f'.repeat(64)}`;expect(isBrushLibrary(library192(d))).toBe(false)
 })
 it('keeps the native Lightness unshaded source and foreground erasing',()=>{
  const d=smudge(true);d.tip={kind:'bitmap',mask:FILTER192_MASK,hardness:1,aspect:1,angle:0,rotation:'fixed',material:{kind:'lightness',gray:FILTER192_MASK,strength:1}};d.mixer!.paintThickness={value:.5,mode:'overlay'};d.mixer!.colorRateComposite='erase';d.behavior!.erase=true
  expect(isBrushLibrary(library192(d))).toBe(true);d.mixer!.source='projectionCanvas';expect(isBrushLibrary(library192(d))).toBe(false)
 })
 it('retains static non-square source dimensions without inventing an animation',()=>{
  for(const application of ['mask','rgb','gradient','lightness']){
   const d=smudge(true),id=`asset:${'193d'.repeat(16)}`as const
   d.tip={kind:'bitmap',mask:id,hardness:1,aspect:1,angle:0,rotation:'fixed',maskBounds:{x:0,y:0,width:7/8,height:7/8},sourceGeometry:{version:1,width:3,height:7}}
   if(application==='rgb'){d.mixer!.algorithm='krita-stamp';d.tip.color={planes:[id,id,id]}}
   if(application==='gradient'){d.mixer!.algorithm='krita-stamp';d.tip.color={gradient:{gray:id}}}
   if(application==='lightness'){d.tip.material={kind:'lightness',gray:id,strength:1};d.mixer!.paintThickness={value:.5,mode:'overlay'}}
   const l=library192(d);l.assets.push({id,size:8,file:id.slice(6)+'.bin'});expect(isBrushLibrary(l),application).toBe(true)
   d.tip.sourceGeometry!.width=9;expect(isBrushLibrary(l)).toBe(false);d.tip.sourceGeometry!.width=3;d.version=191;expect(isBrushLibrary(l)).toBe(false)
  }
 })
 it('rejects reservoir, foreign engine, unknown composite, Pixel flow and stationary timer',()=>{
  for(const edit of[(d:BrushDescriptor)=>{d.mixer!.load=.1},(d:BrushDescriptor)=>{d.flow=.3},(d:BrushDescriptor)=>{d.behavior!.timing={version:1,rate:10,ignoreDistanceSpacing:true}},(d:BrushDescriptor)=>{Object.assign(d.mixer!,{colorRateComposite:'unregistered'})},(d:BrushDescriptor)=>{d.filter=filter147().filter}]){const d=smudge();edit(d);expect(isBrushLibrary(library192(d))).toBe(false)}
 })
 it('requires captured source geometry for the new whole role and preserves old admission',()=>{
  const d=smudge(),dab={x:0,y:0,size:16,pressure:1,tiltX:0,tiltY:0,aspectRatio:1,angle:0,opacity:1,t:0,sourceSize:16,sourceScale:1,sourceAngle:Math.PI/7};expect(hasBrushSourceInputs(d,[dab])).toBe(true);expect(hasBrushSourceInputs(d,[{...dab,sourceSize:undefined}])).toBe(false)
  d.version=176;d.mixer!.colorRateComposite='softLight';expect(isBrushLibrary(library192(d))).toBe(false)
 })
})
it('admits compound native Scatter only at the matching root target',()=>{
 const d=smudge(),leaf={control:'pressure' as const,minimum:0,jitter:0,curve:[[0,1],[1,1]] as [number,number][]}
 d.scatter={count:1,radius:5,scale:1,sizeJitter:0,angleJitter:0,flowJitter:0}
 d.behavior!.scatter={countJitter:0,bothAxes:true,placement:'xyUniform'}
 d.behavior!.modulations={scatter:[{control:'off',minimum:0,jitter:0,combine:{policy:'native-scatter-v1',mode:'sum',constant:5,scaling:[leaf,leaf],additive:[]}}]}
 expect(isBrushLibrary(library192(d))).toBe(true)
 d.scatter.radius=4;expect(isBrushLibrary(library192(d))).toBe(false)
})
describe('#872 saved Color Smudge Wash',()=>{
 const wash=(blendMode:BrushBlendMode='normal')=>{const d=smudge(true);d.mixer!.colorRateComposite='alphaDarken';d.behavior!.rendering={...d.behavior!.rendering!,mode:'buildUp',accumulation:'alphaDarken',blendMode};return d}
 it('admits the indirect stroke with every Grafetto merge composite',()=>{
  for(const mode of BRUSH_BLEND_MODES){const d=wash(mode);expect(isColorSmudge193Wash(d),mode).toBe(true);expect(isBrushLibrary(library192(d)),mode).toBe(true)}
  const legacy=wash();delete legacy.mixer!.algorithm;expect(isBrushLibrary(library192(legacy))).toBe(true)
  const plain=smudge(true);expect(isColorSmudge193Wash(plain)).toBe(false)
 })
 it('admits overlay source, stamp colour and preset merge ops outside BrushBlendMode',()=>{
  const overlay=wash('multiply');overlay.mixer!.source='projectionCanvas';expect(isBrushLibrary(library192(overlay))).toBe(true);expect(isColorSmudge193Wash(overlay)).toBe(true)
  const stamp=wash();stamp.mixer!.algorithm='krita-stamp';stamp.tip={kind:'bitmap',hardness:1,aspect:1,angle:0,rotation:'fixed',mask:FILTER192_MASK,maskBounds:{x:0,y:0,width:1,height:1},color:{planes:[FILTER192_MASK,FILTER192_MASK,FILTER192_MASK]}};expect(isBrushLibrary(library192(stamp))).toBe(true)
  for(const op of COLOR_SMUDGE193_WASH_COMPOSITES){const d=wash();d.mixer!.washComposite=op;expect(isBrushLibrary(library192(d)),op).toBe(true);expect(isColorSmudge193Wash(d),op).toBe(true)}
 })
 it('#872 admits other RGBA8 GenericSC foreground ops and marker merge ops, not Copy',()=>{
  for(const mode of['hsyTint','xor','hardOverlay','pNormA','allanon','modulo','luminositySAI','pixelGreater','dissolve','pixelCopy']as const){const d=smudge(true);d.mixer!.colorRateComposite=mode;expect(hasColorSmudge193Scope(d),mode).toBe(true);expect(isBrushLibrary(library192(d)),mode).toBe(true)}
  const foregroundCopy=smudge(true);Object.assign(foregroundCopy.mixer!,{colorRateComposite:'copy'});expect(hasColorSmudge193Scope(foregroundCopy)).toBe(false)
  for(const op of['hsyTint','xor','modulo','luminositySAI','greater','dissolve']as const){const d=wash();d.mixer!.washComposite=op;expect(isBrushLibrary(library192(d)),op).toBe(true)}
  const copy=wash();Object.assign(copy.mixer!,{washComposite:'copy'});expect(isBrushLibrary(library192(copy))).toBe(false)
 })
 it('admits airbrushed Wash as the stationary195 Smudge role',()=>{
  const d=wash('screen');d.version=195;d.behavior!.timing={version:2,rate:20,hostRate:20,updateSpacingBetweenDabs:false,ignoreDistanceSpacing:false}
  expect(resolveStationary195Role(d)).toMatchObject({family:'smudge'});expect(isBrushLibrary(library192(d))).toBe(true);expect(isColorSmudge193Wash(d)).toBe(true)
 })
 it('rejects Lightness, erase flag, misplaced merge ops and mismatched colour-rate ops',()=>{
  const edits:Array<(d:BrushDescriptor)=>void>=[
   d=>{d.mixer!.algorithm='krita-stamp'},
   d=>{d.mixer!.paintThickness={value:.5,mode:'overlay'}},
   d=>{d.behavior!.erase=true},
   d=>{d.mixer!.colorRateComposite='normal'},
   d=>{d.behavior!.rendering!.accumulation='directOver'},
   d=>{d.mixer!.washComposite='grainMerge';d.behavior!.rendering!.blendMode='multiply'},
   d=>{d.mixer!.washComposite='dodge' as never},
   d=>{d.mixer!.washComposite='erase';d.mixer!.colorRateComposite='normal';d.behavior!.rendering!.accumulation='directOver'},
  ]
  for(const[i,edit]of edits.entries()){const d=wash();edit(d);expect(isBrushLibrary(library192(d)),String(i)).toBe(false)}
 })
})
