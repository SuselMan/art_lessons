import type {BrushDescriptor} from './brushes.js'
/** Closed root Pixel standard auto-mask with a native aspect above 16. */
export function hasPixelThin233Scope(value:unknown):boolean {
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!obj(value)||(value.version!==233&&value.version!==277)||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.tip)||!obj(value.behavior))return false
 const t=value.tip,b=value.behavior,p=t.profile,r=b.rendering
 const ratio=t.generatorRatio
 if(value.version===277&&(typeof ratio!=='number'||!(ratio>=.01&&ratio<.0625)||1/ratio!==t.aspect))return false
 return Object.keys(t).every(k=>['kind','hardness','aspect','angle','rotation','profile',...(value.version===277?['generatorRatio']:[])].includes(k))&&t.kind==='procedural'&&t.rotation==='fixed'&&typeof t.aspect==='number'&&Number.isFinite(t.aspect)&&t.aspect>16&&t.aspect<=100&&obj(p)&&p.kind==='standard'&&(p.shape==='ellipse'||p.shape==='rectangle')&&['mixer','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','texture','scatter','wet'].every(k=>value[k]===undefined)&&Object.keys(b).every(k=>['version','rendering','spacing','speedInput'].includes(k))&&b.version===2&&obj(r)&&r.mode==='buildUp'&&r.blendMode==='normal'&&r.accumulation==='directOver'&&r.wetEdges===0&&r.burntEdges===0
}

/** Pixel stamp geometry whose source axes are needed before rasterization.
 * Specialized paintops and their canonical input contracts own their geometry. */
export function capturesThinPixelGeometry(brush:BrushDescriptor):boolean {
  return brush.version===277 || brush.version!==233 && brush.tip.aspect>16
    && brush.model==='stamp' && !brush.tip.generatorSize && !brush.behavior?.sequentialRandom
    && !brush.behavior?.dual && !brush.behavior?.timing && !brush.behavior?.strokeInput
    && !brush.dyna && !brush.sketch && !brush.spray && !brush.bristle && !brush.tangentNormal
    && !brush.hatching && !brush.clone && !brush.filter && !brush.deform
    && !brush.grid && !brush.particle && !brush.experiment && !brush.curveTrace && !brush.mypaint
}
