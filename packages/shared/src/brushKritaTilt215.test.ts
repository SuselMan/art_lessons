import {expect,it} from 'vitest'
import {isBrushLibrary} from './brushes'
import {hasKritaTilt215Scope} from './brushKritaTilt215'

const library=()=>({schemaVersion:1,assets:[],skipped:[],brushes:[{name:'Tilt',source:'x',warnings:[],descriptor:{id:'imported-'+ 'a'.repeat(16),version:215,model:'stamp',category:'paint',tip:{kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed'},paperInteraction:0,spacing:.1,flow:.6,flowPer:'stamp',opacity:1,pressureSmoothingPx:0,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],behavior:{version:2,modulations:{opacity:[{control:'kritaTiltX',minimum:0,jitter:0}]}}}}]})
it('restricts new tilt semantics to root 215 size, opacity or flow',()=>{
 const l=library();expect(hasKritaTilt215Scope(l.brushes[0].descriptor)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
 const size=library();(size.brushes[0].descriptor.behavior.modulations as any).size=[{control:'kritaTiltY',minimum:0,jitter:0}];expect(isBrushLibrary(size)).toBe(true)
 const extended=library(),b=extended.brushes[0].descriptor.behavior as any;delete b.modulations;b.spacing={mode:'diameter',coefficient:.2,dynamics:[{control:'kritaTiltY',minimum:0,jitter:0}]};b.mirror={value:1,horizontal:true,vertical:false,dynamics:[{control:'kritaTiltX',minimum:0,jitter:0}]};expect(isBrushLibrary(extended)).toBe(true)
 const scattered=library(),d=scattered.brushes[0].descriptor as any;d.scatter={count:1,radius:.7,scale:1,sizeJitter:0,angleJitter:0,flowJitter:0};d.behavior.scatter={bothAxes:true,countJitter:0,placement:'xyUniform'};d.behavior.modulations.scatter=[{control:'kritaTiltX',minimum:0,jitter:0}];expect(isBrushLibrary(scattered)).toBe(true)
 const soft=library(),s=soft.brushes[0].descriptor as any;s.tip={kind:'procedural',hardness:1,aspect:1,angle:0,rotation:'fixed',profile:{kind:'standard',shape:'ellipse',horizontalFade:1,verticalFade:1,antialias:false}};s.behavior.speedInput={version:1,space:'view',maximum:30,estimator:'grafettoEMA30ms'};s.behavior.softness=.8;s.behavior.modulations.softness=[{control:'kritaTiltY',minimum:0,jitter:0}];expect(isBrushLibrary(soft)).toBe(true)
 const sharp=library(),h=sharp.brushes[0].descriptor as any;h.tip.alphaThreshold={value:.8,softness:.1};h.behavior.modulations.sharpness=[{control:'kritaTiltY',minimum:0,jitter:0}];expect(isBrushLibrary(sharp)).toBe(true);h.tip.alphaThreshold.alignment={width:1,height:1};expect(isBrushLibrary(sharp)).toBe(false)
 const rotation=library(),r=rotation.brushes[0].descriptor as any;delete r.behavior.modulations;r.behavior.rotation={follow:0,random:'none',composition:{strength:1,additive:[],scaling:[{control:'kritaTiltX',minimum:0,jitter:0}]}};expect(isBrushLibrary(rotation)).toBe(true);r.behavior.rotation.composition.additive=r.behavior.rotation.composition.scaling;r.behavior.rotation.composition.scaling=[];expect(isBrushLibrary(rotation)).toBe(false)
 const color=library(),c=color.brushes[0].descriptor as any;delete c.behavior.modulations;c.behavior.colorAdjustment={saturation:{control:'kritaTiltY',minimum:0,jitter:0}};expect(isBrushLibrary(color)).toBe(true);c.version=27;expect(isBrushLibrary(color)).toBe(false)
 for(const change of [(d:any)=>d.version=27,(d:any)=>d.behavior.modulations.grainDepth=d.behavior.modulations.opacity,(d:any)=>d.behavior.timing={version:1,rate:20,ignoreDistanceSpacing:false},(d:any)=>d.behavior.modulations.opacity[0].control='tiltX']){const x=library();change(x.brushes[0].descriptor);expect(isBrushLibrary(x)).toBe(false)}
})

it('admits current-source untimed Deform and rejects its old-source or unrelated dynamics',async()=>{
 const {library160}=await import('./deformTimer160.testFixture')
 const l=library160(),d=l.brushes[0].descriptor;d.version=215;delete d.deform!.sourcePolicy;delete d.behavior!.timing;d.behavior!.modulations={size:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 expect(hasKritaTilt215Scope(d)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
 d.deform!.sourcePolicy='canonical-begin-v1';expect(isBrushLibrary(l)).toBe(false);delete d.deform!.sourcePolicy
 d.behavior!.modulations!.scatter=[{control:'kritaTiltX',minimum:0,jitter:0}];expect(isBrushLibrary(l)).toBe(false)
})

it('admits alpha texture modes and erase resource with axis strength, excludes material modes',()=>{
 const l=library(),d=l.brushes[0].descriptor as any,id='asset:'+'b'.repeat(64)
 ;(l.assets as any[]).push({id,size:2,file:'b'.repeat(64)+'.bin'});d.texture={id,periodPx:2,strength:.8,application:{mode:'multiply',soft:false}}
 d.behavior.modulations.grainDepth=[{control:'kritaTiltX',minimum:0,jitter:0}]
 expect(isBrushLibrary(l)).toBe(true);d.texture.application.mode='subtract';expect(isBrushLibrary(l)).toBe(true)
 for(const mode of ['darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop']){d.texture.application.mode=mode;expect(isBrushLibrary(l)).toBe(true)}
 d.texture.application.mode='multiply';d.texture.eraseId=id;expect(isBrushLibrary(l)).toBe(true);d.texture.material={kind:'lightness',alpha:id};expect(isBrushLibrary(l)).toBe(false)
})

it('admits untimed Curve width axis sensor and rejects legacy and timer policies',async()=>{
 const {library167}=await import('./curveHostTimer167.testFixture')
 const l=library167(),d=l.brushes[0].descriptor;d.version=215;delete d.behavior!.timing;d.curveTrace!.dynamics={width:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 expect(hasKritaTilt215Scope(d)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
 d.version=53;expect(isBrushLibrary(l)).toBe(false);d.version=215;d.behavior!.timing={version:1,rate:40,ignoreDistanceSpacing:true};expect(isBrushLibrary(l)).toBe(false)
})

it('admits axis-driven Hatching dynamics without new timer or texture authority',()=>{
 const l=library(),d=l.brushes[0].descriptor as any;d.hatching={version:1,angle:0,separation:8,thickness:4,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true,dynamics:{thickness:[{control:'kritaTiltX',minimum:0,jitter:0}]}};d.flow=1;delete d.behavior.modulations;d.behavior.rendering={mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}
 expect(hasKritaTilt215Scope(d)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
 d.version=47;expect(isBrushLibrary(l)).toBe(false);d.version=215;d.behavior.timing={version:1,rate:20,ignoreDistanceSpacing:false};expect(isBrushLibrary(l)).toBe(false)
})

it('admits Hatching alpha texture with axis strength and rejects non-native modes',()=>{
 const l=library(),d=l.brushes[0].descriptor as any,id='asset:'+'c'.repeat(64);(l.assets as any[]).push({id,size:2,file:'c'.repeat(64)+'.bin'})
 d.flow=1;d.behavior.rendering={mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'};d.behavior.modulations={grainDepth:[{control:'kritaTiltY',minimum:0,jitter:0}]}
 d.hatching={version:1,angle:0,separation:8,thickness:4,origin:[0,0],style:'none',intervals:4,antialias:true,subpixel:true};d.texture={id,periodPx:2,strength:.8,application:{mode:'multiply',soft:false}}
 expect(isBrushLibrary(l)).toBe(true);d.texture.application.mode='subtract';expect(isBrushLibrary(l)).toBe(true);d.texture.application.mode='overlay';expect(isBrushLibrary(l)).toBe(false)
})

it('requires explicit 215 authority for native tilt elevation',()=>{
 const l=library(),d=l.brushes[0].descriptor as any;d.behavior.modulations.opacity[0].control='kritaTiltElevation';expect(isBrushLibrary(l)).toBe(true)
 d.version=27;expect(isBrushLibrary(l)).toBe(false);d.version=215;d.behavior.modulations.opacity.push({control:'tiltElevation',minimum:0,jitter:0});expect(isBrushLibrary(l)).toBe(false)
})

it('admits the native axis sensor with existing Gaussian and rectangular mask profiles',()=>{
 const l=library(),d=l.brushes[0].descriptor as any;d.tip.profile={kind:'gaussian',fade:.5,antialias:false};expect(isBrushLibrary(l)).toBe(true)
 d.tip.kind='procedural';d.tip.profile={kind:'gaussian2D',shape:'rectangle',horizontalFade:.5,verticalFade:.5,antialias:false};expect(isBrushLibrary(l)).toBe(true)
})

it('admits fixed-hair Bristle axes while preserving separate initialization and ink policies',async()=>{
 const {library135}=await import('./bristleWash135.testFixture')
 const l=library135(),d=l.brushes[0].descriptor;d.version=215;d.behavior!.rendering!.accumulation='directOver';d.behavior!.modulations={size:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 expect(hasKritaTilt215Scope(d)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
 const originalHairs=d.bristle!.hairs;d.bristle!.hairs=[];expect(hasKritaTilt215Scope(d)).toBe(true);expect(isBrushLibrary(l)).toBe(true);d.bristle!.hairs=originalHairs
 d.version=45;expect(isBrushLibrary(l)).toBe(false);d.version=215;(d.bristle as any).initialization={resizePolicy:'mask-population-v1',sourceSide:8};expect(isBrushLibrary(l)).toBe(false)
})

it('retains captured source-size admission for initialized Bristle 215',async()=>{
 const {library141,dab141}=await import('./bristleInitialization141.testFixture')
 const {hasBrushSourceInputs}=await import('./brushes')
 const l=library141(),d=l.brushes[0].descriptor;d.version=215;d.behavior!.modulations={size:[{control:'kritaTiltX',minimum:0,jitter:0}]}
 expect(hasKritaTilt215Scope(d)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
 expect(hasBrushSourceInputs(d,[dab141()])).toBe(true);expect(hasBrushSourceInputs(d,[{...dab141(),sourceSize:undefined}])).toBe(false)
})

it('admits axis sensor in a bounded combined Pixel response and rejects unrelated versions',()=>{
 const l=library(),d=l.brushes[0].descriptor as any;d.behavior.modulations.opacity=[{control:'off',minimum:0,jitter:0,combine:{mode:'max',scaling:[{control:'kritaTiltX',minimum:0,jitter:0},{control:'pressure',minimum:0,jitter:0}],additive:[]}}]
 expect(isBrushLibrary(l)).toBe(true);d.version=57;expect(isBrushLibrary(l)).toBe(false)
})

it('admits explicitly named native tilt sensors in existing Sketch and Spray194',async()=>{
 const {sketch173}=await import('./sketchProcedural173.testFixture'),{sprayRectangle155}=await import('./brushSprayRectangle155.testFixture')
 for(const family of ['sketch','spray'] as const){
  const d:any=family==='sketch'?sketch173():sprayRectangle155();d.version=194
  if(family==='sketch'){d.sketch.maskSignal='native-dab-v1';d.sketch.composite='normal'}else d.spray.composite='normal'
  d.behavior.modulations={size:[{control:'kritaTiltX',minimum:0,jitter:0}]}
  const l={schemaVersion:1,assets:[],skipped:[],brushes:[{name:'native',source:'own.kpp',warnings:[],descriptor:d}]}
  expect(isBrushLibrary(l)).toBe(true);d.behavior.modulations.size[0].control='tiltX';expect(isBrushLibrary(l)).toBe(true)
  d.behavior.modulations.size.push({control:'kritaTiltY',minimum:0,jitter:0});expect(isBrushLibrary(l)).toBe(false)
 }
})

it('admits explicitly named sensors in Smudge193 sampling and paint rates',async()=>{
 const {filter147}=await import('./filterSmudge147.testFixture'),{library192}=await import('./filterMask192.testFixture')
 const d=filter147();delete d.filter;d.version=193;d.mixer={load:0,initialLoad:0,strength:1,pickup:.6,smearAlpha:true,source:'previousCanvas',colorRateComposite:'normal',pickupDynamics:[{control:'kritaTiltX',minimum:0,jitter:0}],foreground:{rate:.7,dynamics:[{control:'kritaTiltElevation',minimum:0,jitter:0}]}}
 expect(isBrushLibrary(library192(d))).toBe(true);d.mixer.pickupDynamics![0].control='tiltX';expect(isBrushLibrary(library192(d))).toBe(false)
})

it('admits native Filter192 axis size and rejects unconsumed spacing sensors',async()=>{
 const {filter192,library192}=await import('./filterMask192.testFixture')
 const d=filter192();d.behavior!.modulations={size:[{control:'kritaTiltX',minimum:0,jitter:0}]};expect(isBrushLibrary(library192(d))).toBe(true)
 d.behavior!.spacing={mode:'diameter',coefficient:.2,dynamics:[{control:'kritaTiltY',minimum:0,jitter:0}]};expect(isBrushLibrary(library192(d))).toBe(false)
})

it('admits ordinary Clone axes and rejects projection or reset authorities',()=>{
 const l=library(),d=l.brushes[0].descriptor as any;d.clone={version:1,moveSourcePoint:true};d.behavior.rendering={mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'};d.behavior.modulations.size=[{control:'kritaTiltX',minimum:0,jitter:0}]
 expect(hasKritaTilt215Scope(d)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
 d.version=54;expect(isBrushLibrary(l)).toBe(false);d.version=215;d.clone.resetSourcePoint=true;expect(isBrushLibrary(l)).toBe(false)
})

it('keeps Clone projection, healing and reset authorities with explicit tilt names',()=>{
 for(const version of [149,152,213]){
  const l=library(),d=l.brushes[0].descriptor as any;d.version=version;d.behavior.rendering={mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'};delete d.behavior.modulations.opacity;d.behavior.modulations.size=[{control:'kritaTiltX',minimum:0,jitter:0}]
  d.clone=version===149?{version:1,moveSourcePoint:true,source:'projectionCanvas',sourcePolicy:'canonical-begin-v1'}:version===152?{version:1,moveSourcePoint:true,sourcePolicy:'canonical-begin-v1',healing:'lab-ratio-v1'}:{version:1,moveSourcePoint:true,resetSourcePoint:true}
  expect(isBrushLibrary(l),String(version)).toBe(true);d.behavior.modulations.size[0].control='tiltX';expect(isBrushLibrary(l),String(version)).toBe(true)
 }
})
it('keeps Tangent Normal revision and confines new tilt sensors to supported dynamics',()=>{
 const l=library(),d=l.brushes[0].descriptor as any;d.version=56;d.tangentNormal={version:1,direction:'tilt',channels:[0,2,4],elevationSensitivity:1,mix:.5};d.behavior.rendering={mode:'buildUp',blendMode:'normal',accumulation:'directOver',wetEdges:0,burntEdges:0,burntEdgesMode:'multiply'}
 expect(isBrushLibrary(l)).toBe(true)
 d.behavior.modulations.opacity[0].control='tiltX';expect(isBrushLibrary(l)).toBe(true)
 d.behavior.modulations.size=[{control:'kritaTiltY',minimum:0,jitter:0}];expect(isBrushLibrary(l)).toBe(false)
 delete d.behavior.modulations.size;d.behavior.modulations.opacity[0].control='kritaTiltX';d.behavior.modulations.flow=[{control:'kritaTiltY',minimum:0,jitter:0}];expect(isBrushLibrary(l)).toBe(false)
})
