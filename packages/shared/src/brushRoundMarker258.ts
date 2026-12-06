import { isMarkerComposite } from './brushRgbComposite.js'
import { BRUSH_BLEND_MODES, isBrushBehavior } from './brushBehavior.js'
import { isBrushCurve } from './brushCurves.js'

const object=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v)
const keys=(v:Record<string,unknown>,allowed:string[])=>Object.keys(v).every(k=>allowed.includes(k))
const within=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max
const unitCurve=(v:unknown)=>Array.isArray(v)&&v.length>=2&&v.every(p=>Array.isArray(p)&&p.length===2&&within(p[0],0,1)&&p[1]===1)&&isBrushCurve(v,1)

export function markerControls(controls:unknown):boolean {
 const leaf=(c:unknown):boolean=>object(c)&&keys(c,['control','minimum','jitter','curve','period','periodic','randomSource'])&&
   ['speed','pressure','pressureIn','barrelRotation','tangentialPressure','perspective','kritaXTiltDegrees','kritaYTiltDegrees','kritaDeclination','distance','dabProgress','time','random','strokeRandom','tiltDirection'].includes(String(c.control))&&
   (c.control==='strokeRandom'?object(c.randomSource)&&(c.randomSource.kind==='qt5Taus88'||c.randomSource.kind==='qt6Taus88'):c.randomSource===undefined)&&
   c.minimum===0&&c.jitter===0&&isBrushCurve(c.curve,1)
 return Array.isArray(controls)&&controls.length>=1&&controls.length<=4&&controls.every(c=>{
   if(!object(c)||!isBrushBehavior({version:2,dynamics:{size:c}}))return false
   const expr=c.combine
   return expr===undefined?leaf(c):object(expr)&&expr.policy===undefined&&Array.isArray(expr.scaling)&&Array.isArray(expr.additive)&&[...expr.scaling,...expr.additive].every(leaf)
 })
}

/** Root marker profile shared by ordinary strokes and the host refresh timer. */
export function hasRoundMarker258Scope(value:unknown,timed=false):boolean {
 if(!object(value)||value.version!==(timed?195:258)||!keys(value,['id','version','model','category','tip','paperInteraction','spacing','flow','flowPer','opacity','pressureSmoothingPx','sizeByPressure','flowByPressure','opacityByPressure','behavior','markerComposite']))return false
 if(typeof value.id!=='string'||!/^imported-[a-f0-9]{16,64}$/.test(value.id)||value.model!=='stamp'||value.category!=='paint'||value.paperInteraction!==0||value.flow!==1||value.flowPer!=='stamp'||!within(value.opacity,0,1)||value.pressureSmoothingPx!==0||!within(value.spacing,.000001,2)||!isBrushCurve(value.sizeByPressure,1)||!unitCurve(value.flowByPressure)||!unitCurve(value.opacityByPressure))return false
 const tip=value.tip, behavior=value.behavior
 if(!object(tip)||!keys(tip,['kind','profile','hardness','aspect','angle','rotation'])||tip.kind!=='procedural'||tip.hardness!==1||tip.aspect!==1||tip.angle!==0||tip.rotation!=='fixed'||!object(tip.profile)||!keys(tip.profile,['kind','antialias','sizeDynamics'])||tip.profile.sizeDynamics!==undefined&&!markerControls(tip.profile.sizeDynamics)||tip.profile.kind!=='circleBand'||tip.profile.antialias!==true)return false
 if(!object(behavior)||!keys(behavior,['version','spacing','rendering','erase','strokeInput','speedInput',...(timed?['timing']:[])])||behavior.version!==2||behavior.erase!==undefined&&behavior.erase!==true||!object(behavior.spacing)||!keys(behavior.spacing,['mode','coefficient','isotropic','dynamics'])||!['kritaAuto','diameter'].includes(String(behavior.spacing.mode))||!within(behavior.spacing.coefficient,0,100)||behavior.spacing.isotropic!==true)return false
 const controls=behavior.spacing.dynamics
 if(controls!==undefined&&!markerControls(controls))return false
 const requests=[...(Array.isArray(tip.profile.sizeDynamics)?tip.profile.sizeDynamics:[]),...(Array.isArray(controls)?controls:[])]
 const angle=requests.some(c=>c.combine?.absolute),speed=requests.some(c=>[c,...(c.combine?.scaling??[])].some(leaf=>leaf.control==='speed'))
 if(angle!==Boolean(behavior.strokeInput)||speed!==Boolean(behavior.speedInput)||!isBrushBehavior(behavior,false,true))return false
 if(behavior.strokeInput&&behavior.strokeInput.fanCorners!==undefined||behavior.speedInput&&behavior.speedInput.maximum!==30)return false
 const r=behavior.rendering
 if(value.markerComposite!==undefined&&(!isMarkerComposite(value.markerComposite)||behavior.erase||!object(r)||r.blendMode!=='normal'))return false
 return object(r)&&keys(r,['mode','accumulation','blendMode','wetEdges','burntEdges','burntEdgesMode'])&&r.mode==='buildUp'&&r.accumulation==='maxAlpha'&&BRUSH_BLEND_MODES.some(mode=>mode===r.blendMode&&mode!=='hardMix')&&(!behavior.erase||r.blendMode==='normal')&&r.wetEdges===0&&r.burntEdges===0&&r.burntEdgesMode==='multiply'
}
