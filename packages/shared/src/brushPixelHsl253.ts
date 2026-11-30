import {hasPixelAllanon236Scope} from './brushPixelAllanon236.js'
/** Closed ordinary Pixel Build-up HSL. */
export function hasPixelHsl253Scope(value:unknown):boolean{
 if(!value||typeof value!=='object'||Array.isArray(value))return false
 const d=value as Record<string,unknown>,b=d.behavior
 if(d.version!==253||!b||typeof b!=='object'||Array.isArray(b))return false
 const behavior=b as Record<string,unknown>,r=behavior.rendering
 if(!r||typeof r!=='object'||Array.isArray(r))return false
 const render=r as Record<string,unknown>
 if(!['hslColor','hslHue','hslSaturation','hslIncreaseSaturation','hslDecreaseSaturation','hslLightness','hslIncreaseLightness','hslDecreaseLightness'].includes(String(render.blendMode)))return false
 return hasPixelAllanon236Scope({...d,version:236,behavior:{...behavior,rendering:{...render,blendMode:'allanon'}}})
}
