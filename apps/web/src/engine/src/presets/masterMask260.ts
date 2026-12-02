/** Apply the captured default Krita cap before evaluating the child size sensor. */
export function masterMask260Diameter(parentDiameter:number,coefficient:number,maxDiameter:number):number {
 if(!Number.isFinite(parentDiameter)||parentDiameter<=0||parentDiameter>100000||!Number.isFinite(coefficient)||coefficient<.000001||coefficient>100000||maxDiameter!==3000)throw Error('Invalid master mask260 geometry')
 return Math.min(maxDiameter,parentDiameter*coefficient)
}
