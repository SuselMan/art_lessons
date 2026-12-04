import {isBrushBehavior} from './brushBehavior.js'
import {isBrushCurve} from './brushCurves.js'
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)

export function isTimedImageStampErase(brush: unknown):boolean {
 return obj(brush)&&brush.version===195&&obj(brush.behavior)&&brush.behavior.erase===true
  &&obj(brush.tip)&&obj(brush.tip.color)&&brush.tip.color.planes!==undefined
}

/** Static root Pixel IMAGESTAMP with an eraser and native accumulation. */
export function hasImageStampErase262Scope(v:unknown):boolean {
 const keys=(x:Record<string,unknown>,allowed:string[])=>Object.keys(x).every(k=>allowed.includes(k))
 if(!obj(v)||(v.version!==262&&!isTimedImageStampErase(v))||v.model!=='stamp'||v.paperInteraction!==0||['mixer','wet','texture','spray','sketch','bristle','curveTrace','hatching','grid','particle','experiment','deform','filter','clone','mypaint','tangentNormal','scatter'].some(k=>v[k]!==undefined)||!obj(v.tip)||!obj(v.behavior))return false
 const t=v.tip,b=v.behavior,c=t.color,r=b.rendering,number=(x:unknown,min:number,max:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max,asset=(x:unknown)=>typeof x==='string'&&/^asset:[a-f0-9]{64}$/.test(x)
 if(!keys(v,['id','version','model','category','tip','paperInteraction','spacing','flow','flowPer','flowSpan','sizeByPressure','flowByPressure','opacityByPressure','pressureSmoothingPx','opacity','behavior'])||typeof v.id!=='string'||!/^imported-[a-f0-9]{16,64}$/.test(v.id)||!['line','paint','wet','soft','texture','scatter'].includes(String(v.category))||!number(v.spacing,.000001,2)||!number(v.flow,0,1)||(v.flowSpan!==undefined&&!number(v.flowSpan,.01,1))||!number(v.opacity,0,1)||!number(v.pressureSmoothingPx,0,100)||!['pass','stamp'].includes(String(v.flowPer))||!isBrushCurve(v.sizeByPressure,8)||!isBrushCurve(v.flowByPressure,1)||!isBrushCurve(v.opacityByPressure,1)||!isBrushBehavior(b))return false
 const timed=v.version===195
 if(timed&&(!obj(b.timing)||b.timing.version!==2))return false
 const allowedBehavior=['version','rendering','spacing','speedInput','erase',...(timed?['timing']:[])]
 if(obj(b.spacing)&&b.spacing.dynamics!==undefined)return false
 if(!number(t.hardness,0,1)||!number(t.aspect,1,16)||!number(t.angle,-2*Math.PI,2*Math.PI)||!['fixed','path','travel'].includes(String(t.rotation)))return false
 if(t.maskBounds!==undefined){const m=t.maskBounds;if(!obj(m)||!keys(m,['x','y','width','height'])||!number(m.x,0,1)||!number(m.y,0,1)||!number(m.width,1/2048,1)||!number(m.height,1/2048,1)||(m.x as number)+(m.width as number)>1||(m.y as number)+(m.height as number)>1)return false}
 return t.kind==='bitmap'&&asset(t.mask)&&keys(t,['kind','mask','maskBounds','hardness','aspect','rotation','angle','color'])&&obj(c)&&keys(c,['planes'])&&Array.isArray(c.planes)&&c.planes.length===3&&c.planes.every(asset)
  &&b.version===2&&b.erase===true&&keys(b,allowedBehavior)&&obj(r)&&keys(r,['mode','accumulation','blendMode','wetEdges','burntEdges','burntEdgesMode','opacityCeiling'])&&r.burntEdgesMode==='multiply'&&(r.opacityCeiling===undefined||r.opacityCeiling==='uniform')&&r.mode==='buildUp'&&(r.accumulation==='directOver'||r.accumulation==='alphaDarken')&&r.blendMode==='normal'&&(r.wetEdges??0)===0&&(r.burntEdges??0)===0&&!r.gammaCorrect&&!r.luminance
}
