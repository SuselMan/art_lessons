import {expect,it} from 'vitest'
import {isBrushLibrary} from './brushes'
import {hasKritaTilt215Scope} from './brushKritaTilt215'

const library=()=>({schemaVersion:1,assets:[],skipped:[],brushes:[{name:'Tilt',source:'x',warnings:[],descriptor:{id:'imported-'+ 'a'.repeat(16),version:215,model:'stamp',category:'paint',tip:{kind:'round',hardness:1,aspect:1,angle:0,rotation:'fixed'},paperInteraction:0,spacing:.1,flow:.6,flowPer:'stamp',opacity:1,pressureSmoothingPx:0,sizeByPressure:[[0,1],[1,1]],flowByPressure:[[0,1],[1,1]],opacityByPressure:[[0,1],[1,1]],behavior:{version:2,modulations:{opacity:[{control:'kritaTiltX',minimum:0,jitter:0}]}}}}]})
it('restricts new tilt semantics to root 215 size, opacity or flow',()=>{
 const l=library();expect(hasKritaTilt215Scope(l.brushes[0].descriptor)).toBe(true);expect(isBrushLibrary(l)).toBe(true)
 const size=library();(size.brushes[0].descriptor.behavior.modulations as any).size=[{control:'kritaTiltY',minimum:0,jitter:0}];expect(isBrushLibrary(size)).toBe(true)
 const extended=library(),b=extended.brushes[0].descriptor.behavior as any;delete b.modulations;b.spacing={mode:'diameter',coefficient:.2,dynamics:[{control:'kritaTiltY',minimum:0,jitter:0}]};b.mirror={value:1,horizontal:true,vertical:false,dynamics:[{control:'kritaTiltX',minimum:0,jitter:0}]};expect(isBrushLibrary(extended)).toBe(true)
 for(const change of [(d:any)=>d.version=27,(d:any)=>d.behavior.modulations.grainDepth=d.behavior.modulations.opacity,(d:any)=>d.behavior.timing={version:1,rate:20,ignoreDistanceSpacing:false},(d:any)=>d.behavior.modulations.opacity[0].control='tiltX']){const x=library();change(x.brushes[0].descriptor);expect(isBrushLibrary(x)).toBe(false)}
})
