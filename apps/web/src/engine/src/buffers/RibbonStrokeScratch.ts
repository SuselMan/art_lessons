import {particleMask212PlainStateGuard} from './particleMask212PlainStateGuard'
import type{FilterSmudge147State}from'../dabs/FilterSmudge147'
import type {CanonicalBeginSource} from '../dabs/CanonicalBeginSource'
import type { BrushBehaviorState, SecondarySamplingState } from '../presets/brushBehavior'
import type { KritaRandomSnapshot } from '../presets/nativeRandom'
import type { PuddleParameters } from '../watercolor/puddle/PuddleParameters'
import type { StampedWatercolorVersion, Dab } from '@grafetto/shared'

import { AccumulationBuffer } from './AccumulationBuffer'
import type { ILayerBuffer, PaintTarget } from './ILayerBuffer'
import type { RibbonScratchPool } from './RibbonScratchPool'
import { RibbonScratchLeaseSet } from './RibbonScratchPool'
import type { PencilPreset } from '../presets/pencilPresets'
import type { RibbonProfile } from '../dabs/ribbonProfile'
import type { WcTrailDab } from '../presets/watercolorPresets'
import type { BrushTravel } from '../watercolor/brushDrag'
import type { WaterFootprint, WaterSource } from '../watercolor/foreignWater'

/** Per-marker-stroke, per-tile scratch state (follow-up to #250: the
 *  original per-dab patch-copy-then-multiply design compounded darker at
 *  every dab overlap, since it multiplied whatever the *previous dab of
 *  this same stroke* had already written — and multiply has no natural
 *  ceiling the way normal "over" accumulation does, so a dense, heavily-
 *  overlapping stroke showed regular dark banding/chevrons at the dab-
 *  spacing interval, worst on the elongated chisel nib. See #251/QA — real
 *  reproduction on both desktop and a tablet). Fixed by separating two
 *  concerns that used to be conflated into one "read the live layer" step:
 *
 *  - `original`: this tile's content exactly as it was *before* this stroke
 *    touched it, frozen the first time the stroke reaches this tile and
 *    never updated again for the rest of the stroke.
 *  - `coverage`: this stroke's silhouette/alpha only — how much of the tile
 *    this stroke has visually touched so far, a perfectly ordinary
 *    saturating "over" splat (DAB_FRAG's u_inkMode>2.5 branch), so densely
 *    overlapping dabs converge to one smooth flat value instead of
 *    compounding.
 *  - `inkLoad` (ADR 004 "Ревизия v1.5"): how much ink this stroke has
 *    actually *deposited* so far — accumulated *additively*
 *    (AccumulationBuffer.beginAdditiveDraw, no per-splat ceiling), by
 *    `dab.opacity * segmentLength` per dab (distance-normalized — see
 *    _ribbonStrokeWork), not a flat per-dab amount. Deliberately separate
 *    from `coverage`: conflating the two into one saturating value (v1's
 *    own design) meant a spot that had already reached full coverage
 *    stopped darkening on further overlapping passes within the same
 *    stroke — wrong, a real marker keeps darkening (toward its own
 *    asymptote) if you scribble back over the same spot without lifting.
 *
 *  DAB_FRAG's u_inkMode>1.5 branch multiplies `original` by a darkness
 *  derived from the *total* accumulated `inkLoad` (saturating only at read
 *  time, `1 - exp(-inkLoad*rate)`) every time it redraws a dab's footprint,
 *  and separately blends alpha toward 1 by `coverage` — always against the
 *  same frozen base, never the previous dab's own already-multiplied
 *  output.
 *
 *  Lives for exactly one stroke, never reused across strokes (unlike
 *  smudge's own per-user reservoir, a real carried physical resource) —
 *  see engine._onStart/_onEnd for the live-drawing lifecycle, and
 *  _paintRibbonDabs' own doc comment for the one-shot-replay case (which
 *  just creates and destroys its own throwaway instance within one call,
 *  needing no cross-call lifecycle at all). */
/** One tile's worth of a ribbon stroke's scratch state. `inkLoad` is null for a
 *  tool whose composite doesn't read one — see RibbonStrokeScratch's ctor. */
export interface RibbonTileScratch {
  original: AccumulationBuffer
  coverageFilm?: AccumulationBuffer
  coverageFilmGesture?: number
  coverage: AccumulationBuffer
  inkLoad: AccumulationBuffer | null
  /** (#536, §17.17) The deposit as it stood after the wash's last settle —
   *  the FIXED paint. What the diffusion moves is inkLoad minus this: the
   *  paint laid since, and only that. Null when inkLoad is. */
  inkSettled: AccumulationBuffer | null
  /** (#536, §17.19) The optical depth of the paint per texel, .rgb, and its
   *  mass in .a — the wash's colour record (pigmentOptics.ts). Written by the
   *  ink pass beside inkLoad, moved by the diffusion by the same fractions. */
  inkColor: AccumulationBuffer | null
  /** Its settled counterpart, as inkSettled is to inkLoad. */
  colorSettled: AccumulationBuffer | null
  /** (#536, s17.28) The gesture's FILM: its stamps and bands under MAX, so a
   *  texel holds the thickest thing the brush left there and never the
   *  count of overlapping stamps. inkLoad is rebuilt per batch as
   *  inkBase + strokeInk, inkBase being the wash as it stood when this
   *  gesture began (refreshed on the first batch of each gesture). The
   *  colour record has the same pair. Null until a gesture with film draws. */
  strokeInk: AccumulationBuffer | null
  inkBase: AccumulationBuffer | null
  strokeColor: AccumulationBuffer | null
  colorBase: AccumulationBuffer | null
  /** Which gesture the film buffers belong to (RibbonStrokeScratch.gesture). */
  filmGesture: number
  /** (#536, §17.42) The wash's PROVISIONAL DRY TARGET: inkLoad - the wet
   *  state, which is what the next operation of the wash starts from - with
   *  the one tide laid along the outer contour of the wash's whole coverage,
   *  recomputed at every pen-up. The composite reads this, never inkLoad,
   *  once it exists; the live batches composite inkLoad (wet plus film), so
   *  a brush touching the wash shows it wet again until the pen lifts. Null
   *  under the per-operation drying A/B (wcOpDry). */
  inkDry: AccumulationBuffer | null
  colorDry: AccumulationBuffer | null
  /** Dev-only solvent thickness V/4, independent of pigment/depth headroom. */
  foreignSolventLoad?: AccumulationBuffer | null
  solventLoad?: AccumulationBuffer | null
  solventBase?: AccumulationBuffer | null
  strokeSolvent?: AccumulationBuffer | null
  solventGesture?: number
}

/** Parked state is zero-padded in full, regardless of a display's scissor. */
function clearParkedBuffer(buffer: AccumulationBuffer): void {
  const gl = buffer.gl, scissor = gl.isEnabled(gl.SCISSOR_TEST)
  if (scissor) gl.disable(gl.SCISSOR_TEST)
  buffer.clear()
  if (scissor) gl.enable(gl.SCISSOR_TEST)
}

type ScratchBounds = { minX: number; minY: number; maxX: number; maxY: number }

// WIP #872: partial opt-in observation; NOT a complete mutation generation.
const particle212PartialEpochs=new WeakMap<object,{version:bigint;active:number}>()
const particle212HandoffLocks=new WeakSet<object>()
const assertParticle212Unlocked=(owner:object)=>{if(particle212HandoffLocks.has(owner))throw Error('Particle212 scratch handoff in progress')}
const particle212EqualPlain=(left:unknown,right:unknown,seen=new Map<object,object>()):boolean=>{
  if(Object.is(left,right))return true
  if(!left||!right||typeof left!=='object'||typeof right!=='object')return false
  const proto=Object.getPrototypeOf(left)
  if(proto!==Object.getPrototypeOf(right)||proto!==Object.prototype&&proto!==Array.prototype&&proto!==null)return false
  if(seen.has(left))return seen.get(left)===right
  seen.set(left,right)
  if(Object.getOwnPropertySymbols(left).length||Object.getOwnPropertySymbols(right).length)return false
  const keys=Object.getOwnPropertyNames(left),other=Object.getOwnPropertyNames(right)
  if(keys.length!==other.length||keys.some((key,i)=>key!==other[i]))return false
  return keys.every(key=>{const a=Object.getOwnPropertyDescriptor(left,key),b=Object.getOwnPropertyDescriptor(right,key);return !!a&&!!b&&'value'in a&&'value'in b&&particle212EqualPlain(a.value,b.value,seen)})
}
const noteParticle212PartialMutation=(owner:object):void=>{const state=particle212PartialEpochs.get(owner);if(state?.active)state.version++}
export class RibbonStrokeScratch {
  stampWatercolor?: {
    puddleTuning?: Partial<PuddleParameters>
    material: { version: StampedWatercolorVersion; water: number; pigment: number }
    target: ILayerBuffer
    color: [number, number, number]
    radius: number
    opacity: number
    bounds?: { minX: number; minY: number; maxX: number; maxY: number }
    previewDirty?: { minX: number; minY: number; maxX: number; maxY: number }
  }

  particle212AcquireHandoff():()=>void {
    assertParticle212Unlocked(this);particle212HandoffLocks.add(this)
    let released=false
    return ()=>{if(!released){released=true;particle212HandoffLocks.delete(this)}}
  }
  /** WIP identity-bound partial epoch. Direct mutable fields/raw GL bypass it. */
  particle212CapturePartialEpoch():{assertCurrent:()=>void;release:()=>void} {
    const state=particle212PartialEpochs.get(this)
    if(!state)throw Error('Particle212 unregistered owner identity')
    state.active++
    const expected=state.version
    let released=false
    return {assertCurrent:()=>{if(released||state.version!==expected)throw Error('Particle212 partial owner epoch changed')},release:()=>{if(released)return;released=true;state.active--}}
  }

