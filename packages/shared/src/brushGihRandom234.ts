import { validGihCellCount } from './gihTilt.js'
/** Closed root Pixel alpha random GIH bank. Resource sizes are checked by library validation. */
export function hasGihRandom234Scope(value:unknown):boolean {
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!obj(value)||value.version!==234||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.tip)||!obj(value.behavior))return false
 const t=value.tip,b=value.behavior,a=t.animation,r=b.rendering
 if(t.kind!=='bitmap'||Object.keys(t).some(k=>!['kind','mask','maskBounds','hardness','aspect','angle','rotation','animation'].includes(k))||!obj(a)||Object.keys(a).some(k=>!['mode','frames','rank','nativePipeCells'].includes(k))||a.mode!=='random'||!validGihCellCount(a.nativePipeCells,a.mode)||(a.nativePipeCells===undefined?a.rank!==undefined:typeof a.rank!=='number'||!Number.isInteger(a.rank)||a.rank<1||a.rank>2147483647)||!Array.isArray(a.frames)||a.frames.length<257||a.frames.length>1024||a.frames[0]!==t.mask)return false
 if(['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','texture','scatter','wet'].some(k=>value[k]!==undefined))return false
 return Object.keys(b).every(k=>['version','rendering','spacing','speedInput','precision'].includes(k))&&b.version===2&&obj(r)&&r.mode==='buildUp'&&r.blendMode==='normal'&&r.accumulation==='directOver'&&r.wetEdges===0&&r.burntEdges===0
}
