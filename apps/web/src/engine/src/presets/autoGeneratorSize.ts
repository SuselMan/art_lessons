import type {BrushDescriptor,Dab} from '@grafetto/shared'

/** WIP semantic helper; no rendering/admission is enabled by this function. */
export function recordedAutoGeneratorDiameter(root:BrushDescriptor,dab:Dab,role:'root'|'child'):number {
 const master=dab.generatorDiameter
 if(typeof master!=='number'||!Number.isFinite(master)||master<0||master>100000)throw Error('Missing recorded auto-generator diameter')
 if(role==='root')return master
 const dual=root.behavior?.dual,child=dual?.brush
 if(!dual||!child||child.tip.generatorSize?.version!==1)throw Error('Missing child auto-generator role')
 const policy=dual.sizePolicy
 if(policy?.kind==='master260')return Math.min(policy.maxDiameter,policy.coefficient*master)
 const source=child.tip.generatorSize
 if(policy===undefined&&source.masterCoefficient!==undefined){
  if(!Number.isFinite(source.masterCoefficient)||source.masterCoefficient<.01||source.masterCoefficient>8||source.maxDiameter!==3000)throw Error('Invalid child master generator policy')
  return Math.min(source.maxDiameter,source.masterCoefficient*master)
 }
 // A resource-sized child retains its own authored generator diameter.
 if(policy?.kind==='resource')return child.tip.generatorSize.authoredDiameter
 if(policy===undefined&&source.masterCoefficient===undefined)return source.authoredDiameter
 throw Error('Unsupported child auto-generator size policy')
}

/** WIP: coverage semantics only; the caller must still advance dab state. */
export function autoGeneratorCoverage(diameter:number):0|1 {
 if(!Number.isFinite(diameter)||diameter<0||diameter>100000)throw RangeError('Invalid auto-generator diameter')
 return diameter===0?0:1
}