  brushNative?:{destroy():void}
  canonicalSource?:CanonicalBeginSource
  filterSmudge147State?:FilterSmudge147State
  autoGeneratorSignature?: string
  stampMirror?: import('../dabs/symmetry').Mirror
  brushBehavior?: BrushBehaviorState
  /** WIP generator operation cursor; independent of root dab state. */
  generatorRandom264?: KritaRandomSnapshot
  private _brushSecondary?: {scratch:RibbonStrokeScratch; sampling:SecondarySamplingState; tiles:Map<AccumulationBuffer,AccumulationBuffer>}
  brushSecondary(): {scratch:RibbonStrokeScratch; sampling:SecondarySamplingState; tile:(source:AccumulationBuffer)=>AccumulationBuffer} {
    assertParticle212Unlocked(this)
    noteParticle212PartialMutation(this)
    const state=this._brushSecondary ??= {scratch:new RibbonStrokeScratch(this.pool,false),sampling:{remaining:0},tiles:new Map()}
    return {scratch:state.scratch,sampling:state.sampling,tile:source=>{
      let buffer=state.tiles.get(source)
      if(!buffer){buffer=this.pool.acquire(source.width,source.height);clearParkedBuffer(buffer);state.tiles.set(source,buffer)}
      return buffer
    }}
  }
  /** WIP: inspect an existing secondary owner without creating it. */
  particle212PeekSecondary():{scratch:RibbonStrokeScratch;sampling:SecondarySamplingState;tile:(source:AccumulationBuffer)=>AccumulationBuffer|undefined;tileCount:()=>number}|undefined {
    const secondary=this._brushSecondary
    return secondary?{scratch:secondary.scratch,sampling:secondary.sampling,tile:source=>secondary.tiles.get(source),tileCount:()=>secondary.tiles.size}:undefined
  }
  /** WIP restricted scalar copy for a private Particle stage. */
  particle212CopyScalarsFrom(source:RibbonStrokeScratch,target:ILayerBuffer):void {
    if(this._tiles.size||this._brushSecondary||source.canonicalSource||source.brushNative||source.filterSmudge147State||source._finish||source.dryCtx||source.diffusePending||source.trackRunningSource||source.runningSourceCommands.length||source._materialGesture!==null||source.needsInk!==this.needsInk||source.needsColor!==this.needsColor)throw Error('Particle212 unsupported scratch scalar scope')
    this._applyScalars(source._scalars(),target)
    this.pigmentInputsKnownZero=source.pigmentInputsKnownZero
  }
  /** WIP fail-closed check until scalar changes can be published jointly. */
  particle212AssertSameScalars(other:RibbonStrokeScratch):void {
    if(this.canonicalSource||other.canonicalSource)throw Error('Particle212 unsupported scratch scalar scope')
    const left=this._scalars(),right=other._scalars();delete left.brushBehavior;delete right.brushBehavior
    if(this.pigmentInputsKnownZero!==other.pigmentInputsKnownZero||!particle212EqualPlain(left,right))throw Error('Particle212 staged scratch scalars changed')
  }
  /** Exchange only the selected tile entries. The stage owns the retired
   * scratch planes after publication and releases them during discard. */
  particleWidePrepareFirstAdoption(staged:RibbonStrokeScratch,replaced:readonly AccumulationBuffer[]=[],stableTiles?:ReadonlyMap<AccumulationBuffer,AccumulationBuffer>):{validate:()=>void;adopt:()=>void;revert:()=>void} {
    if(staged===this||staged.pool!==this.pool||this._brushSecondary||staged._brushSecondary||this.pendingComposite.size||staged.pendingComposite.size||!staged.brushBehavior)throw Error('Wide Particle adoption scope rejected')
    const current=this.particleWideFinalMappingStamp(),stagedCurrent=staged.particleWideFinalMappingStamp()
    const previous=this._tiles,previousState=this.brushBehavior,privateTiles=staged._tiles,nextState=staged.brushBehavior
    const next=new Map(previous),retired=new Map<AccumulationBuffer,RibbonTileScratch>()
    for(const key of replaced){
      const entry=next.get(key)
      if(entry){retired.set(key,entry);next.delete(key)}
    }
    for(const [key,entry] of privateTiles)next.set(stableTiles?.get(key)??key,entry)
    let used=false
    const writable=()=>{for(const owner of [this,staged])for(const key of ['_tiles','brushBehavior']){const field=Object.getOwnPropertyDescriptor(owner,key);if(!field||!('value'in field)||!field.writable)throw Error('Wide Particle adoption field not writable')}}
    const validate=()=>{if(used)throw Error('Wide Particle adoption used');current();stagedCurrent();writable()}
    return {validate,adopt:()=>{
      validate();used=true;this._tiles=next;this.brushBehavior=nextState;staged._tiles=retired;staged.brushBehavior=undefined
    },revert:()=>{
      if(!used||this._tiles!==next||this.brushBehavior!==nextState||staged._tiles!==retired||staged.brushBehavior)throw Error('Wide Particle adoption cannot revert')
      writable();this._tiles=previous;this.brushBehavior=previousState;staged._tiles=privateTiles;staged.brushBehavior=nextState
    }}
  }
  /** Private unmasked staging guard; no async replacement or pixel mutation. */
  particleWideFinalMappingStamp():()=>void {
    if(this._brushSecondary||this.pendingComposite.size||this.canonicalSource||this.brushNative||this.filterSmudge147State||this.trackRunningSource||this.runningSourceCommands.length||this.paints.size||this.standing.size||this.foreignImportedGestures.size)throw Error('Wide Particle final scratch scope rejected')
    if(Object.getPrototypeOf(this._tiles)!==Map.prototype||Object.getPrototypeOf(this.paints)!==Set.prototype||Object.getPrototypeOf(this.foreignImportedGestures)!==Set.prototype||Object.getPrototypeOf(this.standing)!==Map.prototype||Object.getPrototypeOf(this.pendingComposite)!==Map.prototype)throw Error('Wide Particle scratch container rejected')
    const plainFields=['_storageBounds','_composite','_finish','dryCtx','_dir','lastKept','landing','turnOffset','turnDirection','brushTravel','foreignSources','wetContacts','trail'].map(key=>{const field=Object.getOwnPropertyDescriptor(this,key);if(!field||!('value'in field))throw Error('Wide Particle scratch field rejected');return particleMask212PlainStateGuard(field.value)})
    const owner=this.particle212OwnFieldGuard(),behavior=particleMask212PlainStateGuard(this.brushBehavior)
    const map=this._tiles,entries=[...map],stamps=entries.map(([tile,entry])=>({tile,revision:tile.contentRevision,entry,fields:Object.entries(entry).map(([key,value])=>({key,value,revision:value instanceof AccumulationBuffer?value.contentRevision:undefined}))}))
    return ()=>{
      owner();behavior();for(const check of plainFields)check()
      if(this._tiles!==map||map.size!==entries.length||this._brushSecondary||this.pendingComposite.size)throw Error('Wide Particle scratch mapping changed')
      for(const stamp of stamps){
        const current=map.get(stamp.tile),fields=current?Object.entries(current):[]
        if(current!==stamp.entry||stamp.tile.contentRevision!==stamp.revision||fields.length!==stamp.fields.length||fields.some(([key,value],i)=>key!==stamp.fields[i].key||!Object.is(value,stamp.fields[i].value)||value instanceof AccumulationBuffer&&value.contentRevision!==stamp.fields[i].revision))throw Error('Wide Particle scratch content changed')
      }
    }
  }
  /** WIP first-request adoption, isolated from target publication. */
  particle212PrepareFirstAdoption(staged:RibbonStrokeScratch):{validate:()=>void;adopt:()=>void;revert:()=>void} {
    if(staged===this||staged.pool!==this.pool||this._tiles.size||this._brushSecondary||this.brushBehavior||!staged._brushSecondary||this.pendingComposite.size||staged.pendingComposite.size)throw Error('Particle212 first adoption scope rejected')
    const current=this.particle212OwnFieldGuard(),stagedCurrent=staged.particle212FinalMappingStamp()
    const tiles=staged._tiles,secondary=staged._brushSecondary,behavior=staged.brushBehavior,oldTiles=this._tiles,emptyStageTiles=new Map<AccumulationBuffer,RibbonTileScratch>()
    let used=false
    const validate=()=>{if(used)throw Error('Particle212 first adoption used');current();stagedCurrent()}
    return {validate,adopt:()=>{validate();used=true;this._tiles=tiles;this._brushSecondary=secondary;this.brushBehavior=behavior;staged._tiles=emptyStageTiles;staged._brushSecondary=undefined;staged.brushBehavior=undefined},revert:()=>{
      if(!used||this._tiles!==tiles||this._brushSecondary!==secondary||this.brushBehavior!==behavior||staged._tiles!==emptyStageTiles||staged._brushSecondary||staged.brushBehavior)throw Error('Particle212 first adoption cannot revert')
      this._tiles=oldTiles;this._brushSecondary=undefined;this.brushBehavior=undefined;staged._tiles=tiles;staged._brushSecondary=secondary;staged.brushBehavior=behavior
    }}
  }
  /** WIP transfer of a continuation clone after the live maps were rebound. */
  particle212PrepareContinuationDetach(owner:RibbonStrokeScratch):{validate:()=>void;detach:()=>void;revert:()=>void} {
    const secondary=this._brushSecondary
    if(!secondary||!this._tiles.size)throw Error('Particle212 continuation detach scope rejected')
    const stamp=this.particle212FinalMappingStamp(),tiles=this._tiles,behavior=this.brushBehavior,empty=new Map<AccumulationBuffer,RibbonTileScratch>()
    let detached=false
    const validate=()=>{if(detached)throw Error('Particle212 continuation already detached');stamp()}
    return {validate,detach:()=>{
      validate()
      const adopted=owner._brushSecondary
      if(!adopted||owner.brushBehavior!==behavior||adopted.sampling!==secondary.sampling||adopted.scratch.brushBehavior!==secondary.scratch.brushBehavior||tiles.size!==owner._tiles.size||[...tiles].some(([key,value])=>owner._tiles.get(key)!==value)||secondary.tiles.size!==adopted.tiles.size||[...secondary.tiles].some(([key,value])=>adopted.tiles.get(key)!==value)||secondary.scratch._tiles.size!==adopted.scratch._tiles.size||[...secondary.scratch._tiles].some(([key,value])=>adopted.scratch._tiles.get(key)!==value))throw Error('Particle212 continuation owner mismatch')
      detached=true;this._tiles=empty;this._brushSecondary=undefined;this.brushBehavior=undefined
    },revert:()=>{
      if(!detached||this._tiles!==empty||this._brushSecondary||this.brushBehavior)throw Error('Particle212 continuation detach cannot revert')
      this._tiles=tiles;this._brushSecondary=secondary;this.brushBehavior=behavior
    }}
  }
  /** WIP #872 scratch-side rebind; NOT a joint target commit. Test only. */
  particle212PrepareScratchRebind(items:readonly {source:AccumulationBuffer;target:AccumulationBuffer;root:RibbonTileScratch;mask:AccumulationBuffer;child:RibbonTileScratch}[],sampling:SecondarySamplingState,rootBehavior:BrushBehaviorState|undefined,childBehavior:BrushBehaviorState|undefined):{validate:()=>void;applyUnchecked:()=>void;apply:()=>void;revert:()=>void;retire:(unresolved:Map<AccumulationBuffer,unknown>)=>void} {
    const secondary=this._brushSecondary
    if(!secondary||this.pendingComposite.size||secondary.scratch.pendingComposite.size||this._tiles.size>items.length||secondary.tiles.size>items.length||secondary.scratch._tiles.size>secondary.tiles.size)throw Error('Particle212 scratch rebind scope rejected')
    const rootOld=this._tiles,maskOld=secondary.tiles,childOld=secondary.scratch._tiles,oldSampling=secondary.sampling,oldRootBehavior=this.brushBehavior,oldChildBehavior=secondary.scratch.brushBehavior
    const ownGuard=this.particle212OwnFieldGuard(),secondaryGuard=this.particle212SecondaryGuard(),behaviorGuard=particleMask212PlainStateGuard(oldRootBehavior),rootSnapshot=[...rootOld]
    const rootContents=rootSnapshot.map(([key,entry])=>({key,revision:key.contentRevision,fields:Object.entries(entry).map(([name,value])=>({name,value,revision:value instanceof AccumulationBuffer?value.contentRevision:undefined}))}))
    const rootNew=new Map<AccumulationBuffer,RibbonTileScratch>(),maskNew=new Map<AccumulationBuffer,AccumulationBuffer>(),childNew=new Map<AccumulationBuffer,RibbonTileScratch>()
    const coveredSources=new Set<AccumulationBuffer>()
    for(const item of items){
      const oldMask=maskOld.get(item.source)
      if(coveredSources.has(item.source)||rootNew.has(item.target)||childNew.has(item.mask)||item.target===item.source||item.mask===oldMask)throw Error('Particle212 scratch rebind mismatch')
      coveredSources.add(item.source)
      rootNew.set(item.target,item.root);maskNew.set(item.target,item.mask);childNew.set(item.mask,item.child)
    }
    if([...rootOld.keys(),...maskOld.keys()].some(key=>!coveredSources.has(key))||[...childOld.keys()].some(key=>![...maskOld.values()].includes(key)))throw Error('Particle212 scratch rebind missing old tile')
    // Reject property interceptors before a synchronous set of plain assignments.
    const assertWritable=()=>{for(const [owner,key] of [[this,'_tiles'],[this,'brushBehavior'],[secondary,'tiles'],[secondary,'sampling'],[secondary.scratch,'_tiles'],[secondary.scratch,'brushBehavior']] as const){
      const d=Object.getOwnPropertyDescriptor(owner,key)
      if(d?!('value'in d)||!d.writable:!Object.isExtensible(owner))throw Error('Particle212 scratch rebind owner not writable')
    }}
    assertWritable()
    let state:'prepared'|'applied'|'reverted'|'retired'='prepared'
    const validate=()=>{
        if(state!=='prepared'||this._brushSecondary!==secondary||this._tiles!==rootOld||secondary.tiles!==maskOld||secondary.scratch._tiles!==childOld||secondary.sampling!==oldSampling||this.brushBehavior!==oldRootBehavior||secondary.scratch.brushBehavior!==oldChildBehavior)throw Error('Particle212 scratch rebind stale')
        ownGuard();secondaryGuard();behaviorGuard();assertWritable()
        const current=[...rootOld]
        if(current.length!==rootSnapshot.length||current.some(([key,value],i)=>key!==rootSnapshot[i][0]||value!==rootSnapshot[i][1]))throw Error('Particle212 scratch rebind stale')
        for(let i=0;i<current.length;i++){
          const old=rootContents[i],fields=Object.entries(current[i][1])
          if(old.key.contentRevision!==old.revision||fields.length!==old.fields.length||fields.some(([name,value],j)=>name!==old.fields[j].name||!Object.is(value,old.fields[j].value)||value instanceof AccumulationBuffer&&value.contentRevision!==old.fields[j].revision))throw Error('Particle212 scratch rebind content changed')
        }
    }
    const applyUnchecked=()=>{this._tiles=rootNew;secondary.tiles=maskNew;secondary.scratch._tiles=childNew;secondary.sampling=sampling;this.brushBehavior=rootBehavior;secondary.scratch.brushBehavior=childBehavior;state='applied'}
    return {validate,applyUnchecked,apply:()=>{validate();applyUnchecked()},
      retire:(unresolved)=>{
        if(state!=='applied'||this._tiles!==rootNew||secondary.tiles!==maskNew||secondary.scratch._tiles!==childNew)throw Error('Particle212 scratch rebind cannot retire')
        const buffers=[...rootOld.values(),...childOld.values()].flatMap(entry=>Object.values(entry).filter((value):value is AccumulationBuffer=>value instanceof AccumulationBuffer)).concat([...maskOld.values()])
        if(new Set(buffers).size!==buffers.length)throw Error('Particle212 retired scratch planes alias')
        state='retired'
        for(const buffer of buffers)try{this.pool.release(buffer)}catch(error){unresolved.set(buffer,error)}
      },
      revert:()=>{
        if(state!=='applied'||this._brushSecondary!==secondary||this._tiles!==rootNew||secondary.tiles!==maskNew||secondary.scratch._tiles!==childNew||secondary.sampling!==sampling||this.brushBehavior!==rootBehavior||secondary.scratch.brushBehavior!==childBehavior)throw Error('Particle212 scratch rebind cannot revert')
        assertWritable()
        this._tiles=rootOld;secondary.tiles=maskOld;secondary.scratch._tiles=childOld;secondary.sampling=oldSampling;this.brushBehavior=oldRootBehavior;secondary.scratch.brushBehavior=oldChildBehavior;state='reverted'
      },
    }
  }
  /** WIP descriptor/native-map observation; not an exclusive owner lock. */
  particle212FinalMappingStamp():()=>void {
    const secondary=this._brushSecondary
    if(!secondary||this.pendingComposite.size||secondary.scratch.pendingComposite.size)throw Error('Particle212 final scratch scope rejected')
    const own=(object:object,key:string):unknown=>{const d=Object.getOwnPropertyDescriptor(object,key);if(!d||!('value'in d))throw Error('Particle212 final scratch unsupported property');return d.value}
    const entries=Map.prototype.entries
    const readMap=<K,V>(map:Map<K,V>):[K,V][]=>{if(Object.getPrototypeOf(map)!==Map.prototype)throw Error('Particle212 final scratch unsupported map');return Array.from(entries.call(map)) as [K,V][]}
    const fieldStamp=(object:object)=>{
      const keys=Object.getOwnPropertyNames(object),descriptors=keys.map(key=>{const d=Object.getOwnPropertyDescriptor(object,key)!;if(!('value'in d))throw Error('Particle212 final scratch unsupported accessor');return d})
      if(Object.getOwnPropertySymbols(object).length)throw Error('Particle212 final scratch unsupported symbol')
      return ()=>{
        const now=Object.getOwnPropertyNames(object)
        if(Object.getOwnPropertySymbols(object).length||now.length!==keys.length||now.some((key,i)=>key!==keys[i]))throw Error('Particle212 final scratch fields changed')
        for(let i=0;i<keys.length;i++){const d=Object.getOwnPropertyDescriptor(object,keys[i]);if(!d||!('value'in d)||!Object.is(d.value,descriptors[i].value)||d.writable!==descriptors[i].writable)throw Error('Particle212 final scratch fields changed')}
      }
    }
    const rootFields=fieldStamp(this),childFields=fieldStamp(secondary.scratch),secondaryFields=fieldStamp(secondary)
    const narrow=(owner:RibbonStrokeScratch)=>{
      if(Object.getPrototypeOf(owner.paints)!==Set.prototype||Object.getPrototypeOf(owner.foreignImportedGestures)!==Set.prototype||Object.getPrototypeOf(owner.standing)!==Map.prototype||Object.getPrototypeOf(owner.pendingComposite)!==Map.prototype)throw Error('Particle212 final scratch scope rejected')
      if(owner.brushNative||owner.canonicalSource||owner.filterSmudge147State||owner.trackRunningSource||owner.runningSourceCommands.length||owner.paints.size||owner.standing.size||owner.foreignImportedGestures.size||owner.pendingComposite.size)throw Error('Particle212 final scratch scope rejected')
    }
    narrow(this);narrow(secondary.scratch)
    const plainFields=(owner:RibbonStrokeScratch)=>['_storageBounds','_composite','_finish','dryCtx','_dir','lastKept','landing','turnOffset','turnDirection','brushTravel','foreignSources','wetContacts','trail'].map(key=>particleMask212PlainStateGuard(own(owner,key)))
    const rootPlain=plainFields(this),childPlain=plainFields(secondary.scratch)
    const root=this._tiles,mask=secondary.tiles,child=secondary.scratch._tiles
    const rootEntries=readMap(root),maskEntries=readMap(mask),childEntries=readMap(child)
    const entryChecks=[...rootEntries,...childEntries].map(([,value])=>fieldStamp(value))
    const behavior=particleMask212PlainStateGuard(this.brushBehavior),sampling=particleMask212PlainStateGuard(secondary.sampling),childBehavior=particleMask212PlainStateGuard(secondary.scratch.brushBehavior)
    const sourceBuffers=new Set<AccumulationBuffer>()
    for(const [key,value] of [...rootEntries,...childEntries]){sourceBuffers.add(key);for(const plane of Object.values(value))if(plane instanceof AccumulationBuffer)sourceBuffers.add(plane)}
    for(const [key,value] of maskEntries){sourceBuffers.add(key);sourceBuffers.add(value)}
    const revisions=[...sourceBuffers].map(buffer=>({buffer,revision:own(buffer,'_contentRevision')}))
    const equalMap=<K,V>(map:Map<K,V>,expected:[K,V][])=>{const now=readMap(map);return now.length===expected.length&&now.every(([key,value],i)=>key===expected[i][0]&&value===expected[i][1])}
    return ()=>{
      rootFields();childFields();secondaryFields();narrow(this);narrow(secondary.scratch);for(const check of rootPlain)check();for(const check of childPlain)check();behavior();sampling();childBehavior()
      if(!equalMap(root,rootEntries)||!equalMap(mask,maskEntries)||!equalMap(child,childEntries)||this.pendingComposite.size||secondary.scratch.pendingComposite.size)throw Error('Particle212 final scratch mapping changed')
      for(const check of entryChecks)check()
      for(const item of revisions)if(!Object.is(own(item.buffer,'_contentRevision'),item.revision))throw Error('Particle212 final scratch buffer changed')
    }
  }
  /** WIP observer: catches replacement or scalar changes of own fields, not
   * mutation inside referenced objects and not a substitute for a generation. */
  particle212OwnFieldGuard():()=>void {
    if(Object.getOwnPropertySymbols(this).length)throw Error('Unsupported Particle212 scratch symbol')
    const names=Object.getOwnPropertyNames(this),values=names.map(name=>{
      const d=Object.getOwnPropertyDescriptor(this,name)!
      if(!('value'in d))throw Error('Unsupported Particle212 scratch accessor')
      return d.value
    })
    return ()=>{
      const current=Object.getOwnPropertyNames(this)
      if(Object.getOwnPropertySymbols(this).length||current.length!==names.length||current.some((name,i)=>name!==names[i]))throw Error('Particle212 scratch fields changed')
      for(let i=0;i<names.length;i++){
        const d=Object.getOwnPropertyDescriptor(this,names[i])
        if(!d||!('value'in d)||!Object.is(d.value,values[i]))throw Error('Particle212 scratch fields changed')
      }
    }
  }
  /** WIP observer for deferred tile composite bindings. */
  particle212PendingGuard():()=>void {
    const entries=[...this.pendingComposite].map(([key,value])=>({key,value,tile:value.tile,bounds:value.bounds,boundsGuard:particleMask212PlainStateGuard(value.bounds),originX:value.tile.originX,originY:value.tile.originY,buffer:value.tile.buffer,revision:value.tile.buffer.contentRevision}))
    return ()=>{
      if(this.pendingComposite.size!==entries.length)throw Error('Particle212 pending mapping changed')
      for(const old of entries){
        const value=this.pendingComposite.get(old.key)
        if(value!==old.value||value.tile!==old.tile||value.bounds!==old.bounds||value.tile.originX!==old.originX||value.tile.originY!==old.originY||value.tile.buffer!==old.buffer||old.buffer.contentRevision!==old.revision)throw Error('Particle212 pending mapping changed')
        try{old.boundsGuard()}catch{throw Error('Particle212 pending mapping changed')}
      }
    }
  }
  /** WIP #872: inspection only; does not reserve or publish child state. */
  particle212SecondaryGuard(gl?:WebGLRenderingContext):()=>void {
    const owner=this._brushSecondary
    if(!owner)return ()=>{if(this._brushSecondary)throw Error('Particle212 secondary owner changed')}
    const childFieldsGuard=owner.scratch.particle212OwnFieldGuard(),childPendingGuard=owner.scratch.particle212PendingGuard()
    const sampling=owner.sampling,behavior=owner.scratch.brushBehavior
    const samplingGuard=particleMask212PlainStateGuard(sampling),behaviorGuard=particleMask212PlainStateGuard(behavior)
    const tiles=[...owner.tiles].map(([key,value])=>({key,value,keyRevision:key.contentRevision,revision:value.contentRevision}))
    if(gl&&tiles.some(t=>t.key.gl!==gl||t.value.gl!==gl))throw Error('Particle212 secondary context mismatch')
    const entries=[...owner.scratch._tiles].map(([key,entry])=>({key,entry,planes:Object.entries(entry).filter((pair):pair is [string,AccumulationBuffer]=>pair[1] instanceof AccumulationBuffer).map(([name,buffer])=>({name,buffer,revision:buffer.contentRevision}))}))
    if(gl&&entries.some(e=>e.key.gl!==gl||e.planes.some(p=>p.buffer.gl!==gl)))throw Error('Particle212 secondary scratch context mismatch')
    return ()=>{
      if(this._brushSecondary!==owner||owner.sampling!==sampling||owner.scratch.brushBehavior!==behavior)throw Error('Particle212 secondary state changed')
      try{childFieldsGuard();childPendingGuard();samplingGuard();behaviorGuard()}catch{throw Error('Particle212 secondary state changed')}
      if(owner.tiles.size!==tiles.length||tiles.some(t=>owner.tiles.get(t.key)!==t.value||t.key.contentRevision!==t.keyRevision||t.value.contentRevision!==t.revision))throw Error('Particle212 secondary tiles changed')
      if(owner.scratch._tiles.size!==entries.length)throw Error('Particle212 secondary scratch changed')
      for(const old of entries){
        if(owner.scratch._tiles.get(old.key)!==old.entry)throw Error('Particle212 secondary scratch changed')
        const planes=Object.entries(old.entry).filter((pair):pair is [string,AccumulationBuffer]=>pair[1] instanceof AccumulationBuffer)
        if(planes.length!==old.planes.length||planes.some(([name,buffer],i)=>name!==old.planes[i].name||buffer!==old.planes[i].buffer||buffer.contentRevision!==old.planes[i].revision))throw Error('Particle212 secondary scratch content changed')
      }
    }
  }
  /** Transient next-film continuation while the previous settle is pending. */
  trackRunningSource = false
  runningSourceCommands: Array<() => void> = []

