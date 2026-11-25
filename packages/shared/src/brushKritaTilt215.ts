/** New axis law applies only to the explicitly versioned, root Pixel scope. */
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const names=['kritaTiltX','kritaTiltY']
function controls(value:unknown,wanted:string[]):Record<string,unknown>[] {
 if(Array.isArray(value))return value.flatMap(v=>controls(v,wanted))
 if(!obj(value))return []
 return [...(wanted.includes(String(value.control))?[value]:[]),...Object.values(value).flatMap(v=>controls(v,wanted))]
}
export function hasKritaTilt215Controls(value:unknown):boolean{return controls(value,names).length>0}
export function hasKritaTilt215Scope(d:unknown):boolean {
 if(!obj(d)||d.version!==215||d.model!=='stamp'||['mixer','wet','texture','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)||!obj(d.behavior)||!obj(d.tip))return false
 const b=d.behavior,t=d.tip
 if(obj(t.alphaThreshold)&&t.alphaThreshold.alignment!==undefined)return false
 if(Object.keys(b).some(k=>!['version','modulations','rendering','spacing','mirror','rotation','scatter','speedInput','softness','colorAdjustment'].includes(k))||['animation','color','material','imageSampling','autoNoise','autoShape'].some(k=>t[k]!==undefined)||b.modulations!==undefined&&!obj(b.modulations))return false
 const m=obj(b.modulations)?b.modulations:{},found=controls(d,names)
 if(Object.keys(m).some(k=>!['size','opacity','flow','roundness','scatter','softness','sharpness'].includes(k)))return false
 const allowed=['size','opacity','flow','roundness','scatter','softness','sharpness'].flatMap(k=>Array.isArray(m[k])?(m[k] as unknown[]).filter(c=>obj(c)&&names.includes(String(c.control))):[])
 for(const profile of [b.spacing,b.mirror])if(obj(profile)&&Array.isArray(profile.dynamics))allowed.push(...profile.dynamics.filter(c=>obj(c)&&names.includes(String(c.control))))
 if(obj(b.rotation)&&obj(b.rotation.composition)&&Array.isArray(b.rotation.composition.scaling))allowed.push(...b.rotation.composition.scaling.filter(c=>obj(c)&&names.includes(String(c.control))))
 if(obj(b.colorAdjustment))for(const c of Object.values(b.colorAdjustment))if(obj(c)&&names.includes(String(c.control)))allowed.push(c)
 return found.length>0&&found.length===allowed.length&&controls(d,['tiltX','tiltY']).length===0
}
