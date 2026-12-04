import { AccumulationBuffer } from './AccumulationBuffer'
import type { TiledLayerBuffer } from './TiledLayerBuffer'
import type { RibbonStrokeScratch } from './RibbonStrokeScratch'
import type {WorldRect} from './tileMath'

export class Particle212StageSetupFailure extends Error {
 readonly cause:unknown
 readonly cleanupErrors:unknown[]
 readonly owners:unknown[]
 retainedReservation?:()=>void
 constructor(cause:unknown,cleanupErrors:unknown[],owners:unknown[]){super('Particle212 stage setup cleanup failed');this.cause=cause;this.cleanupErrors=cleanupErrors;this.owners=owners}
}

/** Experimental read-only guard for already resolved target tiles and root
 * scratch entries. It does not own target contents, secondary scratch, sampler,
 * GL context, semantic identity or metadata. Callers must release the pin. */
export function particleMask212RealOwnerGuard(
 target:TiledLayerBuffer,
 tiles:ReturnType<TiledLayerBuffer['resolveForPaint']>,
 scratch:RibbonStrokeScratch,
 authority:{gl:WebGLRenderingContext;assertCurrent:()=>void},
):{assertCurrent:()=>void;release:()=>void;prepareTargetTransfer:(replacements:readonly AccumulationBuffer[],bounds?:readonly (WorldRect|null)[],stableTiles?:boolean)=>{validate:()=>void;applyUnchecked:()=>readonly AccumulationBuffer[];apply:()=>readonly AccumulationBuffer[];revert:()=>void}} {
 const pin=target.pinGridDestinations(tiles)
 try {
  if(!tiles.length)throw Error('Particle212 requires a target context')
  const gl=authority.gl
  authority.assertCurrent()
  if(gl.isContextLost()||tiles.some(t=>t.buffer.gl!==gl))throw Error('Particle212 context lost or mismatched')
  const targetMetadataGuard=target.particle212MetadataGuard(tiles)
  const rootFieldsGuard=scratch.particle212OwnFieldGuard(),rootPendingGuard=scratch.particle212PendingGuard()
  const secondaryGuard=scratch.particle212SecondaryGuard(gl)
  const destinations=tiles.map(t=>({buffer:t.buffer,revision:t.buffer.contentRevision}))
  const entries=[...scratch.tileEntries()].map(([key,entry])=>({
   key,entry,planes:Object.entries(entry).filter((pair):pair is [string,AccumulationBuffer]=>pair[1] instanceof AccumulationBuffer).map(([name,buffer])=>({name,buffer,revision:buffer.contentRevision})),
  }))
  if(entries.some(e=>e.key.gl!==gl||e.planes.some(p=>p.buffer.gl!==gl)))throw Error('Particle212 root scratch context mismatch')
  const assertCurrent=()=>{
   authority.assertCurrent()
   if(gl.isContextLost())throw Error('Particle212 context changed')
   pin.assertCurrent()
   rootFieldsGuard()
   rootPendingGuard()
   secondaryGuard()
   for(const {buffer,revision} of destinations)if(buffer.contentRevision!==revision)throw Error('Particle212 destination content changed')
   targetMetadataGuard()
   const now=[...scratch.tileEntries()]
   if(now.length!==entries.length)throw Error('Particle212 root scratch mapping changed')
   for(let i=0;i<entries.length;i++){
    const old=entries[i],current=now[i]
    if(current[0]!==old.key||current[1]!==old.entry)throw Error('Particle212 root scratch mapping changed')
    const planes=Object.entries(current[1]).filter((pair):pair is [string,AccumulationBuffer]=>pair[1] instanceof AccumulationBuffer)
    if(planes.length!==old.planes.length||planes.some(([name,buffer],j)=>name!==old.planes[j].name||buffer!==old.planes[j].buffer||buffer.contentRevision!==old.planes[j].revision))throw Error('Particle212 root scratch content changed')
   }
  }
  assertCurrent()
  return {assertCurrent,release:()=>pin.release(),prepareTargetTransfer:(replacements,bounds,stableTiles)=>{assertCurrent();return pin.particle212PrepareTransfer(replacements,bounds,stableTiles)}}
 } catch(error){try{pin.release()}catch(cleanup){throw new Particle212StageSetupFailure(error,[cleanup],[pin])}throw error}
}