  runningCoverage(tile: AccumulationBuffer): AccumulationBuffer | undefined {
    if (!this.trackRunningSource) return undefined
    const entry = this.getOrCreate(tile)
    if (entry.coverageFilmGesture !== this.materialGesture) {
      if (entry.coverageFilm) this.pool.release(entry.coverageFilm)
      entry.coverageFilm = this.pool.acquire(tile.width, tile.height)
      entry.coverage.copyTo(entry.coverageFilm)
      entry.coverageFilmGesture = this.materialGesture
    }
    return entry.coverageFilm
  }

  releaseRunningCoverage(forget = false): void {
    for (const entry of this._tiles.values()) {
      if (entry.coverageFilm && !forget) this.pool.release(entry.coverageFilm)
      entry.coverageFilm = undefined; entry.coverageFilmGesture = undefined
    }
    this.trackRunningSource = false
    this.runningSourceCommands = []
  }

  /** Conservative proof: fresh cleared P/C only; restoration is unknown. */
  pigmentInputsKnownZero = true

  // #702: every rectangle written to the non-original buffers, including
  // diffusion's halo. Undefined means an older carried state has no proof
  // of its empty exterior and must be kept whole.
  private _storageBounds: ScratchBounds | null | undefined = null

  noteStorageBounds(bounds: ScratchBounds): void {
    const old = this._storageBounds
    if (old === undefined) return
    this._storageBounds = old ? {
      minX: Math.min(old.minX, bounds.minX), minY: Math.min(old.minY, bounds.minY),
      maxX: Math.max(old.maxX, bounds.maxX), maxY: Math.max(old.maxY, bounds.maxY),
    } : { ...bounds }
  }
  private _tiles = new Map<AccumulationBuffer, RibbonTileScratch>()
  private readonly pool: RibbonScratchPool
  /** (#536, §17.19) Whether tiles carry inkColor — watercolor only. */
  private readonly needsColor: boolean
  /** (#536, §17.20) Every paint laid into this wash, as colour keys. While it
   *  is one paint, the colour record is the deposit times one absorption and
   *  the diffusion need not carry it — see _diffuseWash. */
  readonly paints = new Set<string>()
  /** (#536, §17.21) What each dab of the batch just painted left standing on
   *  the sheet (watercolorStandingWater) — the ribbon build writes it, and
   *  whoever feeds the live wetness field reads it, so the field and the
   *  wash's coverage .b are fed one number. Cleared per batch; the keys are
   *  the batch's own dab objects. */
  readonly standing = new Map<Dab, number>()
  /** (#536, §17.22) Live batches no longer composite one by one: each adds
   *  its rect here, and the engine composites the union once per displayed
   *  frame (_flushLiveComposite). Keyed by tile buffer. */
  readonly pendingComposite = new Map<AccumulationBuffer, { tile: PaintTarget; bounds: { minX: number; minY: number; maxX: number; maxY: number } }>()
  private readonly needsInk: boolean
  /** (#468 v3) How much of the brush's load this gesture has spent so far,
   *  measured in brush radii of travel (ADR 011 §3.8).
   *
   *  Lives on the scratch rather than on the engine because that is the one
   *  object all three paths already share for the length of exactly one
   *  gesture: a live stroke's batches, a one-shot replay's single call, and a
   *  chunked replay's several operations. Put it on the engine and replay would
   *  either carry it between unrelated strokes or reset it at every chunk
   *  boundary — and a seam in the depletion is a visible band across the mark. */
  private _waterUsed = 0
  /** (#536, ADR 011 §17.11) Whether deposit has been laid since the wash's
   *  pigment was last diffused. The diffusion is the one pass in this tool
   *  that is *not* idempotent — every run is N more steps — so it may run
   *  exactly once per operation, on every path alike: a live chunk flush, the
   *  pen-up, a replayed chunk, a peer's operation. This flag is what makes
   *  that true whichever path calls _finishRibbonStroke and however often. */
  diffusePending = false
  /** (#536) The same clock for pigment, and the reason it is a second number
   *  rather than the same one is the brush drinking from wet paper.
   *
   *  Picking up water rewinds the water clock (watercolorWaterClock). Pigment
   *  must not come back with it: dragging a brush through a puddle of clean
   *  water does not reload it with paint, it dilutes what is left. So travel
   *  advances both, and only water is ever given back.
   *
   *  On dry paper the two are the same number to the last bit, which is what
   *  keeps every stroke that never meets water behaving exactly as it did. */
  private _pigmentUsed = 0

