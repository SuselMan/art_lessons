import type {Dab} from '@grafetto/shared'
import {hasParticleMask212Candidate} from '@grafetto/shared'
import {AccumulationBuffer} from '../buffers/AccumulationBuffer'
import {LayerTilesNotReady,type TiledLayerBuffer} from '../buffers/TiledLayerBuffer'
import type {RibbonStrokeScratch} from '../buffers/RibbonStrokeScratch'
import type {RibbonScratchPool} from '../buffers/RibbonScratchPool'
import {createParticle212FirstStage,createParticle212ContinuationStage,Particle212TilesRequired,Particle212StageSetupFailure} from '../buffers/particleMask212FirstStage'
import {commitParticle212FirstStage} from '../buffers/particleMask212FirstCommit'
import {commitParticle212ContinuationStage} from '../buffers/particleMask212ContinuationCommit'
import type {BrushBehaviorPainter} from './BrushBehaviorPainter'
import type {BrushDescriptor,BrushPressureSettings} from '../presets/digitalBrushPresets'
import type {PencilPreset} from '../presets/pencilPresets'
import type {BrushExecutionContext} from '../presets/brushExecutionContext'

/** WIP private entry; caller chooses and resolves the complete tile set. */
export class Particle212StageFailure extends Error {
  readonly cause:unknown
  readonly stage:ReturnType<typeof createParticle212FirstStage>
  readonly cleanupErrors:unknown[]
  readonly published:boolean
  readonly quarantined:boolean
  retainedReservation?:()=>void
  unresolved?:Map<AccumulationBuffer,unknown>
  constructor(cause:unknown,stage:ReturnType<typeof createParticle212FirstStage>,cleanupErrors:unknown[],published:boolean,quarantined:boolean){
    super('Particle212 staged request failed');this.cause=cause;this.stage=stage;this.cleanupErrors=cleanupErrors;this.published=published;this.quarantined=quarantined
  }
}
export class Particle212BudgetUnavailable extends LayerTilesNotReady {
 constructor(){super({kind:'notReady',reason:'resource',retryKey:'particle212-stage-budget'});this.message='Particle212 staging budget unavailable'}
}
export function paintParticle212Staged(args:{
 painter:BrushBehaviorPainter;target:TiledLayerBuffer;scratch:RibbonStrokeScratch;pool:RibbonScratchPool;
 tiles:ReturnType<TiledLayerBuffer['resolveForPaint']>;authority:{gl:WebGLRenderingContext;assertCurrent:()=>void};maxBytes:number;
 brush:BrushDescriptor;preset:PencilPreset;pressure:BrushPressureSettings;color:[number,number,number];dabs:Dab[];
 execution?:BrushExecutionContext;finish?:boolean;endpoint?:Dab&{baseSize:number};
}):{unresolved:Map<AccumulationBuffer,unknown>;cleanupErrors:unknown[];stage:ReturnType<typeof createParticle212FirstStage>;retainedReservation?:()=>void} {
 const {painter,target,scratch,pool,tiles,authority,maxBytes,brush,preset,pressure,color,dabs,execution,finish,endpoint}=args
 if(!hasParticleMask212Candidate(brush)||!finish&&!dabs.length)throw Error('Invalid staged Particle212 request')
 const continuation=!!scratch.particle212PeekSecondary()
 if(finish&&!continuation)throw Error('Particle212 finish requires a prior request')
 const stage=continuation?createParticle212ContinuationStage(target,tiles,scratch,pool,authority,maxBytes):createParticle212FirstStage(target,tiles,scratch,pool,authority,maxBytes)
 const unresolved=new Map<AccumulationBuffer,unknown>(),cleanupErrors:unknown[]=[],rollbackErrors:unknown[]=[]
 let published=false
 try{
  if(finish)painter.particle212StageFinish(scratch,stage.target,stage.scratch,endpoint)
  else{
   if(continuation)painter.particle212CopyPreviewBounds(scratch,stage.scratch)
   painter.paint(stage.target,dabs,preset,brush,pressure,color,stage.scratch,false,undefined,execution,brush.behavior?.erase===true,undefined,undefined,undefined,undefined,true)
  }
  const adoptBinding=finish?undefined:painter.particle212PrepareStageBinding(stage.scratch,scratch,target)
  stage.assertCurrent()
  const retired=continuation?commitParticle212ContinuationStage(scratch,tiles,stage,unresolved,rollbackErrors):commitParticle212FirstStage(scratch,stage,rollbackErrors)
  published=true
  if(finish)painter.particle212EndBinding(scratch);else adoptBinding!()
  try{stage.discard()}catch(error){cleanupErrors.push(error)}
  for(const buffer of retired)try{buffer.destroy()}catch(error){unresolved.set(buffer,error)}
  // Preserve the stage for diagnosis if discard failed; discard itself is not
  // yet retryable after a partial cleanup.
  return {unresolved,cleanupErrors,stage}
 }catch(error){
  // A failed rollback may leave buffers attached to either owner. The error
  // retains the stage so the caller can explicitly recover its quarantine.
  if(!published&&!rollbackErrors.length)try{stage.discard()}catch(cleanup){cleanupErrors.push(cleanup)}
  throw new Particle212StageFailure(error,stage,cleanupErrors,published,rollbackErrors.length>0)
 }
}

