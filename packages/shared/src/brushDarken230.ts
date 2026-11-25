/** Closed ordinary Pixel brush with one pressure-driven or constant Krita Darken option. */
export function hasPixelDarken230Scope(value:unknown):boolean {
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(value)||value.version!==230||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.tip)||!obj(value.behavior))return false
 const t=value.tip,b=value.behavior,r=b.rendering,d=b.dynamics
 if(!['round','procedural','bitmap'].includes(String(t.kind))||['color','material','animation','autoNoise','autoShape','alphaThreshold'].some(k=>t[k]!==undefined))return false
 if(['mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>value[k]!==undefined))return false
 if(Object.keys(b).some(k=>!['version','rendering','modulations','dynamics','spacing','rotation','speedInput'].includes(k))||!obj(r)||r.blendMode!=='normal'||!['directOver','alphaDarken'].includes(String(r.accumulation))||!obj(d)||Object.keys(d).some(k=>k!=='brightness')||!obj(d.brightness))return false
 const c=d.brightness
 return ['pressure','speed','distance','off'].includes(String(c.control))&&typeof c.strength==='number'&&Number.isFinite(c.strength)&&c.strength>=-1&&c.strength<=0&&c.combine===undefined&&c.jitter===0
}
