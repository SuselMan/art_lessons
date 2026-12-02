import {TEXTURE191_APPLICATIONS} from './brushTextureCombinations191.js'
import {isStationary195Structure,type BrushStructurePolicy} from './brushStructurePolicy.js'
/** Clone reads the frozen pre-stroke layer. External source coordinates live
 * in the immutable gesture context, never in the reusable preset. */
export interface BrushClone {version:1;moveSourcePoint:boolean;source?:'projectionCanvas';sourcePolicy?:'canonical-begin-v1';healing?:'lab-ratio-v1';resetSourcePoint?:true;localSourcePolicy?:'canonical-begin-v1'}
export function usesNativeCloneErase(value:unknown):boolean {
 const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!record(value))return false
 const textured=value.version===218||value.version===219||value.version===220||value.version===221||(value.version===195&&value.texture!==undefined)
 if(!textured&&value.version!==149&&value.version!==152&&value.version!==195&&value.version!==213&&value.version!==294)return false
 const {behavior,tip}=value
 return record(value.clone)&&record(value.cloneSourceOrigin)&&record(behavior)&&behavior.erase===true
  &&(value.version===195?record(behavior.timing)&&behavior.timing.version===2:behavior.timing===undefined)
  &&behavior.dual===undefined&&(value.texture!==undefined)===textured&&record(tip)
  &&['color','material','imageSampling','animation','autoNoise'].every(k=>tip[k]===undefined)
}
export function isCloneDescriptor(d:Record<string,unknown>,policy?:BrushStructurePolicy):boolean{
 const stationary=isStationary195Structure(d,policy)
 if(d.clone===undefined)return true
 if(d.clone&&typeof d.clone==='object'&&'healing'in d.clone)return hasCloneHealing152Scope(d,policy)
 const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v),c=d.clone,b=d.behavior
 const projection=record(c)&&(c.source!==undefined||c.sourcePolicy!==undefined)
 const reset=record(c)&&c.resetSourcePoint!==undefined
 const local=record(c)&&c.localSourcePolicy!==undefined
 if(local&&(!reset||c.localSourcePolicy!=='canonical-begin-v1'||!record(b)||b.erase===true&&!usesNativeCloneErase(d)))return false
 return record(c)&&Object.keys(c).length===(projection?4:2)+(reset?1:0)+(local?1:0)&&Object.keys(c).every(k=>['version','moveSourcePoint',...(projection?['source','sourcePolicy']:[]),...(reset?['resetSourcePoint']:[]),...(local?['localSourcePolicy']:[])].includes(k))&&c.version===1&&typeof c.moveSourcePoint==='boolean'
  &&(reset ? (d.version===213||d.version===220)&&c.resetSourcePoint===true&&c.moveSourcePoint===true&&!projection : d.version!==213&&d.version!==220)
  &&(!projection||typeof d.version==='number'&&Number.isInteger(d.version)&&d.version>=149&&c.source==='projectionCanvas'&&c.sourcePolicy==='canonical-begin-v1'&&record(b)&&(b.erase!==true||usesNativeCloneErase(d))&&record(d.tip)&&['color','material','imageSampling','animation','autoNoise'].every(k=>(d.tip as Record<string,unknown>)[k]===undefined)&&['mypaint','tangentNormal'].every(k=>d[k]===undefined))
  &&d.model==='stamp'&&d.paperInteraction===0&&d.mixer===undefined
  &&['filter','deform','experiment','particle','grid','hatching','sketch','spray','bristle','curveTrace','scatter','texture','wet'].every(k=>d[k]===undefined||k==='texture'&&hasCloneTexture218Scope(d))
  &&record(b)&&b.version===2&&(!stationary||b.erase!==true||usesNativeCloneErase(d))&&b.dual===undefined&&(stationary||b.timing===undefined)&&b.wetMix===undefined&&b.taper===undefined
  &&record(b.rendering)&&b.rendering.accumulation==='directOver'&&b.rendering.blendMode==='normal'&&b.rendering.wetEdges===0&&b.rendering.burntEdges===0
}

export function hasCloneResetBeginScope(value:unknown):boolean{
 if(!value||typeof value!=='object')return false
 const brush=value as Record<string,unknown>,c=brush.clone
 return !!c&&typeof c==='object'&&'localSourcePolicy' in c&&c.localSourcePolicy==='canonical-begin-v1'&&isCloneDescriptor(brush)
}

/** Immutable merged source admitted only through the canonical-BEGIN runtime. */
export function hasCloneProjection149Scope(value:unknown,policy?:BrushStructurePolicy):boolean{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const d=value as Record<string,unknown>,c=d.clone
 return !!c&&typeof c==='object'&&!Array.isArray(c)&&(c as Record<string,unknown>).healing===undefined&&(c as Record<string,unknown>).source==='projectionCanvas'&&isCloneDescriptor(d,policy)
}

