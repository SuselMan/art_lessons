import type {Dab} from '@grafetto/shared'

/** Called after generator source inputs have been validated. */
export function autoGeneratorDabAdmitted(dab:Dab):boolean {
 // The only admitted generator option currently records authored diameter 0.
 // Krita's two-stage constructor fixes its width and height to one pixel;
 // setUserEffectiveSize changes the generator, not these brush dimensions.
 return nativeGeneratorSizeAdmitted(dab.generatorSourceScale!,1,1)
}

/** Krita's check uses the immutable native brush dimensions, established by
 * the constructor, rather than the generator's current user diameter. */
export function nativeGeneratorSizeAdmitted(scale:number,width:number,height:number):boolean {
 if(!Number.isFinite(scale)||scale<0||!Number.isInteger(width)||width<1||!Number.isInteger(height)||height<1)throw Error('Invalid native generator size')
 return scale*width>=.01&&scale*height>=.01
}
