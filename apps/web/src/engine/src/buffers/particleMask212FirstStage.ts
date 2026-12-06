import {TiledLayerBuffer} from './TiledLayerBuffer'
import {RibbonStrokeScratch} from './RibbonStrokeScratch'
import type {RibbonScratchPool} from './RibbonScratchPool'
import {particleMask212RealOwnerGuard,Particle212StageSetupFailure} from './particleMask212RealOwnerGuard'
export {Particle212StageSetupFailure} from './particleMask212RealOwnerGuard'
import type {WorldRect} from './tileMath'
import type {AccumulationBuffer} from './AccumulationBuffer'
import {AccumulationBuffer as Buffer} from './AccumulationBuffer'
import type {RibbonTileScratch} from './RibbonStrokeScratch'

export class Particle212TilesRequired extends Error {
 readonly rect:WorldRect
 constructor(rect:WorldRect){super('Particle212 first stage exceeds pinned tiles');this.rect=rect}
}

/** No first-request staging write may silently allocate an unpinned tile. */
class BoundedFirstStageTarget extends TiledLayerBuffer {
 private readonly allowed:Set<string>
 private readonly width:number
 private readonly height:number
 constructor(gl:WebGLRenderingContext,width:number,height:number,origins:readonly {originX:number;originY:number}[]){
  super(gl,width,height);this.width=width;this.height=height
  this.allowed=new Set(origins.map(t=>`${t.originX},${t.originY}`))
 }
 override resolveForPaint(rect:WorldRect):ReturnType<TiledLayerBuffer['resolveForPaint']>{
  const x0=Math.floor(rect.minX/this.width),x1=Math.ceil(rect.maxX/this.width),y0=Math.floor(rect.minY/this.height),y1=Math.ceil(rect.maxY/this.height)
  if(![x0,x1,y0,y1].every(Number.isSafeInteger)||x1<x0||y1<y0||(x1-x0)*(y1-y0)>this.allowed.size)throw new Particle212TilesRequired({...rect})
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(!this.allowed.has(`${x*this.width},${y*this.height}`))throw new Particle212TilesRequired({...rect})
  return super.resolveForPaint(rect)
 }
}

/** First-request sandbox; the separate commit coordinator transfers ownership. */
export function createParticle212FirstStage(
 live:TiledLayerBuffer,tiles:ReturnType<TiledLayerBuffer['resolveForPaint']>,scratch:RibbonStrokeScratch,pool:RibbonScratchPool,
 authority:{gl:WebGLRenderingContext;assertCurrent:()=>void},maxBytes:number,allowExisting=false,stableTiles=false,
):{stableMapping?:ReadonlyMap<AccumulationBuffer,AccumulationBuffer>;target:TiledLayerBuffer;scratch:RibbonStrokeScratch;assertCurrent:()=>void;acquireHandoff:()=>()=>void;prepareTargetTransfer:()=>{validate:()=>void;apply:()=>readonly AccumulationBuffer[];revert:()=>void};quarantine:(retry:()=>void,release:()=>void)=>void;recover:()=>void;discard:()=>void} {
 if(!tiles.length||!allowExisting&&(scratch.particle212PeekSecondary()||[...scratch.tileEntries()].length||scratch.brushBehavior))throw Error('Particle212 first stage requires empty scratch')
 const width=tiles[0].buffer.width,height=tiles[0].buffer.height,bytes=tiles.length*width*height*4
 if(!Number.isSafeInteger(maxBytes)||!Number.isSafeInteger(bytes)||bytes>maxBytes||width<=0||height<=0||tiles.some(t=>t.buffer.width!==width||t.buffer.height!==height))throw Error('Particle212 first stage budget or dimensions')
 const guard=particleMask212RealOwnerGuard(live,tiles,scratch,authority)
 const baselineLiveBytes=pool.bytes.live
 let target:TiledLayerBuffer|undefined,privateScratch:RibbonStrokeScratch|undefined,disposed=false,quarantined=false,retryRollback:(()=>void)|undefined,releaseQuarantine:(()=>void)|undefined
 try{
  target=new BoundedFirstStageTarget(authority.gl,width,height,tiles)
  privateScratch=new RibbonStrokeScratch(pool,false)
  privateScratch.particle212CopyScalarsFrom(scratch,target)
  const copies:AccumulationBuffer[]=[]
  for(const tile of tiles){
   const copy=target.resolveForPaint({minX:tile.originX,minY:tile.originY,maxX:tile.originX+width,maxY:tile.originY+height})
   if(copy.length!==1||copy[0].originX!==tile.originX||copy[0].originY!==tile.originY)throw Error('Particle212 first stage target mismatch')
   tile.buffer.copyTo(copy[0].buffer)
   copies.push(copy[0].buffer)
  }
  guard.assertCurrent()
  const stageTarget=target,stageScratch=privateScratch
  const current=()=>{if(disposed)throw Error('Particle212 first stage disposed');if(bytes+Math.max(0,pool.bytes.live-baselineLiveBytes)>maxBytes)throw Error('Particle212 stage budget exceeded');guard.assertCurrent()}
  return {stableMapping:stableTiles?new Map(copies.map((copy,i)=>[copy,tiles[i].buffer] as const)):undefined,target:stageTarget,scratch:stageScratch,assertCurrent:current,acquireHandoff:()=>{
   if(disposed||quarantined)throw Error('Particle212 first stage unavailable')
   const releaseTarget=live.particle212AcquireHandoff()
   try{const releaseScratch=scratch.particle212AcquireHandoff();return ()=>{releaseScratch();releaseTarget()}}catch(error){releaseTarget();throw error}
  },prepareTargetTransfer:()=>{
   current()
   const staged=stageTarget.allResident(),bounds=copies.map(buffer=>{const tile=staged.find(t=>t.buffer===buffer);if(!tile)throw Error('Particle212 staged target missing');return tile.contentRect})
   return guard.prepareTargetTransfer(copies,bounds,stableTiles)
  },quarantine:(retry,release)=>{quarantined=true;retryRollback=retry;releaseQuarantine=release},recover:()=>{if(!quarantined||disposed)throw Error('Particle212 stage is not quarantined');retryRollback?.();guard.assertCurrent();retryRollback=undefined;quarantined=false;releaseQuarantine?.();releaseQuarantine=undefined},discard:()=>{
   if(quarantined)throw Error('Particle212 stage quarantined after rollback failure')
   if(disposed)return;disposed=true
   let failed=false,failure:unknown
   for(const cleanup of [()=>stageScratch.destroy(),()=>stageTarget.destroy(),()=>guard.release()])try{cleanup()}catch(error){if(!failed){failed=true;failure=error}}
   if(failed)throw failure
  }}
 }catch(error){
  const cleanupErrors:unknown[]=[]
  for(const cleanup of [()=>privateScratch?.destroy(),()=>target?.destroy(),()=>guard.release()])try{cleanup()}catch(failure){cleanupErrors.push(failure)}
  if(cleanupErrors.length)throw new Particle212StageSetupFailure(error,cleanupErrors,[privateScratch,target,guard])
  throw error
 }
}

