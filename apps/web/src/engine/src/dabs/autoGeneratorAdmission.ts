import type {Dab} from '@grafetto/shared'

/** Called after generator source inputs have been validated. */
export function autoGeneratorDabAdmitted(dab:Dab):boolean {
 return dab.generatorDiameter!==0||dab.generatorSourceScale!>=.01
}

/** Krita's check uses the immutable native brush dimensions, established by
 * the constructor, rather than the generator's current user diameter. */
export function nativeGeneratorSizeAdmitted(scale:number,width:number,height:number):boolean {
 if(!Number.isFinite(scale)||scale<0||!Number.isInteger(width)||width<1||!Number.isInteger(height)||height<1)throw Error('Invalid native generator size')
 return scale*width>=.01&&scale*height>=.01
}