/** Discover the exact requested bounds by retrying only discarded private
 * stages. The layer's existing stroke tiles are always included. */
export function paintParticle212DiscoverTiles(args:Omit<Parameters<typeof paintParticle212Staged>[0],'tiles'>&{anchor?:{x:number;y:number};reserve?:(bytes:number)=>(()=>void)|undefined}):ReturnType<typeof paintParticle212Staged>{
 const {target,scratch,dabs,endpoint}=args,secondary=scratch.particle212PeekSecondary()
 const tiles=new Map<AccumulationBuffer,ReturnType<TiledLayerBuffer['resolveForPaint']>[number]>()
 for(const tile of target.allResident())if(scratch.peek(tile.buffer)||secondary?.tile(tile.buffer))tiles.set(tile.buffer,tile)
 const anchor=dabs[0]??endpoint??args.anchor
 if(!tiles.size&&anchor){
  if(!Number.isFinite(anchor.x)||!Number.isFinite(anchor.y))throw Error('Particle212 invalid tile anchor')
  for(const tile of target.resolveForPaint({minX:anchor.x,minY:anchor.y,maxX:anchor.x+1,maxY:anchor.y+1}))tiles.set(tile.buffer,tile)
 }
 if(!tiles.size)throw Error('Particle212 requires an anchor or existing tiles')
 for(let attempt=0;attempt<64;attempt++){
  // Restricted stage: target + mask + up to three root and six child planes,
  // one plane of margin, plus the request texture. Caller owns aggregate accounting and must retain
  // any returned reservation until every unresolved resource is recovered.
  const selected=[...tiles.values()],estimated=selected.reduce((sum,tile)=>sum+tile.buffer.width*tile.buffer.height*4*12,0)+512*512*4
  if(!Number.isSafeInteger(estimated))throw Error('Particle212 invalid reservation size')
  const release=args.reserve?.(estimated)
  if(args.reserve&&!release)throw new Particle212BudgetUnavailable()
  try{
   const result=paintParticle212Staged({...args,tiles:selected})
   if(result.cleanupErrors.length||result.unresolved.size)result.retainedReservation=release
   else release?.()
   return result
  }
  catch(error){
   if(error instanceof Particle212StageSetupFailure||error instanceof Particle212StageFailure&&(error.published||error.quarantined||error.cleanupErrors.length))error.retainedReservation=release
   else release?.()
   if(!(error instanceof Particle212StageFailure)||error.published||error.cleanupErrors.length||!(error.cause instanceof Particle212TilesRequired))throw error
   const rect=error.cause.rect,{w,h}=target.coarseWorldSize(1)
   const columns=Math.ceil(rect.maxX/w)-Math.floor(rect.minX/w),rows=Math.ceil(rect.maxY/h)-Math.floor(rect.minY/h)
   if(![rect.minX,rect.minY,rect.maxX,rect.maxY,w,h,columns,rows].every(Number.isFinite)||w<=0||h<=0||columns<=0||rows<=0||!Number.isSafeInteger(columns*rows)||columns*rows*w*h*4>args.maxBytes)throw Error('Particle212 requested tiles exceed budget')
   const before=tiles.size
   for(const tile of target.resolveForPaint(rect))tiles.set(tile.buffer,tile)
   if(tiles.size===before)throw error
  }
 }
 throw Error('Particle212 tile discovery limit exceeded')
}
