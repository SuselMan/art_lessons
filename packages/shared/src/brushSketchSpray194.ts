import {isStationary195Structure,type BrushStructurePolicy} from './brushStructurePolicy.js'
import {isBrushBehavior,type BrushBlendMode} from './brushBehavior.js'
import {isBrushSketch} from './brushSketch.js'
import {isBrushSpray} from './brushSpray.js'
import {nativeMaskComponentStructure,INDEPENDENT_MASK190_MODES} from './independentMask190.js'

const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const keys=(v:Record<string,unknown>,allowed:readonly string[])=>Object.keys(v).every(k=>allowed.includes(k))
const flat=(v:unknown)=>Array.isArray(v)&&v.length>=2&&v.every(p=>Array.isArray(p)&&p.length===2&&typeof p[0]==='number'&&Number.isFinite(p[0])&&p[0]>=0&&p[0]<=1&&p[1]===1)
export type SketchSprayComposite194=BrushBlendMode|'copy'|'grainMerge'|'grainExtract'|'negation'
/** Native Sketch/Spray share recorded input and resource primitives, not Pixel
 * paint semantics. Library validation still checks every asset and geometry.
 * Stationary input belongs to the separate timer contract. */
function common(v:unknown,policy?:BrushStructurePolicy):v is Record<string,unknown>{
 const stationary=isStationary195Structure(v,policy)
 if(!obj(v)||v.version!==(stationary?195:194)||v.model!=='stamp'||v.paperInteraction!==0||!obj(v.tip)||!obj(v.behavior)||!isBrushBehavior(v.behavior))return false
 if(['mixer','wet','texture','scatter','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>v[k]!==undefined))return false
 const b=v.behavior,r=b.rendering,t=v.tip
 if(!keys(b,['version','dual',...(stationary?['timing']:[]),'rendering','spacing','rotation','strokeInput','speedInput','sequentialRandom','clockRead','dynamics','modulations','erase','falloff','colorAdjustment'])||!obj(r)||r.mode!=='buildUp'||r.blendMode!=='normal'||!['directOver','alphaDarken'].includes(String(r.accumulation))||r.gammaCorrect===true||r.luminance===true||(r.wetEdges??0)!==0||(r.burntEdges??0)!==0)return false
 // Krita freehand paints the child mask only for indirect Wash. The component
 // is the ordinary native190 Pixel mask with its own cursor, state and GrayA.
 if(b.dual!==undefined){
  const dual=b.dual
  if(r.accumulation!=='alphaDarken'||!obj(dual)||!keys(dual,['brush','blendMode','sampling','sizePolicy'])||dual.sampling!=='independent'||typeof dual.blendMode!=='string'||!(INDEPENDENT_MASK190_MODES as readonly string[]).includes(dual.blendMode)||!nativeMaskComponentStructure(dual.brush,false,190))return false
  const size=dual.sizePolicy
  if(size!==undefined&&(!obj(size)||!keys(size,['kind','diameter'])||size.kind!=='resource'||typeof size.diameter!=='number'||!Number.isFinite(size.diameter)||size.diameter<.01||size.diameter>10000))return false
 }
 if(v.flow!==1||v.flowPer!=='stamp'||!flat(v.flowByPressure)||!['round','procedural','bitmap'].includes(String(t.kind))||t.alphaThreshold!==undefined)return false
 for(const key of ['dynamics','modulations']){const controls=b[key];if(obj(controls)&&!keys(controls,['size','angle','opacity']))return false}
 if(t.sourceGeometry!==undefined){const g=t.sourceGeometry;if(t.kind!=='bitmap'||t.animation!==undefined||t.imageSampling!==undefined||!obj(g)||!keys(g,['version','width','height'])||g.version!==1||!['width','height'].every(k=>typeof g[k]==='number'&&Number.isInteger(g[k])&&Number(g[k])>=1&&Number(g[k])<=2048))return false}
 return true
}
export function hasSketch194Scope(v:unknown):boolean{return sketch194Structure(v)}
export function sketch194Structure(v:unknown,policy?:BrushStructurePolicy):boolean{
 if(!common(v,policy)||!isBrushSketch(v.sketch)||v.spray!==undefined)return false
 const s=v.sketch,t=v.tip as Record<string,unknown>,b=v.behavior as Record<string,unknown>,stationary=isStationary195Structure(v,policy)
 if((!stationary||b.dual!==undefined)&&s.composite===undefined||b.erase===true&&(s.composite??'normal')!=='normal')return false
 if(s.mode==='simple')return s.maskSignal===undefined&&s.maskSize===undefined&&t.kind==='round'&&t.hardness===1&&t.aspect===1&&t.angle===0&&t.rotation==='fixed'&&keys(t,['kind','hardness','aspect','angle','rotation'])
 if(s.maskSignal!=='native-dab-v1'&&(!stationary||!['image-alpha-v1','procedural-standard-v1','gih-alpha-v1'].includes(String(s.maskSignal))))return false
 if(t.kind==='bitmap')return t.animation!==undefined?obj(t.animation)&&obj(t.animation.geometry)||s.maskSize!==undefined:s.maskSize!==undefined||t.sourceGeometry!==undefined
 return s.maskSize===undefined&&t.color===undefined&&t.material===undefined&&t.animation===undefined
}
export function hasSpray194Scope(v:unknown):boolean{return spray194Structure(v)}
export function spray194Structure(v:unknown,policy?:BrushStructurePolicy):boolean{
 if(!common(v,policy)||!isBrushSpray(v.spray)||v.sketch!==undefined)return false
 const s=v.spray,c=s.color,b=v.behavior as Record<string,unknown>,stationary=isStationary195Structure(v,policy)
 if((!stationary||b.dual!==undefined)&&s.composite===undefined||b.erase===true&&(s.composite??'normal')!=='normal')return false
 return c.sourcePolicy===undefined||c.sourcePolicy==='canonical-begin-v1'&&c.sampleInput===true
}
export function hasSketchSpray194Scope(v:unknown):boolean{return hasSketch194Scope(v)||hasSpray194Scope(v)}
/** Real identity under a valid194 Wash masking root grants the child a mask
 * role; arbitrary clones, nested194 and non-190 children are rejected. */
export function isSketchSpray194Component(root:unknown,node:unknown):boolean{
 return hasSketchSpray194Scope(root)&&obj(root)&&obj(root.behavior)&&obj(root.behavior.dual)&&node===root.behavior.dual.brush&&obj(node)&&node.version===190
}