  /** (#468 v6) The composite's scalar uniforms, fixed for the whole gesture.
   *
   *  They cannot be per batch. The composite is a *recomputation* over a whole
   *  rect, so whichever batch wrote a pixel last decides its scalars — and with
   *  per-batch values that showed up immediately as rectangular tone blocks
   *  along a live stroke, one per pointer event, which is precisely what
   *  "штрих постоянно странно меняется" was.
   *
   *  Derived from the gesture's *first* dab, which is the one thing a live
   *  stroke and a replay of it are guaranteed to agree on: live sees it as the
   *  first dab of its first batch, a one-shot replay as the first dab of the
   *  only batch. Anything averaged over a batch would differ between the two. */
  private _composite: {
    spreadPx: number; inkSmoothPx: number; water: number; migratePx: number; bristleRadiusPx: number
    /** (#468 v10) Where the noise fields are anchored.
     *
     *  A constant of the gesture, and that is a bug fix rather than tidiness.
     *  It used to be *this batch's* first dab, so the whole texture shifted by
     *  a few pixels on every pointer event — the mark's grain visibly crawled
     *  backwards under the pen as it was drawn, and then landed somewhere else
     *  again at pen-up, because the final pass anchored on the gesture's first
     *  dab instead. On a long straight stroke the same shifting showed up as a
     *  row of discs at the batch pitch. */
    fieldSeed: [number, number]
  } | null = null

  compositeScalars(make: () => { spreadPx: number; inkSmoothPx: number; water: number; migratePx: number; fieldSeed: [number, number]; bristleRadiusPx: number }): { spreadPx: number; inkSmoothPx: number; water: number; migratePx: number; fieldSeed: [number, number]; bristleRadiusPx: number } {
    if (!this._composite) this._composite = make()
    return this._composite
  }

  /** (#468 v6) The gesture's dab spacing, cached the first time two consecutive
   *  dabs are actually available.
   *
   *  Measured rather than derived, because what it has to match is
   *  DabSystem's `baseSize * spacingFactor` — and `baseSize` is the tool's
   *  *nominal* size, which no operation records: dabs carry their post-pressure,
   *  post-taper sizes instead. The distance between the stroke's own first two
   *  dabs is that spacing, and it is the same pair of dabs whether they arrive
   *  in one replayed batch or across two live ones (the second case reaches
   *  them through prevDab), so both paths measure the identical number.
   *
   *  Zero until a pair exists — a first batch of exactly one dab covers a few
   *  px at the stroke's start, and the next batch's padded rect recomposites it
   *  anyway. */
  private _dabSpacing = 0
  /** (#468 v6) Everything the gesture's final recomposite needs, plus the union
   *  of every batch's bounds.
   *
   *  It exists because reasoning about whether the incremental per-batch
   *  composites are *sufficient* turned out to be a trap: three plausible
   *  arguments that they were, and a measured 26% of the mark still differing
   *  between a live stroke and a replay of it. So the last thing a gesture does
   *  is now exactly what a replay does — one composite over the whole mark with
   *  the finished buffers — and the two agree by construction rather than by
   *  argument.
   *
   *  This is not the old settle pass. That one *introduced* terms the live
   *  batches had switched off, and re-read scalars from the first batch, which
   *  is why the mark jumped at pen-up. Every scalar here is already a constant
   *  of the gesture, so the final pass recomputes the same values the batches
   *  did — it only fixes pixels that were composited before all their ink had
   *  arrived. */
  private _finish: {
    target: ILayerBuffer; preset: PencilPreset; profile: RibbonProfile
    color: [number, number, number]; opacity: number
    bounds: { minX: number; minY: number; maxX: number; maxY: number }
    /** Bounds of the new stamp inside the whole puddle being settled. */
    stampSourceBounds?: { minX: number; minY: number; maxX: number; maxY: number }
    fieldSeed: [number, number]
    /** (#536, §17.23) The recorded wetness of the paper where this operation
     *  LANDED — its first dab's digit — so the settle can tell a drop into a
     *  damp wash (a bloom) from one into a wet or a dry one. The first dab,
     *  as everything else the gesture decides once (see _paintRibbonDabs):
     *  it is the one sample a live stroke and its replay are sure to share,
     *  and the profile after it is strided and trimmed. */
    landedWet: number
    /** (#536, §17.25) The wettest paper the operation ran over (wetPeak):
     *  whether its water joined a puddle already there. */
    wetPeak: number
    /** (#536, §17.23) The widest dab radius of the operation, px. */
    radiusPx: number
    /** (#536, §17.37) How long the brush stood on landing, ms. */
    dwellMs: number
  } | null = null

