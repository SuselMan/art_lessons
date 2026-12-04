import{isBrushColorSource}from'./brushBehavior.js'
/** Closed ordinary Pixel brush whose color comes from a non-plain Krita ColorSource. */
export function hasPixelColorSource290Scope(value:unknown):boolean {
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(value)||value.version!==290||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.tip)||!obj(value.behavior))return false
 const t=value.tip,b=value.behavior,r=b.rendering,s=b.colorSource
 if(!['round','procedural','bitmap'].includes(String(t.kind))||['animation','autoNoise','autoShape','alphaThreshold'].some(k=>t[k]!==undefined))return false
 if(['mixer','wet','texture','scatter','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>value[k]!==undefined))return false
 if (t.material !== undefined) {
  if (t.kind !== 'bitmap' || t.color !== undefined || !obj(t.material) ||
      t.material.kind !== 'lightness' || Object.keys(t.material).length !== 3 ||
      typeof t.material.gray !== 'string' || typeof t.material.strength !== 'number') return false
 }
 if (t.color !== undefined) {
  if (t.kind !== 'bitmap' || !obj(t.color) || Object.keys(t.color).length !== 1 ||
      !obj(t.color.gradient) || t.color.gradient.sampling !== 'filteredGray-v1' ||
      !obj(s) || !['totalRandom','pattern','lockedPattern'].includes(String(s.kind))) return false
 }
 const patterned=obj(s)&&(s.kind==='pattern'||s.kind==='lockedPattern')
 const transformable=patterned||obj(s)&&(s.kind==='uniformRandom'||s.kind==='gradient')
 if(b.colorAdjustment!==undefined&&(!obj(b.colorAdjustment)||!Object.keys(b.colorAdjustment).length))return false
 if(Object.keys(b).some(k=>!['version','rendering','modulations','dynamics','spacing','rotation','speedInput','colorSource','precision',...(transformable?['colorAdjustment','colorOrder']:[]),...(patterned?['colorMix']:[])].includes(k))||!obj(r)||r.blendMode!=='normal'||!['directOver','alphaDarken'].includes(String(r.accumulation)))return false
 // Krita applies Darken, then HSV, after selectColor; only uniform sources (including the missing-pattern fallback) are transformed.
 if([b.dynamics,b.modulations].some(m=>m!==undefined&&(!obj(m)||['hue','saturation','brightness'].some(k=>m[k]!==undefined&&!(transformable&&m===b.dynamics&&k==='brightness')))))return false
 if(transformable&&obj(b.dynamics)&&b.dynamics.brightness!==undefined&&!(obj(b.dynamics.brightness)&&obj(b.dynamics.brightness.combine)&&b.dynamics.brightness.combine.policy==='native-darken-v1'))return false
 return isBrushColorSource(s)
}
