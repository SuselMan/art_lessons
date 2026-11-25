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
 if(!obj(d)||d.version!==215||d.model!=='stamp'||['mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>d[k]!==undefined)||!obj(d.behavior)||!obj(d.tip))return false
 const b=d.behavior,t=d.tip
 if(Object.keys(b).some(k=>!['version','modulations','rendering','spacing'].includes(k))||['animation','color','material','imageSampling','alphaThreshold','autoNoise','autoShape'].some(k=>t[k]!==undefined)||!obj(b.modulations)||Object.keys(b.modulations).some(k=>!['size','opacity','flow'].includes(k)))return false
 const m=b.modulations,found=controls(d,names)
 const allowed=['size','opacity','flow'].flatMap(k=>Array.isArray(m[k])?(m[k] as unknown[]).filter(c=>obj(c)&&names.includes(String(c.control))):[])
 return found.length>0&&found.length===allowed.length&&controls(d,['tiltX','tiltY']).length===0
}