  /** (#536, §17.42) What the group tide needs when the wash dries as one
   *  component (watercolorDryWash): the composite's constants from the LAST
   *  settled operation, the widest radius and the wettest standing level
   *  of any, and the union of every settle's bounds. Set by the settle. */
  dryCtx: {
    target: ILayerBuffer; preset: PencilPreset; profile: RibbonProfile
    color: [number, number, number]; opacity: number; fieldSeed: [number, number]
    bounds: { minX: number; minY: number; maxX: number; maxY: number }
    radiusPx: number; standing: number
  } | null = null

  noteFinish(ctx: NonNullable<RibbonStrokeScratch['_finish']>): void {
    this.noteStorageBounds(ctx.bounds)
    const prev = this._finish
    if (!prev) { this._finish = ctx; return }
    prev.dwellMs = Math.max(prev.dwellMs, ctx.dwellMs)
    prev.bounds = {
      minX: Math.min(prev.bounds.minX, ctx.bounds.minX),
      minY: Math.min(prev.bounds.minY, ctx.bounds.minY),
      maxX: Math.max(prev.bounds.maxX, ctx.bounds.maxX),
      maxY: Math.max(prev.bounds.maxY, ctx.bounds.maxY),
    }
    prev.radiusPx = Math.max(prev.radiusPx, ctx.radiusPx)
    // A stroke can enter a puddle after its first live batch. Retain the
    // wettest landing across every batch, just as a single-batch replay does.
    prev.wetPeak = Math.max(prev.wetPeak, ctx.wetPeak)
  }

  get finishContext(): RibbonStrokeScratch['_finish'] {
    return this._finish
  }

  /** CPU-only request metadata; no material texture or live input clock is rewound.
   * A deferred prepare must consume this owned copy rather than a newer film's lists. */
  captureFinishMetadata(): RibbonFinishMetadata {
    const dry = this.dryCtx
    const finish = this.finishContext
    return {
      gesture: this.gesture,
      paints: new Set(this.paints),
      brushTravel: this.brushTravel.map(d => ({ ...d })),
      wetContacts: this.wetContacts.map(d => ({ ...d })),
      foreignSources: this.foreignSources?.map(source => ({
        gesture: source.gesture,
        footprints: source.footprints.map(d => ({ ...d })),
        chunks: source.chunks?.map(chunk => ({ ...chunk,
          color: [...chunk.color], seed: [...chunk.seed], dabs: chunk.dabs.map(d => ({ ...d })),
        })),
      })) ?? null,
      dryCtx: dry ? { ...structuredClone({ ...dry, target: undefined }), target: dry.target } : null,
      finish: finish ? { ...structuredClone({ ...finish, target: undefined }), target: finish.target } : null,
    }
  }

  /** Detach the canonical boundary without advancing or restoring input clocks.
   * dryCtx is deliberately not a canonical baseline: the FIFO folds it only
   * after the preceding finish has landed. */
  captureCanonicalFinish(): RibbonCanonicalFinish | null {
    if (!this._finish?.profile.normalizeDeposit) return null
    const metadata = this.captureFinishMetadata()
    const diffusePending = this.diffusePending
    this.diffusePending = false
    const composite = this._composite ?? {
      spreadPx: 0, inkSmoothPx: 0, water: 0, migratePx: 0,
      fieldSeed: [0, 0] as [number, number], bristleRadiusPx: 0,
    }
    return { ...metadata, diffusePending,
      composite: { ...composite, fieldSeed: [...composite.fieldSeed] },
      spacing: this._dabSpacing, direction: [...this._dir],
    }
  }

  /** The scratch this tile already has, or null — deliberately not getOrCreate:
   *  a tile inside the gesture's bounding box that its dabs never reached has
   *  nothing to recomposite, and snapshotting one would spend three pooled
   *  buffers writing it back unchanged. */
  peek(tile: AccumulationBuffer): RibbonTileScratch | null {
    return this._tiles.get(tile) ?? null
  }

  /** (#579) The digital watercolor's wet-edge reach, fixed by the gesture's
   *  first dab — the same "first dab is what live and replay agree on" rule
   *  as the spacing below. A per-batch value would draw a rim of a different
   *  width across every batch boundary. */
  private _brushEdgePx = 0

  noteBrushEdgePx(px: number): number {
    if (this._brushEdgePx === 0 && px > 0) this._brushEdgePx = px
    return this._brushEdgePx
  }

  noteDabSpacing(gap: number): number {
    if (this._dabSpacing === 0 && gap > 0.01) this._dabSpacing = gap
    return this._dabSpacing
  }

  /** (#468 v8) The gesture's opening direction, cached the first time a real
   *  segment exists. Same first-two-dabs rule the spacing follows, and for the
   *  same reason: it is the one measurement a live stroke and a replay of it
   *  are guaranteed to agree on. */
  private _dir: [number, number] = [1, 0]
  private _dirSet = false

  noteDirection(dx: number, dy: number): [number, number] {
    if (!this._dirSet) {
      const len = Math.hypot(dx, dy)
      if (len > 0.01) { this._dir = [dx / len, dy / len]; this._dirSet = true }
    }
    return this._dir
  }

  get waterUsed(): number {
    return this._waterUsed
  }

  get pigmentUsed(): number {
    return this._pigmentUsed
  }

  advanceWater(water: number, pigment: number): void {
    this._waterUsed = water
    this._pigmentUsed = pigment
  }

  /** (#468 v7) A new stroke joins this wash. Only the brush's own load resets —
   *  lifting the brush and putting it back down means a freshly charged brush,
   *  but the paint already on the paper is still there and still wet.
   *
   *  Everything else deliberately survives: the frozen pre-wash content, the
   *  accumulated coverage and deposit, the noise field's seed and the composite
   *  scalars. That is what makes a second band laid beside the first merge with
   *  it instead of arriving as another mark on top — the two share one
   *  silhouette, so there is no boundary between them to draw, and only the
   *  outer perimeter of the whole wash gets a tideline. */
  /** (§17.28) The last dab that deposited — the anchor the travel quantum
   *  measures from (watercolorTravelQuantum). Per gesture. */
  lastKept: Dab | undefined = undefined
  /** (§17.28) Counts the gestures of this wash; the film buffers of a tile
   *  are refreshed when a batch arrives from a gesture they were not made for. */
  gesture = 0
  /** Opt-in deferred source execution: null keeps the existing immediate owner. */
  private _materialGesture: number | null = null
  get materialGesture(): number { return this._materialGesture ?? this.gesture }
  activateMaterialFilm(gesture: number): void {
    if (!Number.isInteger(gesture) || gesture < 0 || gesture > this.gesture || (this._materialGesture !== null && gesture < this._materialGesture)) {
      throw new Error('Watercolor material film is outside chronological input order')
    }
    this._materialGesture = gesture
  }
  /** (#536, §17.37) The gesture's landing: where the nib came down and its
   *  radius there, and how long it stood within WC_DWELL_RADIUS of it before
   *  moving on (the dabs' own clock, Dab.t). Frozen once a dab leaves. Per
   *  gesture, and a pure function of the operation's dabs, so a replay
   *  counts the same dwell to the millisecond. */
  landing: { x: number; y: number; r: number; t: number } | null = null
  dwellMs = 0
  dwellDone = false
  /** (#680, §17.74) The gesture's recent kept dabs (oldest first, at most
   *  WC_TRAIL_LEN), the dwell at every dab is read back over; and the brush's
   *  surplus the slowdowns left - pigment and water - with the pigment clock
   *  it was last carried to. Per gesture, a pure function of its dabs. */
  turnOffset: [number, number] = [0, 0]
  turnDirection: [number, number] | null = null
  brushTravel: BrushTravel[] = []
  foreignSources: WaterSource[] | null = null
  foreignImportedGestures = new Set<string>()
  wetContacts: WaterFootprint[] = []
  trail: WcTrailDab[] = []
  /** (#680) The pen's smoothed speed (px/ms) and its recent peak. */
  speed = 0
  speedPeak = 0
  speedAt = -1
  speedTravel = 0
  brakePigment = 0
  surplusPigment = 0
  surplusWater = 0
  surplusAt = 0
  /** (#536, §17.43) Ends the gesture's FILM without ending the gesture: the
   *  next batch starts a fresh film over the wash as the settle just left
   *  it. Called at a chunk boundary, live and on replay alike, right after
   *  the chunk's settle has landed — the film's base is refreshed from
   *  inkLoad on the next batch (filmBuffers), so the settled chunk is what
   *  the rest of the stroke paints over. Without this the next batch rebuilt
   *  inkLoad as the PRE-gesture base plus the whole film and threw the
   *  chunk's settle away — live only sometimes, by frame timing, so a long
   *  stroke came back different after a reload. */
  newFilm(): void {
    this.brushTravel = []
    this.gesture++
  }

  /** (#536, §17.43) Gives the film buffers back once a settle has landed:
   *  four tile-sized textures per tile that are only read between the first
   *  batch of a gesture and its settle, and were held for the life of the
   *  wash - with the replay cache's four washes that was 384 MB of scratch
   *  on a two-tile layer, and the rebuild behind an undo on top of it. The
   *  next gesture (or chunk) acquires them again from the pool. */
  releaseFilm(gesture = this.materialGesture): void {
    for (const entry of this._tiles.values()) if (entry.coverageFilmGesture === gesture) {
      if (entry.coverageFilm) this.pool.release(entry.coverageFilm)
      entry.coverageFilm = undefined; entry.coverageFilmGesture = undefined
    }
    for (const entry of this._tiles.values()) {
      if (entry.solventGesture === gesture) {
        for (const b of [entry.strokeSolvent, entry.solventBase]) if (b) this.pool.release(b)
        entry.strokeSolvent = null; entry.solventBase = null; entry.solventGesture = -1
      }
      // Only the film the landed settle consumed: a chunk's settle lands
      // while the next chunk's film is being painted.
      if (entry.filmGesture !== gesture) continue
      for (const b of [entry.strokeInk, entry.inkBase, entry.strokeColor, entry.colorBase]) if (b) this.pool.release(b)
      entry.strokeInk = null; entry.inkBase = null; entry.strokeColor = null; entry.colorBase = null
      entry.filmGesture = -1
    }
  }

