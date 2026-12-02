import { validGihCellCount } from './gihTilt.js'
import {isStationary195Structure,type BrushStructurePolicy} from './brushStructurePolicy.js'
import{isExperimentComposite,type ExperimentComposite}from'./brushExperiment.js'
import{BRUSH_BLEND_MODES,isBrushBehavior,type BrushBlendMode,type BrushDynamic}from'./brushBehavior.js'
import{isBrushCurve}from'./brushCurves.js'
import{INDEPENDENT_MASK190_MODES,nativeMaskComponentStructure}from'./independentMask190.js'
export interface BrushHatching{
 composite?: Exclude<BrushBlendMode | ExperimentComposite,'normal'|'pixelCopy'|'pixelDestinationIn'|'pixelDestinationAtop'|'pixelAlphaDarken'|'pixelMarker'>
 version:1
 opaqueBackground?:true
 nativeGeometry?:{version:1;width:number;height:number;brushScale:1|2}|{version:2;width:number;height:number}
 angle:number
 separation:number
 thickness:number
 origin:[number,number]
 style:'none'|'perpendicular'|'minusPlus'|'plusMinus'|'moire'
 intervals:number
 antialias:boolean
 subpixel:boolean
 dynamics?:{angle?:BrushDynamic[];cross?:BrushDynamic[];separation?:BrushDynamic[];thickness?:BrushDynamic[]}
}
export function isBrushHatching(value:unknown):value is BrushHatching{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const v=value as Record<string,unknown>,n=(x:unknown,a:number,b:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b
 if(v.composite!==undefined&&(['normal','pixelCopy','pixelDestinationIn','pixelDestinationAtop','pixelAlphaDarken','pixelMarker'].some(mode=>mode===v.composite)||!BRUSH_BLEND_MODES.includes(v.composite as BrushBlendMode)&&!isExperimentComposite(v.composite)))return false
 if(Object.keys(v).some(k=>!['composite','version','angle','separation','thickness','origin','style','intervals','antialias','subpixel','dynamics','opaqueBackground','nativeGeometry'].includes(k))||v.version!==1||!n(v.angle,-360,360)||(v.separation!==0&&!n(v.separation,.1,10000))||!n(v.thickness,0,1000)||!Number.isInteger(v.intervals)||!n(v.intervals,1,7)||!Array.isArray(v.origin)||v.origin.length!==2||!v.origin.every(x=>n(x,-1e9,1e9))||!['none','perpendicular','minusPlus','plusMinus','moire'].includes(v.style as string)||typeof v.antialias!=='boolean'||typeof v.subpixel!=='boolean')return false
 if(v.nativeGeometry!==undefined){const g=v.nativeGeometry as Record<string,unknown>;if(!g||typeof g!=='object'||Array.isArray(g)||!(g.version===1&&Object.keys(g).sort().join(',')==='brushScale,height,version,width'&&[1,2].includes(g.brushScale as number)||g.version===2&&Object.keys(g).sort().join(',')==='height,version,width')||!Number.isInteger(g.width)||!n(g.width,1,10000)||!Number.isInteger(g.height)||!n(g.height,1,10000))return false}
 if(v.opaqueBackground!==undefined&&v.opaqueBackground!==true)return false
 if(v.dynamics!==undefined){if(!v.dynamics||typeof v.dynamics!=='object'||Array.isArray(v.dynamics))return false;for(const[k,controls]of Object.entries(v.dynamics))if(!['angle','cross','separation','thickness'].includes(k)||!isBrushBehavior({version:2,modulations:{size:controls}}))return false}
 return true
}

/** Shared family structure; only explicit195 mode lifts its timing clause. */
export function isHatchingDescriptor(d:Record<string,unknown>,policy?:BrushStructurePolicy):boolean {
 const stationary=isStationary195Structure(d,policy)
 const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 if(d.hatching===undefined)return true
 if(!record(d.tip))return false
 // Krita wires the generic texture into the dab cache and the Hatching paintop
 // fetches its mask dab from that same cache, so the texture is a clip on the
 // hatch coverage. Only the alpha operations the engine implements as a clip
 // are admitted here. Paired textures select their plane at gesture start.
 if(d.texture!==undefined){
  if(!record(d.texture))return false
  if(d.texture.material!==undefined||d.texture.eraseId!==undefined&&!hasHatchingTexture222Scope(d)&&!hasHatchingTextureWash267Candidate(d))return false
  const application=d.texture.application
  if(!record(application)||!(['multiply','subtract'].includes(String(application.mode))||hasHatchingTexture222Scope(d)||hasHatchingTextureWash267Candidate(d))||typeof application.soft!=='boolean')return false
 }
 return !(!isBrushHatching(d.hatching)||d.model!=='stamp'||d.spray!==undefined||d.sketch!==undefined||d.bristle!==undefined||d.curveTrace!==undefined||d.mixer!==undefined||d.scatter!==undefined||d.paperInteraction!==0||!record(d.behavior)||d.behavior.version!==2||d.behavior.dual!==undefined||d.hatching.composite!==undefined&&d.behavior.erase===true||!stationary&&d.behavior.timing!==undefined||d.behavior.wetMix!==undefined||!record(d.behavior.rendering)||d.behavior.rendering.accumulation!=='directOver'&&!hasHatchingWash223Scope(d)&&!hasHatchingOpaqueWash263Scope(d)&&!hasHatchingNoisyWash266Candidate(d)&&!hasHatchingTextureWash267Candidate(d)&&!(stationary&&hasHatchingTimedWash195Scope(d)))
}

/** Extended scalar texture clip for ordinary, non-noisy Hatching. */
export function hasHatchingTexture222Scope(v:unknown):boolean {
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(v)||v.version!==222&&v.version!==275||v.model!=='stamp'||v.paperInteraction!==0||!isBrushHatching(v.hatching)||!obj(v.texture)||!obj(v.tip)||!obj(v.behavior))return false
 const t=v.texture,b=v.behavior,r=b.rendering,app=t.application,tip=v.tip
 const paired=v.version===275
 if(paired&&t.eraseId===undefined&&b.erase!==true)return false
 if(!obj(app)||!(paired&&['multiply','subtract'].includes(String(app.mode)))&&!['darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop'].includes(String(app.mode))||typeof app.soft!=='boolean'||t.material!==undefined||!paired&&t.eraseId!==undefined)return false
 if(['mixer','wet','scatter','spray','sketch','bristle','curveTrace','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>v[k]!==undefined)||['animation','color','material','imageSampling','autoNoise','autoShape'].some(k=>tip[k]!==undefined))return false
 return !['dual','timing','wetMix','taper','grain'].some(k=>b[k]!==undefined)&&(paired||b.erase!==true)&&obj(r)&&r.mode==='buildUp'&&r.accumulation==='directOver'&&r.blendMode==='normal'&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0
}

/** Ordinary constant-pigment Hatching Wash; all other mechanisms stay closed. */
export function hasHatchingWash223Scope(v:unknown):boolean {
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
 if(!obj(v)||v.version!==223||v.model!=='stamp'||v.paperInteraction!==0||!isBrushHatching(v.hatching)||v.hatching.opaqueBackground!==undefined||!obj(v.tip)||!obj(v.behavior))return false
 const b=v.behavior,r=b.rendering,tip=v.tip
 if(['texture','mixer','wet','scatter','spray','sketch','bristle','curveTrace','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal'].some(k=>v[k]!==undefined)||['animation','color','material','imageSampling','autoNoise','autoShape'].some(k=>tip[k]!==undefined))return false
 return !['dual','timing','wetMix','taper','grain','mirror','colorAdjustment','colorMix'].some(k=>b[k]!==undefined)&&b.erase!==true&&obj(r)&&r.mode==='buildUp'&&r.accumulation==='alphaDarken'&&r.blendMode==='normal'&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0
}

/** WIP opaque-background Wash uses per-pixel pigment feedback. */
export function hasHatchingOpaqueWash263Scope(v:unknown):boolean {
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 const d=v as Record<string,unknown>,h=d.hatching
 if(d.version!==263||!isBrushHatching(h))return false
 const t=d.tip as Record<string,unknown>,n=(x:unknown,a:number,b:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b
 if(!t||typeof t!=='object'||Array.isArray(t)||Object.keys(d).some(k=>!['id','version','model','category','tip','paperInteraction','spacing','flow','flowPer','flowSpan','sizeByPressure','flowByPressure','opacityByPressure','pressureSmoothingPx','opacity','behavior','hatching'].includes(k))||Object.keys(t).some(k=>!['kind','mask','maskBounds','profile','hardness','aspect','angle','rotation','imageSampling','animation'].includes(k)))return false
 if(t.animation!==undefined){const a=t.animation as Record<string,unknown>;if(t.kind!=='bitmap'||!a||!validGihCellCount(a.nativePipeCells,a.mode)||typeof a!=='object'||Array.isArray(a)||Object.keys(a).some(k=>!['mode','frames','rank','geometry','cursorPolicy','roundingPolicy','dimensions','randomPolicy','nativePipeCells'].includes(k))||!['random','incremental','constant','pressure','velocity','angular','xtilt','ytilt','dimensions'].includes(String(a.mode))||!Array.isArray(a.frames)||a.frames.length<(a.mode==='angular'||a.mode==='dimensions'?1:2)||a.frames.length>(a.mode==='dimensions'||a.mode==='random'?1024:256)||a.frames[0]!==t.mask||!a.frames.every(x=>typeof x==='string'&&/^asset:[a-f0-9]{64}$/.test(x)))return false
  let angular=a.mode==='angular'
  if(a.mode==='dimensions'){
   const dims=a.dimensions
   if(a.rank!==undefined||!Array.isArray(dims)||dims.length<2||(dims.length>5||dims.length===5&&(dims[4]?.mode!=='angular'||dims[4]?.rank!==1||dims.slice(0,4).some(axis=>axis?.mode==='angular')))||!dims.every(x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')==='mode,rank'&&['constant','pressure','velocity','angular','xtilt','ytilt','random','incremental'].includes(x.mode)&&Number.isInteger(x.rank)&&x.rank>=1&&x.rank<=256)||dims.every(x=>x.mode==='constant'))return false
   const product=dims.reduce((p,x)=>p*x.rank,1),tilt=dims.some(x=>x.mode==='xtilt'||x.mode==='ytilt'),random=dims.some(x=>x.mode==='random')
   angular=dims.some(x=>x.mode==='angular')
   if(product>1024||a.nativePipeCells===undefined&&a.frames.length>Math.min(1024,product+dims[0].rank-1)||(angular?(a.cursorPolicy!=='first-request-v1'&&a.cursorPolicy!=='stroke-origin-v1'):a.cursorPolicy!==undefined)||(tilt?a.roundingPolicy!=='qt5-half-up-v1':a.roundingPolicy!==undefined)||(random?a.randomPolicy!=='grafetto-dim-stream-v1':a.randomPolicy!==undefined))return false
  }else{
   if(a.dimensions!==undefined||a.randomPolicy!==undefined)return false
   if(a.mode==='angular'?((a.cursorPolicy!=='first-request-v1'&&a.cursorPolicy!=='stroke-origin-v1')||!Number.isInteger(a.rank)||!n(a.rank,2,256)):a.cursorPolicy!==undefined)return false
   if(a.mode==='xtilt'||a.mode==='ytilt'){if(a.roundingPolicy!=='qt5-half-up-v1'||!Number.isInteger(a.rank)||!n(a.rank,2,256))return false}else if(a.roundingPolicy!==undefined)return false
   if(['pressure','velocity'].includes(String(a.mode))?(!Number.isInteger(a.rank)||!n(a.rank,1,a.mode==='velocity'?256:2147483647)):!['angular','xtilt','ytilt'].includes(String(a.mode))&&a.rank!==undefined)return false
  }
  if(angular&&(!d.behavior||typeof d.behavior!=='object'||(d.behavior as {strokeInput?:{version:number;initialDirection:string}}).strokeInput?.version!==1||(d.behavior as {strokeInput?:{initialDirection:string}}).strokeInput?.initialDirection!=='cursorHistory'))return false
  if(a.geometry!==undefined){const g=a.geometry as Record<string,unknown>;if(!g||typeof g!=='object'||Array.isArray(g)||Object.keys(g).sort().join(',')!=='frames,version'||g.version!==1||!Array.isArray(g.frames)||g.frames.length!==a.frames.length)return false
   for(const row of g.frames){if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).sort().join(',')!=='maskBounds,sourceHeight,sourceWidth'||!['sourceWidth','sourceHeight'].every(k=>Number.isInteger(row[k])&&n(row[k],1,2048)))return false;const m=row.maskBounds;if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).sort().join(',')!=='height,width,x,y'||!n(m.x,0,1)||!n(m.y,0,1)||!n(m.width,1/2048,1)||!n(m.height,1/2048,1)||m.x+m.width>1||m.y+m.height>1)return false}
   const native=h.nativeGeometry;if(native&&(native.version!==2||native.width!==g.frames[0].sourceWidth||native.height!==g.frames[0].sourceHeight))return false
  }}
 if(typeof d.id!=='string'||!/^imported-[a-f0-9]{16,64}$/.test(d.id)||!['line','paint','wet','soft','texture','scatter'].includes(String(d.category))||!['round','bitmap','procedural'].includes(String(t.kind))||!n(t.hardness,0,1)||!n(t.aspect,1,t.profile?100:16)||!n(t.angle,-Math.PI*2,Math.PI*2)||!['fixed','path','travel'].includes(String(t.rotation)))return false
 if((t.kind==='bitmap'||t.mask!==undefined)&&(typeof t.mask!=='string'||!/^asset:[a-f0-9]{64}$/.test(t.mask)))return false
 if(t.maskBounds!==undefined){const m=t.maskBounds as Record<string,unknown>;if(t.kind!=='bitmap'||!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).some(k=>!['x','y','width','height'].includes(k))||!n(m.x,0,1)||!n(m.y,0,1)||!n(m.width,1/2048,1)||!n(m.height,1/2048,1)||Number(m.x)+Number(m.width)>1||Number(m.y)+Number(m.height)>1)return false}
 if(t.imageSampling!==undefined&&t.animation&&typeof t.animation==='object'&&!Array.isArray(t.animation)&&(t.animation as Record<string,unknown>).geometry!==undefined)return false
 if(t.imageSampling!==undefined){const s=t.imageSampling as Record<string,unknown>,r=s?.sourceRect as Record<string,unknown>;if(t.kind!=='bitmap'||!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).sort().join(',')!=='kind,signal,sourceRect'||s.kind!=='integer-pyramid'||(s.signal!=='inverse-gray' && s.signal!=='inverse-gray-qt')||!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).sort().join(',')!=='height,width,x,y'||!['x','y','width','height'].every(k=>Number.isInteger(r[k])&&n(r[k],k==='x'||k==='y'?0:1,k==='x'||k==='y'?2047:2048)))return false}
 if(t.profile!==undefined){const p=t.profile as Record<string,unknown>;if(t.kind!=='procedural'||t.mask!==undefined||!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['kind','shape','horizontalFade','verticalFade','antialias'].includes(k))||p.kind!=='standard'||!['ellipse','rectangle'].includes(String(p.shape))||!n(p.horizontalFade,0,1)||!n(p.verticalFade,0,1)||typeof p.antialias!=='boolean')return false}
 if(t.kind==='procedural'&&t.profile===undefined)return false
 if(!n(d.spacing,.000001,2)||!n(d.flow,0,1)||!['pass','stamp'].includes(String(d.flowPer))||!n(d.opacity,0,1)||!n(d.pressureSmoothingPx,0,100)||!isBrushCurve(d.sizeByPressure,8)||!isBrushCurve(d.flowByPressure)||!isBrushCurve(d.opacityByPressure)||!isBrushBehavior(d.behavior))return false
 if(Object.keys(d.behavior).some(k=>!['version','speedInput','strokeInput','rendering','spacing','dynamics','modulations','erase','precision'].includes(k))||d.behavior.erase!==undefined&&d.behavior.erase!==true||d.behavior.strokeInput?.fanCorners!==undefined)return false
 const render=d.behavior.rendering
 if(!render||Object.keys(render).some(k=>!['mode','blendMode','accumulation','wetEdges','burntEdges','burntEdgesMode'].includes(k))||render.burntEdgesMode!=='multiply')return false
 if(d.flowSpan!==undefined&&!n(d.flowSpan,.01,1))return false
 const {opaqueBackground:_,...rest}=h as Record<string,unknown>
 const {imageSampling:__,animation:____,...tipWithoutSampling}=t
 const {erase:___,...behavior}=d.behavior
 return hasHatchingWash223Scope({...d,version:223,hatching:rest,tip:tipWithoutSampling,behavior})
}

