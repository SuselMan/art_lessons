/** Root Pixel pressure-in uses a per-gesture maximum, recorded requests only. */
export function hasPixelPressureIn231Scope(value:unknown):boolean {
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(value)||value.version!==231||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.tip)||!obj(value.behavior))return false
 const t=value.tip,b=value.behavior,r=b.rendering,m=b.modulations
 if(!['round','procedural'].includes(String(t.kind))||['color','material','animation','imageSampling','autoNoise','autoShape','alphaThreshold'].some(k=>t[k]!==undefined))return false
 if(['mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>value[k]!==undefined))return false
 if(Object.keys(b).some(k=>!['version','rendering','modulations','spacing','rotation','speedInput'].includes(k))||!obj(r)||r.blendMode!=='normal'||!['directOver','alphaDarken'].includes(String(r.accumulation))||!obj(m)||Object.keys(m).some(k=>!['size','opacity','flow'].includes(k)))return false
 let found=0
 for(const list of Object.values(m)){if(!Array.isArray(list))return false;for(const c of list){if(!obj(c)||c.combine!==undefined)return false;if(c.control==='pressureIn')found++}}
 const count=(x:unknown):number=>Array.isArray(x)?x.reduce((n,v)=>n+count(v),0):obj(x)?(x.control==='pressureIn'?1:0)+Object.values(x).reduce<number>((n,v)=>n+count(v),0):0
 return found>0&&found===count(b)
}
