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
 for(const change of [(d:any)=>d.version=27,(d:any)=>d.behavior.modulations.grainDepth=d.behavior.modulations.opacity,(d:any)=>d.behavior.timing={version:1,rate:20,ignoreDistanceSpacing:false},(d:any)=>d.behavior.modulations.opacity[0].control='tiltX']){const x=library();change(x.brushes[0].descriptor);expect(isBrushLibrary(x)).toBe(false)}
})