/** One immutable local/merged BEGIN source; one whole-request Lab ratio solve. */
export function hasCloneHealing152Scope(v:unknown,policy?:BrushStructurePolicy):boolean{
 const stationary=isStationary195Structure(v,policy)
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(v)||!obj(v.clone)||!obj(v.behavior)||!obj(v.tip))return false
 const c=v.clone,b=v.behavior,t=v.tip,r=b.rendering
 if(Object.keys(c).length!==(c.source===undefined?4:5)||Object.keys(c).some(k=>!['version','moveSourcePoint','sourcePolicy','healing','source'].includes(k))||c.version!==1||typeof c.moveSourcePoint!=='boolean'||c.healing!=='lab-ratio-v1'||c.sourcePolicy!=='canonical-begin-v1'||c.source!==undefined&&c.source!=='projectionCanvas')return false
 if(!Number.isInteger(v.version)||Number(v.version)<152||v.model!=='stamp'||v.paperInteraction!==0||['mixer','scatter','texture','wet','filter','deform','experiment','particle','grid','hatching','sketch','spray','bristle','curveTrace','mypaint','tangentNormal'].some(k=>v[k]!==undefined&&!(k==='texture'&&(v.version===221||stationary)&&hasCloneTexture218Scope(v))))return false
 if(!['round','bitmap','procedural'].includes(String(t.kind))||['color','material','imageSampling','animation','autoNoise','autoShape'].some(k=>t[k]!==undefined))return false
 if(b.version!==2||Object.keys(b).some(k=>!['version',...(stationary?['timing']:[]),...(usesNativeCloneErase(v)?['erase']:[]),'rendering','spacing','rotation','mirror','dynamics','modulations','strokeInput','speedInput','falloff','softness','precision'].includes(k)))return false
 if(['dynamics','modulations'].some(k=>{const x=b[k];return obj(x)&&['hue','saturation','brightness','lightnessStrength'].some(h=>x[h]!==undefined)}))return false
 return obj(r)&&r.mode==='buildUp'&&r.accumulation==='directOver'&&r.blendMode==='normal'&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0&&!r.luminance&&!r.gammaCorrect
}

/** Root Clone whose static scalar pattern modifies dab coverage. */
export function hasCloneTexture218Scope(value:unknown):boolean {
 const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(!obj(value)||value.version!==195&&value.version!==218&&value.version!==219&&value.version!==220&&value.version!==221||value.model!=='stamp'||value.paperInteraction!==0||!obj(value.clone)||!obj(value.texture)||!obj(value.behavior)||!obj(value.tip))return false
 const c=value.clone,t=value.texture,b=value.behavior,tip=value.tip,app=t.application,r=b.rendering
 const timed=value.version===195
 if(timed ? !obj(b.timing)||b.timing.version!==2||b.timing.rateDynamics!==undefined||b.timing.hostOnly!==undefined : b.timing!==undefined)return false
 let variant=value.version
 if(timed)variant=c.healing!==undefined?221:c.source!==undefined?219:218
 const erase=usesNativeCloneErase(value)
 if((variant===218 ? Object.keys(c).length!==2 : variant===220 ? Object.keys(c).length!==(c.localSourcePolicy===undefined?3:4)||c.localSourcePolicy!==undefined&&c.localSourcePolicy!=='canonical-begin-v1'||c.moveSourcePoint!==true||c.resetSourcePoint!==true : variant===221 ? (Object.keys(c).length!==(c.source===undefined?4:5)||c.healing!=='lab-ratio-v1'||c.sourcePolicy!=='canonical-begin-v1'||c.source!==undefined&&c.source!=='projectionCanvas') : Object.keys(c).length!==4||c.source!=='projectionCanvas'||c.sourcePolicy!=='canonical-begin-v1')||c.version!==1||typeof c.moveSourcePoint!=='boolean'||!obj(app)||Object.keys(app).length!==2||!TEXTURE191_APPLICATIONS.some(mode=>mode===app.mode)||typeof app.soft!=='boolean'||t.material!==undefined||t.eraseId!==undefined&&!erase)return false
 if(!['round','bitmap','procedural'].includes(String(tip.kind))||obj(tip.profile)&&tip.profile.kind!=='standard')return false
 if(['mixer','scatter','wet','filter','deform','experiment','particle','grid','hatching','sketch','spray','bristle','curveTrace','mypaint','tangentNormal'].some(k=>value[k]!==undefined)||['color','material','animation','autoNoise','autoShape','imageSampling'].some(k=>tip[k]!==undefined))return false
 if(['dual','wetMix','taper','grain'].some(k=>b[k]!==undefined)||b.erase===true&&!erase)return false
 return obj(r)&&r.accumulation==='directOver'&&r.blendMode==='normal'&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0
}