  beginStroke(): void {
    assertParticle212Unlocked(this)
    noteParticle212PartialMutation(this)
    this.lastKept = undefined
    this.gesture++
    this.turnOffset = [0, 0]
    this.turnDirection = null
    this.landing = null
    this.dwellMs = 0
    this.dwellDone = false
    this.trail = []
    this.speed = 0
    this.speedPeak = 0
    this.speedAt = -1
    this.speedTravel = 0
    this.brushTravel = []
    this.foreignSources = null
    this.wetContacts = []
    this.brakePigment = 0
    this.surplusPigment = 0
    this.surplusWater = 0
    this.surplusAt = 0
    this._waterUsed = 0
    // (#536) Including everything the brush drank from the paper last stroke.
    // The exchange is intra-stroke by decision — see watercolorWaterClock's own
    // note on why the brush is not allowed hidden state that outlives a mark.
    this._pigmentUsed = 0
    // (#536, §17.23) The finish context is the GESTURE's: its bounds, its
    // landing wetness, its radius. It used to outlive the stroke, so every
    // pen-up of a wash recomposited the union of every stroke so far and
    // read the first stroke's landing for the bloom of the last.
    this._finish = null
  }

  /** `needsInk` false skips the third buffer entirely (#454): a covering,
   *  source-over ink has no per-pixel pigment quantity for the composite to
   *  read, so allocating and clearing one per tile would be a buffer and two
   *  draw calls spent on a value nothing samples. See RibbonProfile.ink. */
  constructor(pool: RibbonScratchPool, needsInk = true, needsColor = false) {
    particle212PartialEpochs.set(this,{version:0n,active:0})
    this.pool = pool
    this.needsInk = needsInk
    this.needsColor = needsColor
  }

  /** Keyed by the tile's own AccumulationBuffer identity — stable across
   *  repeated resolveForPaint calls for the same resident tile (see
   *  TiledLayerBuffer.getOrCreateTile), so no tile-coordinate bookkeeping is
   *  needed here. 'nearest' filtering: all three buffers are always sampled
   *  1:1 (same size and pixel alignment as the tile they mirror — see
   *  DAB_FRAG's own u_original/u_strokeCoverage/u_inkLoad comment), so
   *  'linear' would buy nothing and 'nearest' keeps this deterministic
   *  across GPU vendors, same reasoning every other scratch-texture pool in
   *  this file already follows (paper grain's own hard-won lesson — see
   *  .claude/rules.md).
   *
   *  v1 accepted gap: if this tile gets evicted (TiledLayerBuffer's memory
   *  budget) mid-stroke and later recovered as a *new* AccumulationBuffer
   *  instance, this map won't recognize it as the same tile and will
   *  silently re-snapshot — a fresh (still correct, just not maximally
   *  "original") base rather than a crash or a wrong result. Not worth
   *  guarding against for v1: a single marker gesture spans very few tiles,
   *  nowhere near what it'd take to force an eviction on its own. */
  /** Snapshot the deposit before a new gesture adds pigment. */
  captureMaterialBase(entry: RibbonTileScratch, width: number, height: number): void {
    if (!entry.inkLoad || entry.filmGesture === this.materialGesture) return
    entry.inkBase ??= this.pool.acquire(width, height)
    entry.inkLoad.copyTo(entry.inkBase)
    if (entry.inkColor) {
      entry.colorBase ??= this.pool.acquire(width, height)
      entry.inkColor.copyTo(entry.colorBase)
    }
    entry.filmGesture = this.materialGesture
  }

  /** (§17.28) The gesture's film buffers for a tile, made or refreshed for
   *  the current gesture: the base is the deposit as it stands now, the film
   *  starts empty. */
  filmBuffers(tile: AccumulationBuffer): { strokeInk: AccumulationBuffer; inkBase: AccumulationBuffer; strokeColor: AccumulationBuffer | null; colorBase: AccumulationBuffer | null } | null {
    const entry = this.getOrCreate(tile)
    if (!entry.inkLoad) return null
    if (entry.filmGesture !== this.materialGesture) {
      entry.strokeInk ??= this.pool.acquire(tile.width, tile.height)
      entry.strokeInk.clear()
      if (entry.inkColor) {
        entry.strokeColor ??= this.pool.acquire(tile.width, tile.height)
        entry.strokeColor.clear()
      }
      this.captureMaterialBase(entry, tile.width, tile.height)
    }
    return { strokeInk: entry.strokeInk!, inkBase: entry.inkBase!, strokeColor: entry.strokeColor, colorBase: entry.colorBase }
  }

  /** Read-only iteration; the scratch retains ownership of these buffers. */
  tileEntries(): IterableIterator<[AccumulationBuffer, RibbonTileScratch]> { return this._tiles.entries() }

  getOrCreate(tile: AccumulationBuffer, initialPixels = tile): RibbonTileScratch {
    assertParticle212Unlocked(this)
    noteParticle212PartialMutation(this)
    let entry = this._tiles.get(tile)
    if (!entry) {
      // (#385) From the pool, and every one of them is fully written before it
      // is read — copyTo overwrites `original` outright, the others are
      // cleared — so a reused buffer carries nothing of whatever gesture had
      // it last.
      const acquired: AccumulationBuffer[] = []
      const acquire = (): AccumulationBuffer => {
        const buffer = this.pool.acquire(tile.width, tile.height)
        acquired.push(buffer)
        return buffer
      }
      try {
        const original = acquire()
        initialPixels.copyTo(original)
        const coverage = acquire()
        coverage.clear()
        let inkLoad: AccumulationBuffer | null = null
        let inkColor: AccumulationBuffer | null = null
        if (this.needsInk) {
          inkLoad = acquire()
          inkLoad.clear()
          if (this.needsColor) {
            inkColor = acquire()
            inkColor.clear()
          }
        }
        entry = { original, coverage, inkLoad, inkSettled: null, inkColor, colorSettled: null, strokeInk: null, inkBase: null, strokeColor: null, colorBase: null, filmGesture: -1, inkDry: null, colorDry: null }
        this._tiles.set(tile, entry)
      } catch (error) {
        // Nothing was published. Attempt every release independently; a
        // cleanup failure must not hide the original (including undefined).
        for (let i = acquired.length - 1; i >= 0; i--) {
          try { this.pool.release(acquired[i]) } catch { /* Preserve primary. */ }
        }
        throw error
      }
    }
    return entry
  }

  /** V2 brush opacity ceiling, pooled and captured by the existing inkLoad snapshot slot. */
  brushCeiling(tile: AccumulationBuffer): AccumulationBuffer {
    const entry = this.getOrCreate(tile)
    if (!entry.inkLoad) {
      const ceiling = this.pool.acquire(tile.width, tile.height)
      try { ceiling.clear() }
      catch (error) {
        try { this.pool.release(ceiling) } catch { /* Preserve primary. */ }
        throw error
      }
      entry.inkLoad = ceiling
    }
    return entry.inkLoad
  }

  /** Reversible brush tail preview. Main coverage remains the committed prefix. */
  brushPreview(tile: AccumulationBuffer): { coverage: AccumulationBuffer; ceiling: AccumulationBuffer } {
    const entry = this.getOrCreate(tile)
    if (!entry.inkSettled) entry.inkSettled = this.pool.acquire(tile.width, tile.height)
    if (!entry.colorSettled) entry.colorSettled = this.pool.acquire(tile.width, tile.height)
    return { coverage: entry.inkSettled, ceiling: entry.colorSettled }
  }

  /** Slow WebGL1 fallback when EXT_blend_minmax is unavailable. */
  brushCeilingCopy(tile: AccumulationBuffer): AccumulationBuffer {
    const entry = this.getOrCreate(tile)
    if (!entry.inkColor) entry.inkColor = this.pool.acquire(tile.width, tile.height)
    return entry.inkColor
  }

  getOrCreateSolventLoad(tile: AccumulationBuffer): AccumulationBuffer {
    const entry = this.getOrCreate(tile)
    if (!entry.solventLoad) {
      entry.solventLoad = this.pool.acquire(tile.width, tile.height)
      entry.solventLoad.clear()
    }
    return entry.solventLoad
  }

  /** Bounded diagnostic solvent state: one loaded-contact film is V=1;
   * RGBA8 stores V/4. MAX within the gesture, additive/capped between films. */
  solventFilm(tile: AccumulationBuffer): { load: AccumulationBuffer; base: AccumulationBuffer; film: AccumulationBuffer } {
    const entry = this.getOrCreate(tile)
    const load = this.getOrCreateSolventLoad(tile)
    if (entry.solventGesture !== this.materialGesture) {
      entry.strokeSolvent ??= this.pool.acquire(tile.width, tile.height)
      entry.solventBase ??= this.pool.acquire(tile.width, tile.height)
      entry.strokeSolvent.clear(); load.copyTo(entry.solventBase)
      entry.solventGesture = this.materialGesture
    }
    return { load, base: entry.solventBase!, film: entry.strokeSolvent! }
  }

  /** Ends this gesture's use of its buffers. Named as it always was, and it
   *  still means "this scratch is finished with" — what changed (#385) is that
   *  the buffers go back to the pool instead of to the driver. */
  destroy(): void {
    assertParticle212Unlocked(this)
    noteParticle212PartialMutation(this)
    if(this._brushSecondary){this._brushSecondary.scratch.destroy();for(const buffer of this._brushSecondary.tiles.values())this.pool.release(buffer);this._brushSecondary=undefined}
    this.stampWatercolor = undefined
    this.brushNative?.destroy();this.brushNative=undefined
    const canonicalSource=this.canonicalSource;this.canonicalSource=undefined
    const filterState=this.filterSmudge147State;this.filterSmudge147State=undefined
    let sourceFailed=false,sourceFailure:unknown
    try{filterState?.release()}catch(error){sourceFailed=true;sourceFailure=error}
    try{canonicalSource?.release()}catch(error){if(!sourceFailed){sourceFailed=true;sourceFailure=error}}
    this.autoGeneratorSignature = undefined
    this.brushBehavior = undefined
    this.generatorRandom264 = undefined
    this._materialGesture = null
    this._storageBounds = null
    this._waterUsed = 0
    this._pigmentUsed = 0
    this.diffusePending = false
    this.pendingComposite.clear()
    this._composite = null
    this._dabSpacing = 0
    this._brushEdgePx = 0
    this._dirSet = false
    this._dir = [1, 0]
    this._finish = null
    this.releaseRunningCoverage()
    for (const { original, coverage, inkLoad, inkSettled, inkColor, colorSettled, strokeInk, inkBase, strokeColor, colorBase, inkDry, colorDry, solventLoad, solventBase, strokeSolvent, foreignSolventLoad } of this._tiles.values()) {
      for (const b of [strokeInk, inkBase, strokeColor, colorBase, inkDry, colorDry, solventLoad, solventBase, strokeSolvent, foreignSolventLoad]) if (b) this.pool.release(b)
      this.pool.release(original); this.pool.release(coverage)
      if (inkLoad) this.pool.release(inkLoad)
      if (inkSettled) this.pool.release(inkSettled)
      if (inkColor) this.pool.release(inkColor)
      if (colorSettled) this.pool.release(colorSettled)
    }
    this._tiles.clear()
    if(sourceFailed)throw sourceFailure
  }

