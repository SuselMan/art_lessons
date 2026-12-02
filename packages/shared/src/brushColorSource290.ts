import{isBrushColorSource}from'./brushBehavior.js'
/** Closed ordinary Pixel brush whose color comes from a non-plain Krita ColorSource. */
export function hasPixelColorSource290Scope(value:unknown):boolean {
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(value)||value.version!==290||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.tip)||!obj(value.behavior))return false
 const t=value.tip,b=value.behavior,r=b.rendering,s=b.colorSource
 if(!['round','procedural','bitmap'].includes(String(t.kind))||['color','material','animation','autoNoise','autoShape','alphaThreshold'].some(k=>t[k]!==undefined))return false
 if(['mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>value[k]!==undefined))return false
 if(Object.keys(b).some(k=>!['version','rendering','modulations','dynamics','spacing','rotation','speedInput','colorSource','precision'].includes(k))||!obj(r)||r.blendMode!=='normal'||!['directOver','alphaDarken'].includes(String(r.accumulation)))return false
 // Krita applies Darken and HSV after selectColor; those combinations are not admitted here.
 if([b.dynamics,b.modulations].some(m=>m!==undefined&&(!obj(m)||['hue','saturation','brightness'].some(k=>m[k]!==undefined))))return false
 return isBrushColorSource(s)
}
