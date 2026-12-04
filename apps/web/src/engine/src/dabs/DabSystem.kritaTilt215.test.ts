import {expect,it} from 'vitest'
import {DabSystem} from './DabSystem'
import {DIGITAL_BRUSHES} from '../presets/digitalBrushPresets'
import {PENCIL_DAB_SHAPING} from '../presets/dabShaping'

it('uses captured axis tilt for Size when spacing emitted dabs',()=>{
 const brush={...DIGITAL_BRUSHES[0],version:215,tip:{...DIGITAL_BRUSHES[0].tip,aspect:1,angle:0,rotation:'fixed' as const},scatter:undefined,behavior:{version:2 as const,modulations:{size:[{control:'kritaTiltX' as const,minimum:0,jitter:0}]}}}
 const run=(tilt:number)=>{const d=new DabSystem({spacingFactor:.00001,shaping:{...PENCIL_DAB_SHAPING,size:p=>p,aspect:()=>1,angle:()=>0,pressureSmoothingPx:undefined,tiltSmoothingPx:undefined}});d.autoSpacing={brush,sizeMultiplier:1,coefficient:.2,mode:'diameter',isotropic:true};const out=d.startStroke(0,0,1,tilt,0,20,1);for(let i=1;i<=10;i++)out.push(...d.continueStroke(i*10,0,1,tilt,0,20,1));out.push(...d.endStroke(20,1));return out.map(p=>p.x)}
 const vertical=run(0),tilted=run(30)
 expect(tilted.length).toBeGreaterThan(vertical.length)
 expect(tilted[1]).toBeCloseTo(vertical[1]/2)
})