/** Closed procedural noisy opaque Wash scope for revision 266. */
export function hasHatchingNoisyWash266Candidate(v:unknown):boolean {
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 const d=v as Record<string,unknown>,tip=d.tip
 if(d.version!==266||!isBrushHatching(d.hatching)||!tip||typeof tip!=='object'||Array.isArray(tip))return false
 const t=tip as Record<string,unknown>,noise=t.autoNoise
 if(t.kind!=='procedural'||!noise||typeof noise!=='object'||Array.isArray(noise))return false
 const n=noise as Record<string,unknown>
 if(Object.keys(n).sort().join(',')!=='density,randomness,version'||n.version!==1||!['density','randomness'].every(k=>typeof n[k]==='number'&&Number.isFinite(n[k])&&(n[k] as number)>=0&&(n[k] as number)<=1))return false
 const {autoNoise:_,...plain}=t
 return hasHatchingOpaqueWash263Scope({...d,version:263,tip:plain,hatching:{...(d.hatching as Record<string,unknown>),opaqueBackground:true}})
}

/** Identifies the closed Wash family for the shared GIH sensor selector. */
export function hasHatchingWashGihScope(v:unknown):boolean {
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 const d=v as Record<string,unknown>,h=d.hatching
 if(!h||typeof h!=='object'||Array.isArray(h))return false
 const opaque={...d,hatching:{...h,opaqueBackground:true}}
 return hasHatchingOpaqueWash263Scope(opaque)||hasHatchingMaskWash265Candidate(opaque)||hasHatchingTextureWash267Candidate(opaque)||hasHatchingTimedWash195Scope(opaque)
}

