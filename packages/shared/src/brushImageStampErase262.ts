/** Private admission sketch; public 262 remains closed until runtime review. */
export function hasImageStampErase262Scope(v:unknown):boolean {
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 const keys=(x:Record<string,unknown>,allowed:string[])=>Object.keys(x).every(k=>allowed.includes(k))
 if(!obj(v)||v.version!==262||v.model!=='stamp'||v.paperInteraction!==0||['mixer','wet','texture','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','scatter'].some(k=>v[k]!==undefined)||!obj(v.tip)||!obj(v.behavior))return false
 const t=v.tip,b=v.behavior,c=t.color,r=b.rendering,asset=(x:unknown)=>typeof x==='string'&&/^asset:[a-f0-9]{64}$/.test(x)
 return t.kind==='bitmap'&&asset(t.mask)&&keys(t,['kind','mask','maskBounds','hardness','aspect','rotation','angle','color'])&&obj(c)&&keys(c,['planes'])&&Array.isArray(c.planes)&&c.planes.length===3&&c.planes.every(asset)
  &&b.version===2&&b.erase===true&&keys(b,['version','rendering','spacing','speedInput','erase'])&&obj(r)&&r.mode==='buildUp'&&r.accumulation==='directOver'&&r.blendMode==='normal'&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0&&!r.gammaCorrect&&!r.luminance
}
