import type {Dab} from '@grafetto/shared'

/** Called after generator source inputs have been validated. */
export function autoGeneratorDabAdmitted(dab:Dab):boolean {
 return dab.generatorDiameter!==0||dab.generatorSourceScale!>=.01
}