/** Structural candidate only: resource availability and runtime admission are separate. */
export function hasHatchingTextureWash267Candidate(v:unknown):boolean {
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 const d=v as Record<string,unknown>,t=d.texture
 if(d.version!==267||!isBrushHatching(d.hatching)||!t||typeof t!=='object'||Array.isArray(t))return false
 const texture=t as Record<string,unknown>,app=texture.application
 const n=(x:unknown,a:number,b:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b
 if(Object.keys(texture).some(k=>!['id','eraseId','periodPx','strength','application','patternSize','offset'].includes(k))||typeof texture.id!=='string'||!/^asset:[a-f0-9]{64}$/.test(texture.id)||(texture.eraseId!==undefined&&(typeof texture.eraseId!=='string'||!/^asset:[a-f0-9]{64}$/.test(texture.eraseId)))||!n(texture.periodPx,1,8192)||!n(texture.strength,0,1)||!app||typeof app!=='object'||Array.isArray(app))return false
 const a=app as Record<string,unknown>
 if(Object.keys(a).sort().join(',')!=='mode,soft'||!['multiply','subtract','darken','overlay','linearDodge','linearBurn','colorDodge','colorBurn','hardMixPhotoshop','hardMixSofterPhotoshop'].includes(String(a.mode))||typeof a.soft!=='boolean')return false
 if(texture.patternSize!==undefined){const p=texture.patternSize as Record<string,unknown>;if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).sort().join(',')!=='height,width'||!Number.isInteger(p.width)||!Number.isInteger(p.height)||!n(p.width,1,8192)||!n(p.height,1,8192))return false}
 if(texture.offset!==undefined){const o=texture.offset as Record<string,unknown>;if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).sort().join(',')!=='randomX,randomY,x,y'||!n(o.x,-8192,8192)||!n(o.y,-8192,8192)||typeof o.randomX!=='boolean'||typeof o.randomY!=='boolean')return false}
 const {texture:_,...plain}=d
 const behavior=plain.behavior
 if(!behavior||typeof behavior!=='object'||Array.isArray(behavior))return false
 const b=behavior as Record<string,unknown>
 if(b.erase!==undefined&&b.erase!==true)return false
 const {erase:__,...normalBehavior}=b
 const normal={...plain,behavior:normalBehavior}
 return hasHatchingOpaqueWash263Scope({...normal,version:263,hatching:{...(normal.hatching as Record<string,unknown>),opaqueBackground:true}})||hasHatchingNoisyWash266Candidate({...normal,version:266})
}

