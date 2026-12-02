import {isDeformDescriptor} from './brushDeform.js'
import {isCurveTraceDescriptor} from './brushCurveTrace.js'
import {isHatchingDescriptor} from './brushHatching.js'
import {isBristleDescriptor,hasBristleResize141Scope,hasBristleSource143Scope} from './brushBristle.js'
import {hasSketchSpray194Scope} from './brushSketchSpray194.js'
import {hasColorSmudge193Scope} from './brushColorSmudge193.js'
import {hasFilterMask192Scope} from './brushFilterMask192.js'
import {isCloneDescriptor} from './brushClone.js'
import {isTangentNormalDescriptor} from './brushTangentNormal.js'
import {resolveStationary195Role} from './brushStationary195.js'
/** New axis law applies only to explicitly versioned, root brushes. */
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const revision215=['kritaTiltX','kritaTiltY','kritaTiltElevation']
const names=[...revision215,'kritaXTiltDegrees','kritaYTiltDegrees','kritaDeclination']
function controls(value:unknown,wanted:string[]):Record<string,unknown>[] {
 // Geometry arrays are not sensor graphs. Child descriptors are validated by
 // the library walker; never traverse them from the parent's sensor scan.
 const result:Record<string,unknown>[]=[],stack:unknown[]=[value],seen=new Set<object>()
 let budget=50000
 while(stack.length){
  if(--budget<0)return [...result,{control:'__sensor_scan_limit__'}]
  const v=stack.pop()
  if(!v||typeof v!=='object'||seen.has(v))continue
  seen.add(v)
  if(Array.isArray(v)){if(v.length>budget-stack.length)return [...result,{control:'__sensor_scan_limit__'}];for(const child of v)stack.push(child);continue}
  if(!obj(v))continue
  if(wanted.includes(String(v.control)))result.push(v)
  const keys=Object.keys(v)
  if(keys.length>budget-stack.length)return [...result,{control:'__sensor_scan_limit__'}]
  for(const key of keys)if(key!=='hairs'&&key!=='dual')stack.push(v[key])
 }
 return result
}
export function hasKritaTilt215Controls(value:unknown):boolean{return controls(value,revision215).length>0}
/** Existing 194 renderer with explicitly named new sensors; old controls keep their law. */
export function hasSketchTilt194Scope(d:unknown):boolean {
 if(!obj(d)||!hasSketchSpray194Scope(d)||!obj(d.behavior))return false
 const b=d.behavior,found=controls(d,names),allowed:Record<string,unknown>[]=[]
 for(const table of [b.dynamics,b.modulations])if(obj(table))for(const key of ['size','opacity']){
  const v=table[key],list=Array.isArray(v)?v:[v];allowed.push(...list.filter((c):c is Record<string,unknown>=>obj(c)&&names.includes(String(c.control))))
 }
 if(obj(b.rotation)&&obj(b.rotation.composition)&&Array.isArray(b.rotation.composition.scaling))allowed.push(...b.rotation.composition.scaling.filter(c=>obj(c)&&names.includes(String(c.control))))
 if(obj(d.sketch)&&obj(d.sketch.dynamics))for(const v of Object.values(d.sketch.dynamics))if(Array.isArray(v))allowed.push(...v.filter(c=>obj(c)&&names.includes(String(c.control))))
 return found.length>0&&found.every(c=>c.control!=='__sensor_scan_limit__')&&found.length===allowed.length&&controls(d,['tiltX','tiltY','tiltElevation']).length===0
}
/** Existing Smudge193 capability with explicit source sensor names. */
export function hasSmudgeTilt193Scope(d:unknown):boolean {
 if(!obj(d)||!hasColorSmudge193Scope(d)||!obj(d.behavior)||!obj(d.mixer))return false
 const b=d.behavior,m=d.mixer,found=controls(d,names),allowed:Record<string,unknown>[]=[]
 const add=(v:unknown)=>{const list=Array.isArray(v)?v:[v];allowed.push(...list.filter((c):c is Record<string,unknown>=>obj(c)&&names.includes(String(c.control))))}
 for(const table of [b.dynamics,b.modulations])if(obj(table))for(const k of ['size','opacity','roundness','scatter','grainDepth'])add(table[k])
 for(const p of [b.spacing,b.mirror])if(obj(p))add(p.dynamics)
 if(obj(b.rotation)&&obj(b.rotation.composition))add(b.rotation.composition.scaling)
 add(m.pickupDynamics);if(obj(m.sampling))add(m.sampling.radiusDynamics)
 if(obj(m.foreground)){add(m.foreground.dynamics);if(obj(m.foreground.gradient)){add(m.foreground.gradient.dynamics);add(m.foreground.gradient.positionDynamics)}}
 if(obj(m.paintThickness))add(m.paintThickness.dynamics)
 return found.length>0&&found.every(c=>c.control!=='__sensor_scan_limit__')&&found.length===allowed.length&&controls(d,['tiltX','tiltY','tiltElevation']).length===0
}
export function hasFilterTilt192Scope(d:unknown):boolean {
 if(!obj(d)||!hasFilterMask192Scope(d)||!obj(d.behavior))return false
 const b=d.behavior,found=controls(d,names),allowed:Record<string,unknown>[]=[]
 const add=(v:unknown)=>{const list=Array.isArray(v)?v:[v];allowed.push(...list.filter((c):c is Record<string,unknown>=>obj(c)&&names.includes(String(c.control))))}
 for(const table of [b.dynamics,b.modulations])if(obj(table))for(const k of ['size','grainDepth'])add(table[k])
 if(obj(b.mirror))add(b.mirror.dynamics)
 if(obj(b.rotation)&&obj(b.rotation.composition))add(b.rotation.composition.scaling)
 return found.length>0&&found.every(c=>c.control!=='__sensor_scan_limit__')&&found.length===allowed.length&&controls(d,['tiltX','tiltY','tiltElevation']).length===0
}
/** Clone source/repair revisions retain their renderer and source authority. */
export function hasCloneTiltScope(d:unknown):boolean {
 if(!obj(d)||![149,152,200,213,218,219,220,221].includes(Number(d.version))||!obj(d.clone)||!isCloneDescriptor(d)||!obj(d.behavior))return false
 const properties=d.texture===undefined?['size','opacity']:['size','opacity','grainDepth']
 const b=d.behavior,found=controls(d,names),allowed:Record<string,unknown>[]=[]
 const add=(v:unknown)=>{const list=Array.isArray(v)?v:[v];allowed.push(...list.filter((c):c is Record<string,unknown>=>obj(c)&&names.includes(String(c.control))))}
 for(const table of [b.dynamics,b.modulations])if(obj(table))for(const k of properties)add(table[k])
 if(obj(b.rotation)&&obj(b.rotation.composition))add(b.rotation.composition.scaling)
 return found.length>0&&found.every(c=>c.control!=='__sensor_scan_limit__')&&found.length===allowed.length&&controls(d,['tiltX','tiltY','tiltElevation']).length===0
}
/** Preserve the established Tangent Normal rendering revision and RGB calculation. */
export function hasTangentTiltScope(d:unknown):boolean {
 if(!obj(d)||![56,136,206,207,209].includes(Number(d.version))||!obj(d.tangentNormal)||!obj(d.behavior)||!isTangentNormalDescriptor(d))return false
 const b=d.behavior,found=controls(d,names),allowed:Record<string,unknown>[]=[]
 const add=(v:unknown)=>{const list=Array.isArray(v)?v:[v];allowed.push(...list.filter((c):c is Record<string,unknown>=>obj(c)&&names.includes(String(c.control))))}
 for(const table of [b.dynamics,b.modulations])if(obj(table))for(const k of ['size','opacity'])add(table[k])
 if(obj(b.rotation)&&obj(b.rotation.composition))add(b.rotation.composition.scaling)
 return found.length>0&&found.every(c=>c.control!=='__sensor_scan_limit__')&&found.length===allowed.length&&controls(d,['tiltX','tiltY','tiltElevation']).length===0
}
/** Rate is evaluated at author time; the recorded requests retain their timing. */
export function hasStationaryRateTiltScope(d:unknown):boolean {
 if(!obj(d)||!obj(d.behavior)||!obj(d.behavior.timing)||!Array.isArray(d.behavior.timing.rateDynamics))return false
 const role=resolveStationary195Role(d)
 if(!role||!['pixel','smudge','sketch','spray','particle','deform','tangentNormal'].includes(role.family))return false
 const found=controls(d,names),rate=controls(d.behavior.timing.rateDynamics,names)
 return found.length>0&&found.every(c=>c.control!=='__sensor_scan_limit__')&&found.length===rate.length
}
export function hasKritaTilt215Scope(d:unknown):boolean {
 if(!obj(d)||d.version!==215||!obj(d.behavior)||!obj(d.tip))return false
 const deform=d.model==='mixer'&&obj(d.deform)&&d.deform.sourcePolicy===undefined&&d.tip.kind==='round'&&['clone','filter','mypaint','tangentNormal'].every(k=>d[k]===undefined)&&isDeformDescriptor(d)
 const curve=d.model==='stamp'&&obj(d.curveTrace)&&(d.curveTrace.version===2||d.curveTrace.version===3)&&['clone','filter','mypaint','tangentNormal','deform','experiment','particle','grid','hatching'].every(k=>d[k]===undefined)&&isCurveTraceDescriptor(d)
 const hatch=d.model==='stamp'&&obj(d.hatching)&&['clone','filter','mypaint','tangentNormal','deform','experiment','particle','grid'].every(k=>d[k]===undefined)&&isHatchingDescriptor(d)
 const bristle=d.model==='stamp'&&obj(d.bristle)&&d.bristle.version===1&&(d.bristle.initialization===undefined||hasBristleResize141Scope(d)||hasBristleSource143Scope(d))&&['clone','filter','mypaint','tangentNormal','deform','experiment','particle','grid','hatching'].every(k=>d[k]===undefined)&&isBristleDescriptor(d)
 const clone=d.model==='stamp'&&obj(d.clone)&&d.clone.sourcePolicy===undefined&&d.clone.source===undefined&&d.clone.healing===undefined&&d.clone.resetSourcePoint===undefined&&isCloneDescriptor(d)
 if(!deform&&!curve&&!hatch&&!bristle&&!clone&&(d.model!=='stamp'||['mixer','wet','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)))return false
 if(d.texture!==undefined&&(!obj(d.texture)||!obj(d.texture.application)||!['multiply','subtract','darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop'].includes(String(d.texture.application.mode))||d.texture.material!==undefined))return false
 const b=d.behavior,t=d.tip
 if(obj(t.alphaThreshold)&&t.alphaThreshold.alignment!==undefined)return false
 if(Object.keys(b).some(k=>!(deform||bristle||clone?['version','modulations','rendering','spacing','rotation','speedInput']:curve?['version','modulations','rendering','speedInput']:hatch?['version','modulations','rendering','spacing','mirror','speedInput','precision']:['version','modulations','rendering','spacing','mirror','rotation','scatter','speedInput','softness','colorAdjustment','precision']).includes(k))||['animation','color','material','imageSampling','autoNoise','autoShape'].some(k=>t[k]!==undefined)||b.modulations!==undefined&&!obj(b.modulations))return false
 const m=obj(b.modulations)?b.modulations:{},found=controls(d,names)
 if(m.grainDepth!==undefined&&d.texture===undefined)return false
 if(Object.keys(m).some(k=>!(deform||bristle||clone?['size','opacity']:hatch?['size','opacity','grainDepth']:curve?['opacity']:['size','opacity','flow','roundness','scatter','softness','sharpness','grainDepth']).includes(k)))return false
 const allowed=['size','opacity','flow','roundness','scatter','softness','sharpness','grainDepth'].flatMap(k=>Array.isArray(m[k])?(m[k] as unknown[]).filter(c=>obj(c)&&names.includes(String(c.control))):[])
 if(!deform&&!curve&&!hatch&&!bristle&&!clone)for(const list of Object.values(m))if(Array.isArray(list))for(const entry of list)if(obj(entry)&&obj(entry.combine)&&entry.combine.absolute===undefined&&Array.isArray(entry.combine.scaling))allowed.push(...entry.combine.scaling.filter(c=>obj(c)&&names.includes(String(c.control))))
 if(!deform&&!curve&&!bristle&&!clone)for(const profile of hatch?[b.mirror]:[b.spacing,b.mirror])if(obj(profile)&&Array.isArray(profile.dynamics))allowed.push(...profile.dynamics.filter(c=>obj(c)&&names.includes(String(c.control))))
 if(obj(b.rotation)&&obj(b.rotation.composition)&&Array.isArray(b.rotation.composition.scaling))allowed.push(...b.rotation.composition.scaling.filter(c=>obj(c)&&names.includes(String(c.control))))
 if(obj(b.colorAdjustment))for(const c of Object.values(b.colorAdjustment))if(obj(c)&&names.includes(String(c.control)))allowed.push(c)
 if(curve&&obj(d.curveTrace)&&obj(d.curveTrace.dynamics))for(const value of Object.values(d.curveTrace.dynamics))if(Array.isArray(value))allowed.push(...value.filter(c=>obj(c)&&names.includes(String(c.control))))
 if(hatch&&obj(d.hatching)&&obj(d.hatching.dynamics))for(const value of Object.values(d.hatching.dynamics))if(Array.isArray(value))allowed.push(...value.filter(c=>obj(c)&&names.includes(String(c.control))))
 if((curve||hatch||bristle)&&controls(d,['time','distance','dabProgress','strokeRandom','random']).length)return false
 return found.length>0&&found.every(c=>c.control!=='__sensor_scan_limit__')&&found.length===allowed.length&&controls(d,['tiltX','tiltY','tiltElevation']).length===0
}
