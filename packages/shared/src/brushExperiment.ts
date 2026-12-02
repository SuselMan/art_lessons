import {BRUSH_BLEND_MODES,isBrushBehavior,type BrushBlendMode} from './brushBehavior.js'
import {isStationary195Structure,STATIONARY195_STRUCTURE,type BrushStructurePolicy} from './brushStructurePolicy.js'
import {isMarkerComposite,type MarkerComposite} from './brushRgbComposite.js'

const experimentExtraModes = [
 'kritaHardMix', 'hardMixPhotoshop', 'pixelCopyRed', 'pixelCopyGreen', 'pixelCopyBlue',
 'pixelCombineNormal', 'pixelTangentNormalMap', 'pixelAlphaDarken', 'pixelMarker',
] as const
const experimentCellModes = ['pixelCopy', 'pixelDestinationIn', 'pixelDestinationAtop'] as const
export function isExperimentCellComposite(value: unknown): boolean {
 return experimentCellModes.some(mode => mode === value)
}
type ExperimentComposite = typeof experimentCellModes[number] | Exclude<MarkerComposite, 'copy'> | typeof experimentExtraModes[number]

function isExperimentComposite(value: unknown): value is ExperimentComposite {
 return (isMarkerComposite(value) && value !== 'copy') ||
  experimentExtraModes.some(mode => mode === value) || isExperimentCellComposite(value)
}

export interface BrushExperiment{version:1;displaceEnabled:boolean;displace:number;speedEnabled:boolean;speed:number;smoothingEnabled:boolean;smoothing:number;winding:boolean;hardEdge:boolean;composite?:ExperimentComposite;fill?:'canvasPattern';patternPolicy?:'captured-world-repeat-v1'}
export function isBrushExperiment(value:unknown):value is BrushExperiment{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const v=value as Record<string,unknown>,n=(x:unknown,a:number,b:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b
 return Object.keys(v).every(k=>['version','displaceEnabled','displace','speedEnabled','speed','smoothingEnabled','smoothing','winding','hardEdge','fill','patternPolicy','composite'].includes(k))&&(v.composite===undefined||isExperimentComposite(v.composite)&&(!isExperimentCellComposite(v.composite)||v.displaceEnabled===false))&&((v.fill===undefined&&v.patternPolicy===undefined)||(v.fill==='canvasPattern'&&v.patternPolicy==='captured-world-repeat-v1'))&&v.version===1&&n(v.displace,0,100)&&n(v.speed,0,100)&&n(v.smoothing,0,1000)&&['displaceEnabled','speedEnabled','smoothingEnabled','winding','hardEdge'].every(k=>typeof v[k]==='boolean')
}
export function isExperimentDescriptor(d:Record<string,unknown>,policy?:BrushStructurePolicy):boolean{
 const stationary=isStationary195Structure(d,policy)
 if(d.experiment===undefined)return true
 const b=d.behavior,t=d.tip,record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
 return isBrushExperiment(d.experiment)&&(d.experiment.fill===undefined||typeof d.version==='number'&&d.version>=158)&&d.model==='stamp'&&['mixer','particle','grid','hatching','sketch','spray','bristle','curveTrace','scatter','texture','wet'].every(k=>d[k]===undefined)&&d.paperInteraction===0&&record(t)&&t.kind==='round'&&t.aspect===1&&t.profile===undefined&&record(b)&&b.version===2&&b.dual===undefined&&(stationary||b.timing===undefined)&&b.wetMix===undefined&&b.taper===undefined&&record(b.rendering)&&b.rendering.accumulation==='directOver'&&(
  d.experiment.composite!==undefined ? b.rendering.blendMode==='normal'&&b.erase===undefined : b.rendering.blendMode==='normal'||(b.erase===undefined&&BRUSH_BLEND_MODES.includes(b.rendering.blendMode as BrushBlendMode)&&
    !['hardMix','hardMixPhotoshop','kritaHardMix'].includes(String(b.rendering.blendMode)))
 )
}

export function hasExperimentCurrentPattern158Scope(value:unknown,policy?:BrushStructurePolicy):boolean{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const d=value as Record<string,unknown>
 const b=d.behavior
 const timed=d.version===195&&isBrushBehavior(b)&&b.timing?.version===2
 const structure=timed?STATIONARY195_STRUCTURE:policy
 const stationary=isStationary195Structure(d,structure)
 return ['mixer','particle','grid','hatching','sketch','spray','bristle','curveTrace','scatter','texture','wet','deform','filter','clone','mypaint','tangentNormal'].every(k=>d[k]===undefined)&&isExperimentDescriptor(d,structure)&&d.behavior!==null&&typeof d.behavior==='object'&&Object.keys(d.behavior).every(k=>['version',...(stationary?['timing']:[]),'rendering'].includes(k)||k==='erase'&&(timed||d.version===292)&&(d.behavior as Record<string,unknown>).erase===true)&&!!(d.behavior as Record<string,unknown>).rendering&&Object.entries((d.behavior as {rendering:Record<string,unknown>}).rendering).every(([k,v])=>k!=='wetEdges'&&k!=='burntEdges'||v===0)&&isBrushExperiment(d.experiment)&&d.experiment.fill==='canvasPattern'&&d.experiment.patternPolicy==='captured-world-repeat-v1'&&Number(d.version)>=158
}