/** WIP: previously rejected 195 Hatching Wash through native host cadence. */
export function hasHatchingTimedWash195Scope(v:unknown):boolean {
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 const d=v as Record<string,unknown>,h=d.hatching,b=d.behavior
 if(d.version!==195||!isBrushHatching(h)||!b||typeof b!=='object'||Array.isArray(b)||!isBrushBehavior(b))return false
 const behavior=b,timing=behavior.timing
 if(!timing||timing.version!==2)return false
 const {timing:_,...withoutTiming}=behavior
 return hasHatchingOpaqueWash263Scope({...d,version:263,hatching:{...h,opaqueBackground:true},behavior:withoutTiming})
}

/** WIP structural probe; does not grant library or runtime authority. */
export function hasHatchingMaskWash265Candidate(v:unknown):boolean {
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 const d=v as Record<string,unknown>,b=d.behavior,h=d.hatching
 if(d.version!==265||!b||typeof b!=='object'||Array.isArray(b)||!h||typeof h!=='object'||Array.isArray(h))return false
 const behavior=b as Record<string,unknown>,hatching=h as Record<string,unknown>,dual=behavior.dual
 if(!dual||typeof dual!=='object'||Array.isArray(dual))return false
 const mask=dual as Record<string,unknown>
 if(Object.keys(mask).some(k=>!['brush','blendMode','sampling','sizePolicy'].includes(k))||mask.sampling!=='independent'||typeof mask.blendMode!=='string'||!(INDEPENDENT_MASK190_MODES as readonly string[]).includes(mask.blendMode)||!nativeMaskComponentStructure(mask.brush,false,190))return false
 const child=mask.brush as {tip?:{imageSampling?:unknown;animation?:{geometry?:unknown}}}
 if(child.tip?.imageSampling!==undefined&&child.tip.animation?.geometry!==undefined)return false
 if(mask.sizePolicy!==undefined){const size=mask.sizePolicy as Record<string,unknown>;if(!size||typeof size!=='object'||Array.isArray(size)||Object.keys(size).length!==2||size.kind!=='resource'||typeof size.diameter!=='number'||!Number.isFinite(size.diameter)||size.diameter<.01||size.diameter>10000)return false}
 if(hatching.opaqueBackground!==undefined&&hatching.opaqueBackground!==true)return false
 const {dual:_,timing,erase,...withoutDual}=behavior
 if(erase!==undefined&&erase!==true)return false
 const root={...d,hatching:{...hatching,opaqueBackground:true},behavior:{...withoutDual,...(erase===true?{erase:true}:{})}}
 if(timing!==undefined){
  const {texture:__,...plain}=root
  const tip=plain.tip as Record<string,unknown>
  if(!tip||typeof tip!=='object'||Array.isArray(tip))return false
  const {autoNoise:___,...plainTip}=tip
  if(!hasHatchingTimedWash195Scope({...plain,version:195,tip:plainTip,behavior:{...withoutDual,timing}}))return false
 }
 const untextured={...root,behavior:withoutDual}
 return d.texture!==undefined?hasHatchingTextureWash267Candidate({...root,version:267}):hasHatchingOpaqueWash263Scope({...untextured,version:263})||hasHatchingNoisyWash266Candidate({...untextured,version:266})
}

/** Ordinary untextured constant-pigment Hatching eraser. */
export function hasHatchingErase224Scope(v:unknown):boolean {
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 const d=v as Record<string,unknown>,b=d.behavior
 if(d.version!==224||!b||typeof b!=='object'||Array.isArray(b))return false
 const behavior=b as Record<string,unknown>,r=behavior.rendering
 if(!r||typeof r!=='object'||Array.isArray(r))return false
 return behavior.erase===true&&hasHatchingWash223Scope({...d,version:223,behavior:{...behavior,erase:false,rendering:{...r,accumulation:'alphaDarken'}}})&&(r as Record<string,unknown>).accumulation==='directOver'
}
