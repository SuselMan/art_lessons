import { resolveParticleMask212Clock, hasParticleMask212Candidate,hasNativePixel202Scope,hasStationary195Scope,resolveStationary195Role,type Stationary195Role,hasSketchSpray194Scope,hasColorSmudge193Scope,hasFilterMask192Scope, hasIndependentMask190Scope, isTextureCombinations191Scope, brushRequiresSourceTime, brushRequiresGeneratorDiameter,brushRequiresRandomContext, brushUsesGradient, brushAnimationUsesMode, type BrushDescriptor } from '@grafetto/shared'
import type { BrushExecutionContext } from './brushExecutionContext'
import {prepareLoadedHatchingMask265,hatchingMask265Binding} from './hatchingMask265'

/** Internal execution capability, never an operation/dab/wire field. The whole
 * root descriptor is validated before creating the compact child role. */
export interface MaskRole190 {
  readonly version?:190|191|192|193|194|195|202|212|260|265
  readonly stationary195?:Stationary195Role
  readonly particle212Snapshot?: string
  readonly master260Snapshot?: string
  readonly hatching265Snapshot?: string
  readonly rootId: string
  readonly childId: string
  readonly role: 'primary' | 'child'
  readonly needTime: boolean
  readonly needSpeed: boolean
  readonly needRandom: boolean
  readonly needGradient: boolean
  readonly needGenerator: boolean
}
export function mask190Role(brush: BrushDescriptor, execution?: BrushExecutionContext): MaskRole190['role'] | undefined {
  const role = execution?.maskRole190
  if (brush.version !== 190 && brush.version !== 191 && brush.version !== 192 && brush.version !== 193 && brush.version !== 194 && brush.version !== 195 && brush.version !== 202 && brush.version !== 212 && brush.version !== 260 && brush.version !== 265) {
    if (role) throw Error('Mask190 execution role requires descriptor190')
    return undefined
  }
  if((brush.version===193||brush.version===194||brush.version===195||brush.version===202||brush.version===212)&&role?.role==='child')throw Error('Color Smudge193 is root-only')
  if (!role || (role.version??190)!==brush.version || (role.role === 'primary' ? role.rootId : role.childId) !== brush.id) throw Error('Missing or mismatched Mask190 execution role')
  return role.role
}
export function mask190RootExecution(brush: BrushDescriptor, execution?: BrushExecutionContext): BrushExecutionContext | undefined {
  if(brush.version===265){
    const signature=prepareLoadedHatchingMask265(brush,!!brush.behavior?.erase).signature
    const child=brush.behavior!.dual!.brush,previous=execution?.maskRole190
    if(previous){if(previous.version!==265||previous.role!=='primary'||previous.rootId!==brush.id||previous.childId!==child.id||previous.hatching265Snapshot!==signature)throw Error('Invalid or changed Hatching mask265 execution');return execution}
    const speed=(v:unknown):boolean=>{if(!v||typeof v!=='object')return false;if('control'in v&&v.control==='speed')return true;return Object.entries(v).some(([k,x])=>k!=='dual'&&speed(x))}
    const stationary195=brush.behavior?.timing?{family:'hatching' as const,callback:'refreshOnly' as const}:undefined
    return {...execution,maskRole190:{version:265,...(stationary195?{stationary195}:{}),rootId:brush.id,childId:child.id,role:'primary',hatching265Snapshot:signature,needTime:brushRequiresSourceTime(brush),needSpeed:[brush,child].some(b=>brushAnimationUsesMode(b.tip.animation,'velocity')||speed(b.behavior)),needRandom:brushRequiresRandomContext(brush),needGradient:brushUsesGradient(brush),needGenerator:brushRequiresGeneratorDiameter(brush)}}
  }
  if (brush.version !== 190 && brush.version !== 191 && brush.version !== 192 && brush.version !== 193 && brush.version !== 194 && brush.version !== 195 && brush.version !== 202 && brush.version !== 212 && brush.version !== 260) return execution
  if (execution?.maskRole190?.role === 'child') {
    mask190Role(brush, execution)
    return execution
  }
  if(execution?.maskRole190){
    if (brush.version === 212) {
      const expectedClock = resolveParticleMask212Clock(brush)
      const actualClock = execution.maskRole190.stationary195
      if (!hasParticleMask212Candidate(brush) || execution.maskRole190.particle212Snapshot !== JSON.stringify(brush)
        || expectedClock?.family !== actualClock?.family || expectedClock?.callback !== actualClock?.callback
        || expectedClock?.variant !== actualClock?.variant) throw Error('Invalid or changed whole Particle212 scope')
    }
    if(brush.version===260&&(!hasIndependentMask190Scope(brush)||execution.maskRole190.master260Snapshot!==master260Signature(brush)))throw Error('Invalid or changed whole master mask260 scope')
    mask190Role(brush,execution)
    if(execution.maskRole190.childId!==(brush.behavior?.dual?.brush.id??''))throw Error('Mask190 child capability changed')
    return execution
  }
  if (!(brush.version===212?hasParticleMask212Candidate(brush):brush.version===202?hasNativePixel202Scope(brush):brush.version===195?hasStationary195Scope(brush):brush.version===194?hasSketchSpray194Scope(brush):brush.version===193?hasColorSmudge193Scope(brush):brush.version===192?hasFilterMask192Scope(brush):brush.version===191?isTextureCombinations191Scope(brush):hasIndependentMask190Scope(brush))) throw Error('Invalid whole independent Mask190 scope')
  const child = brush.behavior?.dual?.brush
  const speedControl=(v:unknown):boolean=>{if(!v||typeof v!=='object')return false;if('control'in v&&v.control==='speed')return true;return Object.entries(v).some(([key,value])=>key!=='dual'&&speedControl(value))}
  const stationary195=brush.version===195?resolveStationary195Role(brush):resolveParticleMask212Clock(brush)
  if(brush.version===195&&!stationary195)throw Error('Missing stationary195 execution role')
  const needSpeed=[brush,...(child?[child]:[])].some(b=>brushAnimationUsesMode(b.tip.animation,'velocity')||speedControl(b.behavior)||brush.version===195&&speedControl(b)||brush.version===193&&speedControl(b.mixer)||brush.version===194&&speedControl(b.sketch))
  return { ...execution, maskRole190: { ...(brush.version===212?{particle212Snapshot:JSON.stringify(brush)}:{}),...(brush.version===260?{master260Snapshot:master260Signature(brush)}:{}),version:brush.version as 190|191|192|193|194|195|202|212|260,...(stationary195?{stationary195}:{}), rootId: brush.id, childId: child?.id??'', role: 'primary', needTime:brushRequiresSourceTime(brush),needSpeed,needRandom:brushRequiresRandomContext(brush),needGradient:brushUsesGradient(brush),needGenerator:brushRequiresGeneratorDiameter(brush) } }
}
function master260Signature(brush:BrushDescriptor):string{return JSON.stringify(brush,(_key,value:unknown)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value)}
/** Reject a detached or mutated child before it can allocate or draw. */
export function assertMaster260BoundChild(root:BrushDescriptor,child:BrushDescriptor,execution?:BrushExecutionContext):void {
 const role=execution?.maskRole190
 if(root.version!==260||!hasIndependentMask190Scope(root)||root.behavior?.dual?.brush!==child||role?.version!==260||role.role!=='child'||role.rootId!==root.id||role.childId!==child.id||role.master260Snapshot!==master260Signature(root))throw Error('Invalid or changed master mask260 child')
}
export function assertHatching265BoundChild(root:BrushDescriptor,child:BrushDescriptor,execution?:BrushExecutionContext):void {
 const role=execution?.maskRole190
 if(root.version!==265||root.behavior?.dual?.brush!==child||role?.version!==190||role.role!=='child'||role.rootId!==root.id||role.childId!==child.id||!role.hatching265Snapshot)throw Error('Invalid Hatching mask265 child capability')
 hatchingMask265Binding(root,!!root.behavior?.erase,role.hatching265Snapshot)
}
export function mask190ChildExecution(root: BrushDescriptor, execution?: BrushExecutionContext): BrushExecutionContext | undefined {
  if(root.version===265){const role=execution?.maskRole190;if(!role||role.version!==265||role.role!=='primary'||role.rootId!==root.id||role.childId!==root.behavior?.dual?.brush.id||!role.hatching265Snapshot)throw Error('Missing Hatching mask265 primary capability');hatchingMask265Binding(root,!!root.behavior?.erase,role.hatching265Snapshot);return {...execution,maskRole190:{...role,version:190,role:'child'}}}
  if (root.version !== 190 && root.version !== 191 && root.version !== 194 && root.version !== 195 && root.version !== 212 && root.version !== 260) return execution
  if (!root.behavior?.dual || mask190Role(root, execution) !== 'primary' || (root.version===212 && (!hasParticleMask212Candidate(root) || root.behavior.dual.brush.id!==execution?.maskRole190?.childId))) throw Error('Mask190 child requires validated primary execution')
  // The194/195/212 roots own a child of its own revision family. The child role
  // carries that revision, so the child descriptor and its role agree.
  const childVersion=root.version===194||root.version===195||root.version===212?(root.behavior.dual.brush.version as 190|191):undefined
  return { ...execution, maskRole190: { ...execution!.maskRole190!,...(childVersion?{version:childVersion}:{}),role: 'child' } }
}

/** The inherited master diameter is independent of parent pressure shaping.
 * Unlike legacy auto-generator initialization, Mask190 must retain fractions. */
export function mask190SourceSize(size:number):number {
 const captured=Math.fround(size)
 if(!Number.isFinite(size)||captured<=0||size>100000)throw Error('Invalid Mask190 source size')
 return captured
}
