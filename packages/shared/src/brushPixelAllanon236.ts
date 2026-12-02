/** Closed ordinary Pixel profile for the native Allanon blend. */
export function hasPixelAllanon236Scope(value:unknown,allowWash=false):boolean{
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!obj(value)||value.version!==236||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.tip)||!obj(value.behavior))return false
 const t=value.tip,b=value.behavior,r=b.rendering,p=t.profile
 const num=(v:unknown,lo:number,hi:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi
 return Object.keys(t).every(k=>['kind','hardness','aspect','angle','rotation','profile'].includes(k))&&t.kind==='procedural'&&t.rotation==='fixed'&&num(t.hardness,0,1)&&num(t.aspect,1,100)&&num(t.angle,-2*Math.PI,2*Math.PI)&&obj(p)&&Object.keys(p).every(k=>['kind','shape','horizontalFade','verticalFade','antialias'].includes(k))&&p.kind==='standard'&&['ellipse','rectangle'].includes(String(p.shape))&&num(p.horizontalFade,0,1)&&num(p.verticalFade,0,1)&&typeof p.antialias==='boolean'
  &&['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','texture','scatter','wet'].every(k=>value[k]===undefined)
  &&Object.keys(b).every(k=>['version','rendering','spacing','speedInput','precision'].includes(k))&&b.version===2&&obj(r)&&Object.keys(r).every(k=>['mode','blendMode','accumulation','wetEdges','burntEdges','burntEdgesMode','opacityCeiling'].includes(k))&&r.mode==='buildUp'&&r.blendMode==='allanon'&&(r.accumulation==='directOver'||allowWash&&r.accumulation==='alphaDarken')&&r.wetEdges===0&&r.burntEdges===0
}