  /** Context loss: the GL objects are already dead, so neither release nor
   *  destroy is meaningful — just let go of them. */
  forget(): void {
    assertParticle212Unlocked(this)
    noteParticle212PartialMutation(this)
    this._brushSecondary?.scratch.forget()
    this._brushSecondary=undefined
    this.stampWatercolor = undefined
    this.brushNative?.destroy();this.brushNative=undefined
    const canonicalSource=this.canonicalSource;this.canonicalSource=undefined
    const filterState=this.filterSmudge147State;this.filterSmudge147State=undefined
    let sourceFailed=false,sourceFailure:unknown
    try{filterState?.release()}catch(error){sourceFailed=true;sourceFailure=error}
    try{canonicalSource?.release()}catch(error){if(!sourceFailed){sourceFailed=true;sourceFailure=error}}
    this.autoGeneratorSignature = undefined
    this.brushBehavior = undefined
    this.generatorRandom264 = undefined
    this._materialGesture = null
    this.trackRunningSource = false
    this.runningSourceCommands = []
    this._tiles.clear()
    this.pendingComposite.clear()
    if(sourceFailed)throw sourceFailure
  }

  /** (#536, §17.22) Whether this scratch still holds its tiles — false once
   *  destroyed or forgotten, which is how a settle in flight learns that the
   *  wash it was settling is gone. */
  get live(): boolean {
    return this._tiles.size > 0
  }

  /** (#536, §17.56) The wash as the next operation of it will find it, at an
   *  operation boundary: every texture that outlives a gesture's film, copied
   *  into buffers of its own (the checkpoint keeps them; this scratch goes on
   *  being painted), and every number the next operation reads. The film is
   *  not taken — at a boundary it is released or about to be refreshed for a
   *  new gesture (filmBuffers), so the restored tile starts without one.
   *  `originOf` names each tile by its place on the sheet: the replay that
   *  restores this paints into another buffer. */
  snapshot(gl: WebGLRenderingContext, originOf: (tile: AccumulationBuffer) => { originX: number; originY: number } | null): ScratchSnapshot | null {
    // Secondary live coverage is not part of the watercolor snapshot format.
    // Rebuild from operations rather than publishing an incomplete checkpoint.
    if (this._brushSecondary||this.filterSmudge147State) return null
    if (this._materialGesture !== null && this._materialGesture !== this.gesture) return null
    if ([...this._tiles.values()].some(entry => entry.coverageFilm)) return null
    const tiles: ScratchSnapshot['tiles'] = []
    for (const [tile, entry] of this._tiles) {
      const at = originOf(tile)
      if (!at) return null
      const bufs: ScratchSnapshot['tiles'][number]['bufs'] = {}
      for (const k of SNAPSHOT_TILE_BUFFERS) {
        const b = entry[k]
        if (!b) continue
        const copy = new AccumulationBuffer(gl, b.width, b.height, 'nearest')
        b.copyTo(copy)
        bufs[k] = copy
      }
      tiles.push({ ...at, width: tile.width, height: tile.height, bufs })
    }
    return { ...this._scalars(), tiles }
  }

  /** Every number the next operation of this wash reads - see snapshot. */
  private _scalars(): ScratchScalars {
    return {
      canonicalSource:this.canonicalSource?.retain(),
      autoGeneratorSignature: this.autoGeneratorSignature,
      brushBehavior: this.brushBehavior ? structuredClone(this.brushBehavior) : undefined,
      generatorRandom264: this.generatorRandom264 ? structuredClone(this.generatorRandom264) : undefined,
      needsInk: this.needsInk, needsColor: this.needsColor,
      storageBounds: this._storageBounds ? { ...this._storageBounds } : this._storageBounds,
      paints: [...this.paints], waterUsed: this._waterUsed, pigmentUsed: this._pigmentUsed,
      composite: this._composite ? { ...this._composite, fieldSeed: [...this._composite.fieldSeed] } : null,
      dabSpacing: this._dabSpacing, brushEdgePx: this._brushEdgePx, dir: [...this._dir], dirSet: this._dirSet,
      finish: this._finish ? { ...this._finish, bounds: { ...this._finish.bounds }, fieldSeed: [...this._finish.fieldSeed] } : null,
      dryCtx: this.dryCtx ? { ...this.dryCtx, bounds: { ...this.dryCtx.bounds }, fieldSeed: [...this.dryCtx.fieldSeed] } : null,
      lastKept: this.lastKept ? { ...this.lastKept } : undefined, gesture: this.gesture,
      landing: this.landing ? { ...this.landing } : null, dwellMs: this.dwellMs, dwellDone: this.dwellDone,
      turnOffset: [...this.turnOffset], turnDirection: this.turnDirection ? [...this.turnDirection] : null, brushTravel: this.brushTravel.map(d => ({ ...d })), foreignSources: this.foreignSources, foreignImportedGestures: [...this.foreignImportedGestures], wetContacts: this.wetContacts.map(d => ({ ...d })),
      trail: this.trail.map(d => ({ ...d })), speed: this.speed, speedPeak: this.speedPeak, speedAt: this.speedAt, speedTravel: this.speedTravel, brakePigment: this.brakePigment, surplusPigment: this.surplusPigment, surplusWater: this.surplusWater, surplusAt: this.surplusAt,
    }
  }

  private _applyScalars(snap: ScratchScalars, target: ILayerBuffer): void {
    this.canonicalSource?.release();this.canonicalSource=snap.canonicalSource?.retain()
    this.autoGeneratorSignature = snap.autoGeneratorSignature
    this.brushBehavior = snap.brushBehavior ? structuredClone(snap.brushBehavior) : undefined
    this.generatorRandom264 = snap.generatorRandom264 ? structuredClone(snap.generatorRandom264) : undefined
    this._materialGesture = null
    this.pigmentInputsKnownZero = false

    this._storageBounds = snap.storageBounds ? { ...snap.storageBounds } : snap.storageBounds
    for (const p of snap.paints) this.paints.add(p)
    this._waterUsed = snap.waterUsed
    this._pigmentUsed = snap.pigmentUsed
    this._composite = snap.composite ? { ...snap.composite, fieldSeed: [...snap.composite.fieldSeed] } : null
    this._dabSpacing = snap.dabSpacing
    this._brushEdgePx = snap.brushEdgePx
    this._dir = [snap.dir[0], snap.dir[1]]
    this._dirSet = snap.dirSet
    this._finish = snap.finish ? { ...snap.finish, target, bounds: { ...snap.finish.bounds }, fieldSeed: [...snap.finish.fieldSeed] } : null
    this.dryCtx = snap.dryCtx ? { ...snap.dryCtx, target, bounds: { ...snap.dryCtx.bounds }, fieldSeed: [...snap.dryCtx.fieldSeed] } : null
    this.lastKept = snap.lastKept ? { ...snap.lastKept } : undefined
    this.gesture = snap.gesture
    this.landing = snap.landing ? { ...snap.landing } : null
    this.dwellMs = snap.dwellMs
    this.dwellDone = snap.dwellDone
    this.turnOffset = [...snap.turnOffset]
    this.turnDirection = snap.turnDirection ? [...snap.turnDirection] : null
    this.brushTravel = snap.brushTravel.map(d => ({ ...d }))
    this.foreignSources = snap.foreignSources
    this.foreignImportedGestures = new Set(snap.foreignImportedGestures ?? [])
    this.wetContacts = snap.wetContacts.map(d => ({ ...d }))
    this.trail = snap.trail.map(d => ({ ...d }))
    this.speed = snap.speed
    this.speedPeak = snap.speedPeak
    this.speedAt = snap.speedAt
    this.speedTravel = snap.speedTravel
    this.brakePigment = snap.brakePigment
    this.surplusPigment = snap.surplusPigment
    this.surplusWater = snap.surplusWater
    this.surplusAt = snap.surplusAt
  }

  /** #702: park a resting wash in compact GPU buffers. CPU readback waits
   * for the whole context's queue, even for 1x1, so it cannot be a background
   * memory operation. Keep original whole: a continuation may enter a new
   * area whose pre-wash picture must still be the same. Other buffers start
   * clear and only receive writes inside storageBounds. GPU sub-rect copies
   * preserve every byte; unpark clears the missing exterior. */
  spill(originOf: (tile: AccumulationBuffer) => { originX: number; originY: number } | null): SpilledScratch | null {
    // Secondary live coverage is not part of the watercolor snapshot format.
    // Rebuild from operations rather than publishing an incomplete checkpoint.
    if (this._brushSecondary||this.filterSmudge147State) return null
    if (this._materialGesture !== null && this._materialGesture !== this.gesture) return null
    const work = this.spillWork(originOf)
    let r = work.next()
    while (!r.done) r = work.next()
    return r.value
  }