/** Continuation sandbox for supported resident Wash planes. Other planes fail closed. */
export function createParticle212ContinuationStage(
 live:TiledLayerBuffer,tiles:ReturnType<TiledLayerBuffer['resolveForPaint']>,scratch:RibbonStrokeScratch,pool:RibbonScratchPool,
 authority:{gl:WebGLRenderingContext;assertCurrent:()=>void},maxBytes:number,
):ReturnType<typeof createParticle212FirstStage> {
 const secondary=scratch.particle212PeekSecondary()
 if(!secondary||scratch.pendingComposite.size||secondary.scratch.pendingComposite.size)throw Error('Particle212 continuation needs resident secondary')
 // Replacing only part of the owner would strand the omitted scratch planes.
 // New tiles may be added, but every previously owned plane must be present.
 const supplied=new Set(tiles.map(tile=>tile.buffer))
 const masks=new Set(tiles.map(tile=>secondary.tile(tile.buffer)).filter((mask):mask is AccumulationBuffer=>!!mask))
 if([...scratch.tileEntries()].some(([tile])=>!supplied.has(tile))||masks.size!==secondary.tileCount()||[...secondary.scratch.tileEntries()].some(([mask])=>!masks.has(mask)))throw Error('Particle212 continuation omits owned tiles')
 const stage=createParticle212FirstStage(live,tiles,scratch,pool,authority,maxBytes,true)
 try{
  const child=stage.scratch.brushSecondary()
  child.scratch.particle212CopyScalarsFrom(secondary.scratch,stage.target)
  const cloneEntry=(source:RibbonTileScratch,dest:RibbonTileScratch,root:boolean)=>{
   for(const [key,value] of Object.entries(source)){
    if(value instanceof Buffer){
     if(key!=='original'&&key!=='coverage'&&key!=='inkLoad'&&key!=='inkSettled'&&key!=='colorSettled'&&key!=='inkColor')throw Error('Particle212 continuation has unsupported plane')
     if(root&&key!=='original'&&key!=='coverage'&&key!=='inkLoad')throw Error('Particle212 root has unsupported plane')
     let next=(dest as unknown as Record<string,unknown>)[key] as Buffer|null
     if(!next){next=pool.acquire(value.width,value.height);(dest as unknown as Record<string,unknown>)[key]=next}
     value.copyTo(next)
    }else if(value!==null&&value!==undefined&&typeof value!=='number'&&typeof value!=='boolean'&&typeof value!=='string')throw Error('Particle212 continuation has unsupported state')
    else (dest as unknown as Record<string,unknown>)[key]=value
   }
  }
  for(const tile of tiles){
   const root=scratch.peek(tile.buffer),mask=secondary.tile(tile.buffer),childEntry=mask?secondary.scratch.peek(mask):null
   const stagedTile=stage.target.resolveForPaint({minX:tile.originX,minY:tile.originY,maxX:tile.originX+tile.buffer.width,maxY:tile.originY+tile.buffer.height})[0].buffer
   const stagedRoot=stage.scratch.getOrCreate(stagedTile),stagedMask=child.tile(stagedTile)
   if(root)cloneEntry(root,stagedRoot,true)
   if(mask)mask.copyTo(stagedMask)
   const stagedChild=child.scratch.getOrCreate(stagedMask)
   if(childEntry)cloneEntry(childEntry,stagedChild,false)
  }
  Object.assign(child.sampling,structuredClone(secondary.sampling))
  stage.assertCurrent();return stage
 }catch(error){try{stage.discard()}catch(cleanup){throw new Particle212StageSetupFailure(error,[cleanup],[stage])}throw error}
}
