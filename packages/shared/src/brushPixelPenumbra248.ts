import {hasPixelAllanon236Scope} from './brushPixelAllanon236.js'
/** Closed ordinary Pixel Mix profile. */
export function hasPixelPenumbra248Scope(value:unknown):boolean{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const d=value as Record<string,unknown>,b=d.behavior
 if(d.version!==248||!b||typeof b!=='object'||Array.isArray(b))return false
 const behavior=b as Record<string,unknown>,r=behavior.rendering
 if(!r||typeof r!=='object'||Array.isArray(r))return false
 const render=r as Record<string,unknown>
 if(!['kritaHardMixSofter','lambertLighting','lambertLightingGamma22','pixelGreater','pixelDestinationIn','pixelDestinationAtop','pixelIn','pixelOut','pixelBumpmap','pixelAlphaDarken','pixelMarker','pixelBehind','pixelCopyRed','pixelCopyGreen','pixelCopyBlue','pixelCombineNormal','pixelTangentNormalMap','pixelCopy','hardOverlay','penumbraA','penumbraB','penumbraC','penumbraD'].includes(String(render.blendMode)))return false
 return hasPixelAllanon236Scope({...d,version:236,behavior:{...behavior,rendering:{...render,blendMode:'allanon'}}},render.blendMode!=='pixelGreater')
}