  *spillWork(originOf: (tile: AccumulationBuffer) => { originX: number; originY: number } | null): Generator<void, SpilledScratch | null, void> {
    if(this._brushSecondary)return null // Mask coverage needs replay; it is not represented by SpilledScratch.
    if(this.filterSmudge147State)return null // Mutable T requires full BEGIN replay, never shared/spilled.
    if (this.diffusePending || this.pendingComposite.size) return null
    const tiles: SpilledScratch['tiles'] = []
    const owned = new Set<AccumulationBuffer>(), moved = new Set<AccumulationBuffer>()
    // Atlases can be referenced by several parked fields, but have one lease.
    const atlasLeases = new RibbonScratchLeaseSet()
    const atlases = new Set<AccumulationBuffer>()
    let bytes = 0, committed = false
    let canonicalSource:CanonicalBeginSource|undefined
    const takeBuffer = (b: AccumulationBuffer): void => { owned.delete(b) }
    const releaseBuffer = (b: AccumulationBuffer): void => {
      if (!owned.has(b)) return
      if (atlases.has(b)) { atlasLeases.release(b); atlases.delete(b) } else this.pool.release(b)
      owned.delete(b)
    }
    const dispose = (): void => { const source=canonicalSource;canonicalSource=undefined;try{source?.release()}finally{for (const b of owned) releaseBuffer(b)} }
    try {
      for (const [tile, entry] of this._tiles) {
        if (entry.coverageFilm || entry.strokeInk || entry.inkBase || entry.strokeColor || entry.colorBase || entry.strokeSolvent || entry.solventBase) return null
        const at = originOf(tile)
        if (!at) return null
        const bufs: SpilledScratch['tiles'][number]['bufs'] = {}
        const whole = (b: AccumulationBuffer): ParkedScratchBuffer => {
          moved.add(b); bytes += b.width * b.height * 4
          return { buffer: b, glX: 0, glY: 0, srcX: 0, srcY: 0, w: b.width, h: b.height, whole: true }
        }
        bufs.original = whole(entry.original)
        const parts = SPILL_TILE_BUFFERS.filter(k => k !== 'original' && entry[k])
        const bounds = this._storageBounds
        const x0 = bounds ? Math.max(0, Math.floor(bounds.minX - at.originX)) : 0
        const y0 = bounds ? Math.max(0, Math.floor(bounds.minY - at.originY)) : 0
        const x1 = bounds ? Math.min(tile.width, Math.ceil(bounds.maxX - at.originX)) : tile.width
        const y1 = bounds ? Math.min(tile.height, Math.ceil(bounds.maxY - at.originY)) : tile.height
        const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0)
        const columns = Math.max(1, Math.floor(tile.width / w)), rows = Math.max(1, Math.floor(tile.height / h))
        const capacity = columns * rows
        const atlasCount = Math.ceil(parts.length / capacity)
        // Tile-sized atlases reuse the film's released buffers. Arbitrarily
        // sized small textures were themselves 100ms allocations on Safari.
        // When packing saves no memory, move the original buffers instead.
        if (atlasCount >= parts.length) {
          for (const k of parts) bufs[k] = whole(entry[k]!)
        } else {
          let atlas: AccumulationBuffer | undefined
          for (const [i, k] of parts.entries()) {
            if (i % capacity === 0) {
              const lease = this.pool.acquireLease(tile.width, tile.height)
              atlas = lease.buffer
              atlasLeases.add(lease); atlases.add(atlas)
              owned.add(atlas); bytes += tile.width * tile.height * 4
            }
            const srcX = (i % capacity % columns) * w, srcY = Math.floor(i % capacity / columns) * h
            const glX = Math.min(tile.width - 1, x0), glY = Math.min(tile.height - 1, Math.max(0, tile.height - y1))
            if (x1 > x0 && y1 > y0) entry[k]!.copyRegionInto(atlas!, glX, glY, srcX, srcY, w, h)
            else {
              // A present-but-empty field must remain present after restore.
              // Empty intersects are rare, so a full clear is safe and cheap.
              clearParkedBuffer(atlas!)
            }
            bufs[k] = { buffer: atlas!, glX, glY, srcX, srcY, w, h, whole: false }
            yield
          }
        }
        tiles.push({ ...at, width: tile.width, height: tile.height, bufs })
      }
      const scalars=this._scalars();canonicalSource=scalars.canonicalSource
      const result = { ...scalars, tiles, bytes, dispose, takeBuffer, releaseBuffer }
      // Ownership moves only on successful completion. Until now the active
      // scratch was untouched and cancellation can simply release its copies.
      for (const b of moved) owned.add(b)
      for (const entry of this._tiles.values()) for (const k of SPILL_TILE_BUFFERS) {
        const b = entry[k]
        if (b && !moved.has(b)) this.pool.release(b)
      }
      this._tiles.clear()
      committed = true
      return result
    } finally { if (!committed) dispose() }
  }

  /** A parked wash back in full-sized, zero-padded scratch buffers. */
  static unspill(pool: RibbonScratchPool, sp: SpilledScratch, target: ILayerBuffer): RibbonStrokeScratch | null {
    const s = new RibbonStrokeScratch(pool, sp.needsInk, sp.needsColor)
    s._applyScalars(sp, target)
    const references = new Map<AccumulationBuffer, number>()
    for (const t of sp.tiles) for (const p of Object.values(t.bufs)) if (p) {
      references.set(p.buffer, (references.get(p.buffer) ?? 0) + 1)
    }
    try {
      for (const t of sp.tiles) {
        const rect = { minX: t.originX, minY: t.originY, maxX: t.originX + t.width, maxY: t.originY + t.height }
        const tile = target.resolveForPaint(rect).find(r => r.originX === t.originX && r.originY === t.originY)?.buffer
        if (!tile) { s.destroy(); return null }
        const take = (p: ParkedScratchBuffer | undefined): AccumulationBuffer | null => {
          if (!p) return null
          if (p.whole) { sp.takeBuffer(p.buffer); return p.buffer }
          const own = pool.acquire(t.width, t.height)
          clearParkedBuffer(own)
          p.buffer.copyRegionInto(own, p.srcX, p.srcY, p.glX, p.glY, p.w, p.h)
          const left = references.get(p.buffer)! - 1
          references.set(p.buffer, left)
          // Reuse a consumed atlas for later full-sized fields rather than
          // allocating a texture while continuing the wash.
          if (left === 0) sp.releaseBuffer(p.buffer)
          return own
        }
        const original = take(t.bufs.original), coverage = take(t.bufs.coverage)
        if (!original || !coverage) { if (original) pool.release(original); if (coverage) pool.release(coverage); s.destroy(); return null }
        s._tiles.set(tile, {
          original, coverage, inkLoad: take(t.bufs.inkLoad), inkSettled: take(t.bufs.inkSettled),
          inkColor: take(t.bufs.inkColor), colorSettled: take(t.bufs.colorSettled),
          strokeInk: null, inkBase: null, strokeColor: null, colorBase: null, filmGesture: -1,
          inkDry: take(t.bufs.inkDry), colorDry: take(t.bufs.colorDry),
          solventLoad: take(t.bufs.solventLoad), foreignSolventLoad: take(t.bufs.foreignSolventLoad),
        })
      }
      return s
    } finally { sp.dispose() }
  }

  /** (#536, §17.56) A scratch as `snap` describes it, its tiles copied into
   *  pooled buffers and keyed by `target`'s own tiles at the same places. */
  static restore(pool: RibbonScratchPool, snap: ScratchSnapshot, target: ILayerBuffer): RibbonStrokeScratch {
    const s = new RibbonStrokeScratch(pool, snap.needsInk, snap.needsColor)
    s._applyScalars(snap, target)
    for (const t of snap.tiles) {
      const rect = { minX: t.originX, minY: t.originY, maxX: t.originX + t.width, maxY: t.originY + t.height }
      const tile = target.resolveForPaint(rect).find(r => r.originX === t.originX && r.originY === t.originY)?.buffer
      if (!tile) continue
      const take = (b: AccumulationBuffer | undefined): AccumulationBuffer | null => {
        if (!b) return null
        const own = pool.acquire(b.width, b.height)
        b.copyTo(own)
        return own
      }
      const original = take(t.bufs.original), coverage = take(t.bufs.coverage)
      if (!original || !coverage) continue
      s._tiles.set(tile, {
        original, coverage, inkLoad: take(t.bufs.inkLoad), inkSettled: take(t.bufs.inkSettled),
        inkColor: take(t.bufs.inkColor), colorSettled: take(t.bufs.colorSettled),
        strokeInk: null, inkBase: null, strokeColor: null, colorBase: null, filmGesture: -1,
        inkDry: null, colorDry: null,
        solventLoad: take(t.bufs.solventLoad), foreignSolventLoad: take(t.bufs.foreignSolventLoad),
      })
    }
    return s
  }
}

/** (#536, §17.56) The tile textures of a wash that outlive a gesture. Not
 *  the provisional dry picture (inkDry/colorDry): the next operation's settle
 *  lays it again before the composite reads it, and leaving it out was the
 *  same to a level on the devices and a quarter less memory (80 MB of
 *  carried washes on the iPad instead of 96). */
const SNAPSHOT_TILE_BUFFERS = ['original', 'coverage', 'inkLoad', 'inkSettled', 'inkColor', 'colorSettled', 'solventLoad', 'foreignSolventLoad'] as const

export function scratchSnapshotBytes(snap: ScratchSnapshot): number {
  let n = 0
  for (const t of snap.tiles) for (const b of Object.values(t.bufs)) if (b) n += b.width * b.height * 4
  return n
}

export function freeScratchSnapshot(snap: ScratchSnapshot): void {
  const source=snap.canonicalSource;snap.canonicalSource=undefined
  let failed=false,primary:unknown
  const attempt=(fn:()=>void)=>{try{fn()}catch(error){if(!failed){failed=true;primary=error}}}
  attempt(()=>source?.release())
  for (const t of snap.tiles) for (const b of Object.values(t.bufs)) if(b)attempt(()=>b.destroy())
  if(failed)throw primary
}

/** (#536, §17.56) Every number of a RibbonStrokeScratch the next operation
 *  of its wash reads. */
interface ScratchScalars {
  generatorRandom264?: KritaRandomSnapshot
  canonicalSource?:CanonicalBeginSource
  autoGeneratorSignature?: string
  brushBehavior?: BrushBehaviorState
  storageBounds?: ScratchBounds | null
  needsInk: boolean; needsColor: boolean
  paints: string[]; waterUsed: number; pigmentUsed: number
  composite: { spreadPx: number; inkSmoothPx: number; water: number; migratePx: number; bristleRadiusPx: number; fieldSeed: [number, number] } | null
  dabSpacing: number; brushEdgePx: number; dir: [number, number]; dirSet: boolean
  finish: Omit<NonNullable<RibbonStrokeScratch['finishContext']>, 'target'> | null
  dryCtx: Omit<NonNullable<RibbonStrokeScratch['dryCtx']>, 'target'> | null
  lastKept: Dab | undefined; gesture: number
  landing: { x: number; y: number; r: number; t: number } | null; dwellMs: number; dwellDone: boolean
  turnOffset: [number, number]; turnDirection: [number, number] | null; brushTravel: BrushTravel[]; foreignSources: WaterSource[] | null; foreignImportedGestures: string[]; wetContacts: WaterFootprint[]
  trail: WcTrailDab[]; speed: number; speedPeak: number; speedAt: number; speedTravel: number; brakePigment: number; surplusPigment: number; surplusWater: number; surplusAt: number
}

/** Metadata-only side of an asynchronous finish. Physical film ownership is separate. */
export interface RibbonFinishMetadata {
  readonly gesture: number
  readonly paints: Set<string>
  readonly brushTravel: BrushTravel[]
  readonly wetContacts: WaterFootprint[]
  readonly foreignSources: WaterSource[] | null
  readonly dryCtx: RibbonStrokeScratch['dryCtx']
  readonly finish: RibbonStrokeScratch['finishContext']
}

export interface RibbonCanonicalFinish extends RibbonFinishMetadata {
  readonly diffusePending: boolean
  readonly composite: {
    spreadPx: number; inkSmoothPx: number; water: number; migratePx: number;
    fieldSeed: [number, number]; bristleRadiusPx: number
  }
  readonly spacing: number
  readonly direction: [number, number]
}

/** (#536, §17.56) See RibbonStrokeScratch.snapshot. */
export interface ScratchSnapshot extends ScratchScalars {
  tiles: Array<{ originX: number; originY: number; width: number; height: number; bufs: Partial<Record<typeof SNAPSHOT_TILE_BUFFERS[number], AccumulationBuffer>> }>
}

/** (#536, §17.68) Every tile buffer of an open wash at rest. */
const SPILL_TILE_BUFFERS = ['original', 'coverage', 'inkLoad', 'inkSettled', 'inkColor', 'colorSettled', 'inkDry', 'colorDry', 'solventLoad', 'foreignSolventLoad'] as const

/** (§17.68) See RibbonStrokeScratch.spill. */
interface ParkedScratchBuffer { buffer: AccumulationBuffer; glX: number; glY: number; srcX: number; srcY: number; w: number; h: number; whole: boolean }
export interface SpilledScratch extends ScratchScalars {
  tiles: Array<{ originX: number; originY: number; width: number; height: number; bufs: Partial<Record<typeof SPILL_TILE_BUFFERS[number], ParkedScratchBuffer>> }>
  bytes: number
  dispose(): void
  takeBuffer(buffer: AccumulationBuffer): void
  releaseBuffer(buffer: AccumulationBuffer): void
}
