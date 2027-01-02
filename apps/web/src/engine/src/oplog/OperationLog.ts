// Append-only operation log — the source of truth for canvas content (ADR 002).
// Undo/redo never rewrites history: entries flip between three states and
// replay simply skips everything that is not `done`.
//
//   done   — applied, visible on canvas
//   undone — reverted by its author, eligible for redo
//   gone   — an abandoned branch, accepted revoke, or local server refusal.
//            Only authoritative acceptance can override a local refusal.

import type {
  Operation, StrokeOperation, LayerClearOperation, LayerMergeOperation, LayerDuplicateOperation,
  ImageImportOperation, LayerTransformOperation, AreaTransformOperation, AreaClearOperation,
  AreaPasteOperation, AreaFillOperation, ShapeOperation, LayerFilterOperation,
} from '@grafetto/shared'
import { advanceHistory, canMoveHistory, preservesRedo, operationReadLayerIds, operationLayerIds, type HistoryState } from '@grafetto/shared'

import { captureControlBefore, initialControlStates, type ControlBeforeState, type HistoryGoneReason } from './controlHistory'

export type OperationState = HistoryState

export interface LogEntry {
  op: Operation
  state: OperationState
  /** Branch/revoke come from the journal; reject records a local server refusal. */
  goneReason?: HistoryGoneReason
  /** Only IDs and scalar states; no pixel or operation copies. */
  controlBefore?: readonly ControlBeforeState[]
  branchBefore?: readonly ControlBeforeState[]
  /** (#537) This client's own operation, applied optimistically and not yet
   *  confirmed by the server. Pending entries always form the log's tail —
   *  see OperationLog's own doc comment on the two regions. */
  pending?: boolean
  /** (#537) The server's seq, once known: set on every confirmed entry that
   *  arrived with one. Absent on pending entries and on backfilled history
   *  (which is older than everything else anyway). */
  serverSeq?: number
}

/** (#537) Where `append` puts an operation. */
export type Placement =
  /** This client's own operation, applied before the server has ordered it:
   *  goes on the very end, in the pending tail. */
  | { pending: true }
  /** An operation the server has already ordered: goes into the confirmed
   *  region at its seq, below every pending entry. */
  | { pending?: false; serverSeq?: number }

/** Operations that change a layer's pixel buffer (as opposed to structure). */
export type PixelOperation = StrokeOperation | LayerClearOperation | LayerMergeOperation
  | LayerDuplicateOperation | ImageImportOperation | LayerTransformOperation
  | AreaTransformOperation | AreaClearOperation | AreaPasteOperation | AreaFillOperation
  | ShapeOperation | LayerFilterOperation

export function isPixelOperation(op: Operation): op is PixelOperation {
  return op.type === 'stroke' || op.type === 'layer_clear' || op.type === 'layer_merge'
    || op.type === 'layer_duplicate' || op.type === 'image_import' || op.type === 'layer_transform'
    // (#446) The selection operations paint one layer and change nothing
    // else, which is what "pixel operation" means here — they belong in
    // checkpoint counting, per-layer replay and undo exactly like a stroke.
    || op.type === 'area_transform' || op.type === 'area_clear' || op.type === 'area_paste'
    // (#453) The fill, for the same reason: one layer, pixels and nothing else.
    || op.type === 'area_fill'
    // (#527) And a shape, which is the same thing drawn from parameters
    // instead of from a raster.
    || op.type === 'shape'
    // (#574) And a filter: one layer, pixels only, replayed from its numbers.
    || op.type === 'layer_filter'
}

/** (#537) The layers whose pixels `op` writes. Empty for anything that is not
 *  a pixel operation — including undo/redo/revoke, which rebuild their
 *  target's layers themselves. */
export function pixelWriteLayerIds(op: Operation): string[] {
  if (!isPixelOperation(op)) return []
  return op.type === 'layer_transform' ? op.transforms.map(t => t.layerId) : [op.layerId]
}

/** (#537) The layers whose pixels `op` reads without writing: a merge's sources
 *  and a duplicate's source. Their content at the operation's place in the
 *  order is baked into its result, so something landing on them *earlier* in
 *  the order changes that result. */
export function pixelReadLayerIds(op: Operation): string[] {
  return operationReadLayerIds(op)
}

/** Every PixelOperation but layer_transform targets exactly one layer via its
 *  own `layerId`. layer_transform (#120) is the one exception — a single
 *  operation can bake a matrix into several layers at once (see its
 *  docstring in packages/shared), so membership has to check its
 *  `transforms` array instead of a single field.
 *
 *  (#449) `layer_duplicate` names two layers but belongs to exactly one
 *  history: the copy's, via `layerId`. Its `sourceId` is read, not written —
 *  the source is not changed by being copied. Counting it under `sourceId` as
 *  well would put it in `layerPixelOps(sourceId)`, so any later rebuild of the
 *  source would replay the duplicate into the source's own buffer and paint the
 *  layer onto itself. */
function pixelOpTargetsLayer(op: PixelOperation, layerId: string): boolean {
  return op.type === 'layer_transform'
    ? op.transforms.some(t => t.layerId === layerId)
    : op.layerId === layerId
}

/** Continuous opacity-slider input arrives as a burst of operations; collapse
 *  the burst into one log entry so a single Ctrl+Z reverts the whole slide.
 *
 *  (#412) The slider can now drive several layers at once, so "same target"
 *  is a set comparison rather than one id. Order is not normalised on purpose:
 *  a single slide always emits the same list in the same order (it comes from
 *  one unchanged selection), and two *different* selections that happen to
 *  hold the same layers are still two different gestures a user would expect
 *  to undo separately. */
function coalesces(prev: Operation, next: Operation): boolean {
  if (prev.type !== 'layer_opacity' || next.type !== 'layer_opacity') return false
  if (prev.userId !== next.userId) return false
  const a = operationLayerIds(prev)
  const b = operationLayerIds(next)
  return a.length === b.length && a.every((id, i) => id === b[i])
}

/** (#537) The log holds two regions, in this order:
 *
 *   - **confirmed** — every operation the server has ordered, sorted by the
 *     server's seq. The room's true history, identical on every client.
 *   - **pending** — this client's own operations, applied the moment they were
 *     made and not yet confirmed, in the order they were made.
 *
 *  That is the order the room *will* have: the stream of confirmations is
 *  ordered, so anything confirmed from now on either is one of the pending
 *  entries or has a seq below all of them. A peer's operation is therefore
 *  inserted below the pending tail rather than appended after it, and an own
 *  operation moves from the tail to its seq when its confirmation arrives.
 *
 *  Pixels are painted when an operation is applied, which is not always in
 *  this order — that is what `append` and `confirm` report back as
 *  `overtaken`: the entries now *after* the operation that were painted
 *  *before* it. The engine re-settles the layers where that matters.
 *
 *  Local `seq` still means "array index" (see append()); every move
 *  renumbers the entries it shifted. */
export class OperationLog {
  private _entries: LogEntry[] = []
  // Index references, never state. Appending a control or confirming in
  // place leaves all earlier groups valid. Reordering or replacing entries
  // invalidates both lookups together.
  private _historyIndex?: {
    count: number
    ids: Map<string, LogEntry>
    authors: Map<string, Map<string, LogEntry[]>>
  }

  private _history() {
    const index = this._historyIndex ??= { count: 0, ids: new Map<string, LogEntry>(), authors: new Map<string, Map<string, LogEntry[]>>() }
    while (index.count < this._entries.length) {
      const entry = this._entries[index.count++]
      const op = entry.op
      index.ids.set(op.id, entry)
      if (op.type !== 'stroke' || !op.strokeId) continue
      let groups = index.authors.get(op.userId)
      if (!groups) index.authors.set(op.userId, groups = new Map())
      const group = groups.get(op.strokeId)
      if (group) group.push(entry)
      else groups.set(op.strokeId, [entry])
    }
    return index
  }

  entryById(id: string): LogEntry | undefined {
    return this._history().ids.get(id)
  }

  gestureEntries(op: Operation): readonly LogEntry[] {
    if (op.type === 'stroke' && op.strokeId) {
      return this._history().authors.get(op.userId)?.get(op.strokeId) ?? []
    }
    const entry = this.entryById(op.id)
    return entry ? [entry] : []
  }

  onRevision?:()=>void
  private _revision = 0
  private _historicalPrefixRevision = -1
  private readonly _historicalPrefixes = new Map<number, OperationLog>()

  /** Changes whenever journal order or entry state may change. */
  get revision(): number { return this._revision }
  private _nextSeq = 0
  /** (#537) Entries [0, _confirmedCount) are the confirmed region; the rest
   *  are the pending tail. */
  private _confirmedCount = 0
  // (#150) Per-layer count of currently-`done` pixel ops, maintained
  // incrementally alongside every state transition that can change it
  // (append/applyUndo/applyRedo/revoke below) — `_maybeCheckpoint`
  // (engine/index.ts) used to call `layerPixelOps(layerId).length` on
  // *every* stroke/image_import/layer_transform completion just to check
  // "is this a checkpoint-interval multiple," a full O(log length) scan on
  // an interactive path whose cost only grows with session length. This
  // gives the same number in O(targeted layers) instead — `layerPixelOps`
  // itself is untouched and still used wherever the real ops array (not
  // just its count) is actually needed, which is naturally rare (checkpoint
  // taking itself is throttled to 1-in-CHECKPOINT_INTERVAL, replay/rebuild
  // paths aren't on the per-stroke hot path).
  private _pixelOpDoneCount = new Map<string, number>()
  // Conservative index: redo/revoke may leave a stale user until their next
  // action. Never scan the whole journal for authors with no undone entries.
  private _usersWithUndone = new Set<string>()

  private _recountStateIndexes(): void {
    this._pixelOpDoneCount.clear()
    this._usersWithUndone.clear()
    for (const entry of this._entries) {
      if (entry.state === 'done') this._bumpPixelOpCount(entry.op, 1)
      else if (entry.state === 'undone') this._usersWithUndone.add(entry.op.userId)
    }
  }

  get entries(): readonly LogEntry[] {
    return this._entries
  }

  /** See _pixelOpDoneCount's own field comment. O(1), never scans the log. */
  pixelOpDoneCount(layerId: string): number {
    return this._pixelOpDoneCount.get(layerId) ?? 0
  }

  private _bumpPixelOpCount(op: Operation, delta: number): void {
    if (!isPixelOperation(op)) return
    const layerIds = op.type === 'layer_transform' ? op.transforms.map(t => t.layerId) : [op.layerId]
    for (const layerId of layerIds) {
      this._pixelOpDoneCount.set(layerId, (this._pixelOpDoneCount.get(layerId) ?? 0) + delta)
    }
  }

  /** Appends a new operation. The author's `undone` entries become `gone`:
   *  a linear log cannot express history branching, so a new action makes the
   *  undone branch unreachable and redo past it impossible.
   *
   *  Meta-ops (operation_undo/redo/revoke, #103) are exempt from this: they
   *  aren't "the user did something new" in the sense this rule guards
   *  against — appending an `operation_redo` (now itself logged/broadcast so
   *  every replica converges, not just a direct in-memory mutation) must not
   *  nuke the very entries it and its siblings are about to flip back to
   *  `done`, or a multi-step redo would wipe its own remaining redo stack
   *  after the first step. */
  /**
   *  (#537) Returns the entries that now come *after* `op` although they were
   *  already applied — empty in the common case, where `op` lands on the end
   *  of its region with nothing painted above it. See the class doc comment. */
  // Historical refolding suppresses coalescing to preserve operation identities.
  append(op: Operation, placement: Placement = {}, coalesce = true): LogEntry[] {
    this._revision++;this.onRevision?.()
    const branchBefore: ControlBeforeState[] = []
    if (!preservesRedo(op.type) && this._usersWithUndone.has(op.userId)) {
      for (const e of this._entries) {
        if (e.state === 'undone' && advanceHistory(e, op) === 'gone') {
          if (placement.pending) branchBefore.push({id:e.op.id,state:e.state,goneReason:e.goneReason})
          e.state = 'gone'; e.goneReason = 'branch'
        }
      }
      this._usersWithUndone.delete(op.userId)
    }

    if (placement.pending) {
      // Coalesced only into another pending entry: folding an unconfirmed
      // operation into a confirmed one would leave that entry claiming a
      // confirmation it no longer has.
      const last = this._entries[this._entries.length - 1]
      if (coalesce && last && last.pending && last.state === 'done' && coalesces(last.op, op)) {
        this._historyIndex = undefined
        last.op = { ...op, seq: last.op.seq }
        return []
      }
      this._entries.push({ op: { ...op, seq: this._nextSeq++ }, state: 'done', pending: true,
        ...(branchBefore.length ? {branchBefore} : {}),
        ...(preservesRedo(op.type) ? {controlBefore: captureControlBefore(this, op)} : {}) })
      this._bumpPixelOpCount(op, 1)
      return []
    }

    const at = this._confirmedSlot(placement.serverSeq)
    const prev = this._entries[at - 1]
    if (coalesce && prev && !prev.pending && prev.state === 'done' && coalesces(prev.op, op)) {
      this._historyIndex = undefined
      prev.op = { ...op, seq: prev.op.seq }
      if (placement.serverSeq !== undefined) prev.serverSeq = placement.serverSeq
      return this._entries.slice(at)
    }
    const entry: LogEntry = { op: { ...op, seq: at }, state: 'done' }
    if (placement.serverSeq !== undefined) entry.serverSeq = placement.serverSeq
    this._entries.splice(at, 0, entry)
    this._confirmedCount++
    this._nextSeq++
    if (at + 1 < this._entries.length) this._historyIndex = undefined
    this._renumber(at + 1, this._entries.length)
    this._bumpPixelOpCount(op, 1)
    return this._entries.slice(at + 1)
  }

  /** (#537) The server has ordered one of this client's pending operations at
   *  `serverSeq`: moves it out of the pending tail to its place in the
   *  confirmed region. Returns the entry's operation and the entries it moved
   *  below, or null when there is nothing to confirm — an id that was never
   *  pending here, was already confirmed (the ack and the broadcast both
   *  report it), or was coalesced into a later entry. */
  confirm(opId: string, serverSeq: number): { op: Operation; overtaken: LogEntry[]; historyChanges?: Operation[] } | null {
    this._revision++;this.onRevision?.()
    let from = -1
    for (let i = this._confirmedCount; i < this._entries.length; i++) {
      if (this._entries[i].op.id === opId) { from = i; break }
    }
    if (from === -1) return null
    const [entry] = this._entries.splice(from, 1)
    const at = this._confirmedSlot(serverSeq)
    this._entries.splice(at, 0, entry)
    entry.pending = false
    entry.serverSeq = serverSeq
    this._confirmedCount++
    if (at !== from) this._historyIndex = undefined
    this._renumber(at, from + 1)
    const overtaken = this._entries.slice(at + 1, from + 1)
    if (entry.goneReason === 'reject') {
      const before = new Map(this._entries.map(e => [e.op.id, {state: e.state, goneReason: e.goneReason}]))
      this.absorbHistorical([{...entry.op, seq: serverSeq}], true)
      const historyChanges = this._entries.filter(e => {
        const old = before.get(e.op.id)
        return old && (old.state !== e.state || old.goneReason !== e.goneReason)
      }).map(e => e.op)
      // Include the direct target even when a later control masks its final
      // state; its rendered buffer may still reflect the rejected timeline.
      const accepted = entry.op
      const direct = accepted.type === 'operation_undo' || accepted.type === 'operation_redo' || accepted.type === 'operation_revoke'
        ? this._entries.find(e => e.op.id === accepted.targetOpId)?.op : accepted
      if (direct && !historyChanges.some(op => op.id === direct.id)) historyChanges.push(direct)
      return { op: this._entries.find(e => e.op.id === opId)!.op, overtaken, historyChanges }
    }
    return { op: entry.op, overtaken }
  }

  /** (#537) Whether `opId` is one of this client's still-unconfirmed entries. */
  isPending(opId: string): boolean {
    for (let i = this._confirmedCount; i < this._entries.length; i++) {
      if (this._entries[i].op.id === opId) return true
    }
    return false
  }

  /** (#537) Whether any still-`done`, unconfirmed entry writes this layer's
   *  pixels — i.e. whether the layer shows something the room's own history
   *  does not have yet. O(pending tail). */
  hasPendingPixelOps(layerId: string): boolean {
    for (let i = this._confirmedCount; i < this._entries.length; i++) {
      const e = this._entries[i]
      if (e.state === 'done' && pixelWriteLayerIds(e.op).includes(layerId)) return true
    }
    return false
  }

  /** A local dry changes wet-state and canonical pixels on every layer.
   * It cannot be published under the watermark before its confirmation. */
  hasPendingPaperDry(): boolean {
    for (let i = this._confirmedCount; i < this._entries.length; i++) {
      const entry = this._entries[i]
      if (entry.state === 'done' && entry.op.type === 'paper_dry') return true
    }
    return false
  }

  /** Where a confirmed operation with this seq belongs: after every confirmed
   *  entry with a lower (or unknown) seq. Scans back from the region's end,
   *  which is where it almost always goes — the stream is ordered. */
  private _confirmedSlot(serverSeq: number | undefined): number {
    let at = this._confirmedCount
    if (serverSeq === undefined) return at
    while (at > 0) {
      const prevSeq = this._entries[at - 1].serverSeq
      if (prevSeq === undefined || prevSeq <= serverSeq) break
      at--
    }
    return at
  }

  /** Local seq is the array index; re-stamps [from, to) after a move. */
  private _renumber(from: number, to: number): void {
    for (let i = from; i < to; i++) {
      const e = this._entries[i]
      if (e.op.seq !== i) e.op = { ...e.op, seq: i }
    }
  }

  // Session-local cursor only. A refusal never changes replay or opens Redo.
  private readonly skippedUndo = new Set<string>()
  private readonly skippedRedo = new Set<string>()
  skipRedo(id: string): void { this.skippedRedo.add(id) }
  skipUndo(id: string): void { this.skippedUndo.add(id) }

  /** Read-only: the user's latest `done` op eligible for undo (excludes
   *  meta-ops — see preservesRedo). Doesn't mutate anything — the caller
   *  (PencilEngine#undo, #103) wraps the result's id into a broadcastable
   *  `operation_undo` and applies it via `applyUndo()` below, so the
   *  author's own client converges through the exact same path as every
   *  peer instead of mutating state ahead of the network. */
  undoTarget(userId: string): Operation | null {
    for (let i = this._entries.length - 1; i >= 0; i--) {
      const e = this._entries[i]
      if (e.state === 'done' && e.op.userId === userId && !preservesRedo(e.op.type) && !this.skippedUndo.has(e.op.id)) return e.op
    }
    return null
  }

  /** Read-only symmetric counterpart: the user's earliest `undone` op (undo
   *  always takes the highest-seq `done` entry, so a user's undone entries
   *  form a suffix of their history — the redo target is the lowest-seq
   *  one). */
  redoTarget(userId: string): Operation | null {
    if (!this._usersWithUndone.has(userId)) return null
    const protectedIds = new Set<string>()
    for (const e of this._entries) {
      if (e.state !== 'undone' || e.op.userId !== userId || preservesRedo(e.op.type)) continue
      if (e.op.type === 'layer_merge' && this.skippedRedo.has(e.op.id)) {
        protectedIds.add(e.op.layerId)
        for (const source of e.op.sources) protectedIds.add(source.id)
        continue
      }
      if ((e.op.type === 'layer_delete' || e.op.type === 'layer_move') && this.skippedRedo.has(e.op.id)) {
        for (const id of operationLayerIds(e.op)) protectedIds.add(id)
        if (e.op.type === 'layer_move') {
          if (e.op.parentId) protectedIds.add(e.op.parentId)
          if (e.op.beforeId) protectedIds.add(e.op.beforeId)
        }
        continue
      }
      // Only cross a refused deletion for an independent drawing gesture.
      // Structural operations can depend on the absent layer or its position.
      if (protectedIds.size && (e.op.type !== 'stroke' || protectedIds.has(e.op.layerId) ||
          operationReadLayerIds(e.op).some(id => protectedIds.has(id)))) return null
      return e.op
    }
    return null
  }

  /** Flips one specific entry (addressed by id, not "whichever is latest")
   *  from `done` to `undone`. This is what every replica actually calls —
   *  the author's own client picked the id once via `undoTarget()` and
   *  broadcasts it in an `operation_undo`; every peer (and the author's own
   *  log, applied through the same `appendOperation` path) flips the exact
   *  same entry, so there's no scan to keep in sync across clients (#103).
   *  Guards `op.userId` against the target's own author: even without real
   *  auth (#41) yet, a client can never undo an op it didn't author. */
  applyUndo(targetOpId: string, userId: string): Operation | null {
    this._revision++;this.onRevision?.()
    const target = this.entryById(targetOpId)
    if (!target || !canMoveHistory(target, 'operation_undo', targetOpId, userId)) return null
    this._usersWithUndone.add(userId)
    for (const e of this._gestureEntries(target, 'done')) {
      e.state = 'undone'
      this._bumpPixelOpCount(e.op, -1)
    }
    return target.op
  }

  /** Every entry that belongs to the same gesture as `target` and is currently
   *  in `state` — which is just `[target]` for anything that isn't part of a
   *  multi-operation stroke.
   *
   *  A stroke longer than the engine's dab-chunk limit is recorded as several
   *  operations (see StrokeOperation.strokeId). They are one pen-down-to-pen-up
   *  movement as far as the person drawing is concerned, so one Ctrl+Z has to
   *  take all of them: otherwise a long line needs several presses and stands
   *  there cut short in between, and a marker one comes back seamed, since its
   *  chunks composite as a unit (see the engine's _replayMarkerChunk).
   *
   *  Resolved here rather than by broadcasting several operation_undo ops:
   *  every replica already applies the same single id through this method, so
   *  expanding the id to its gesture keeps them converging on exactly the same
   *  set with nothing added to the wire. Strokes recorded before strokeId
   *  existed carry none, and undo one operation at a time as they always did. */
  private _gestureEntries(target: LogEntry, state: OperationState): LogEntry[] {
    const { op } = target
    const strokeId = op.type === 'stroke' ? op.strokeId : undefined
    if (!strokeId) return [target]
    return this.gestureEntries(op).filter(e => e.state === state)
  }

  // The pixels keep their original position. Only the Undo deadline moves
  // with a Redo, and only until this author branches the history.
  undoAnchor(target: LogEntry): LogEntry {
    if (target.op.type !== 'stroke') return target
    const chunks = this.gestureEntries(target.op)
    for (let i = this._entries.length - 1; i > (target.op.seq ?? -1); i--) {
      const entry = this._entries[i]
      const { op } = entry
      if (op.userId !== target.op.userId || entry.goneReason === 'reject') continue
      if (!preservesRedo(op.type)) break
      if (op.type === 'operation_redo' && entry.state === 'done'
        && chunks.some(chunk => chunk.op.id === op.targetOpId)) return entry
    }
    return chunks.find(chunk => chunk.goneReason !== 'reject') ?? target
  }

  // The server checks age when the FIFO reaches the Undo. Every queued
  // operation before it consumes a sequence, including earlier Undos.
  queuedAfter(target: LogEntry): number {
    let count = 0
    const start = target.pending ? (target.op.seq ?? -1) + 1 : this._confirmedCount
    for (let i = Math.max(start, this._confirmedCount); i < this._entries.length; i++) {
      const entry = this._entries[i]
      if (entry.pending && entry.goneReason !== 'reject') count++
    }
    return count
  }

  // Undo targets the last chunk, Redo the first. Compare the whole gesture.
  hasPendingUndo(target: LogEntry): boolean {
    if (this._confirmedCount === this._entries.length) return false
    const ids = new Set(this._gestureEntries(target, 'undone').map(e => e.op.id))
    for (let i = this._confirmedCount; i < this._entries.length; i++) {
      const { op, state } = this._entries[i]
      if (state === 'done' && op.type === 'operation_undo' && ids.has(op.targetOpId)) return true
    }
    return false
  }

  /** (#520) Every layer the gesture `op` belongs to has pixels on — `op`'s own
   *  layer alone for anything that isn't part of a multi-operation stroke.
   *
   *  Whoever flips a gesture's state has to rebuild all of them, and until an
   *  eraser could go through layers that was the same thing as rebuilding one:
   *  a chunked stroke's operations all sit on the layer it was drawn on. A
   *  cross-layer erase is one gesture spread over several, so undoing it while
   *  rebuilding only the target's layer brings the ink back on that one layer
   *  and leaves every other one erased — with the log now saying the erase never
   *  happened anywhere, which the next rebuild of those layers would agree with.
   *  A picture that repairs itself only when something unrelated forces a
   *  rebuild is the worst version of this bug, so it is fixed at the source.
   *
   *  Reads entries in *any* state on purpose: the caller has already flipped
   *  them, and which side of the flip they are on says nothing about which
   *  layers need redrawing. */
  gestureLayerIds(op: Operation): string[] {
    const strokeId = op.type === 'stroke' ? op.strokeId : undefined
    // `typeof` and not just `in`: on the operations #412 gave a `layerIds`
    // list to, `layerId` is still declared, optional, and absent — so the
    // property test alone answers `string | undefined`.
    const own = 'layerId' in op && typeof op.layerId === 'string' ? [op.layerId] : []
    if (!strokeId) return own
    const ids = new Set(own)
    for (const e of this.gestureEntries(op)) {
      if (e.op.type === 'stroke') ids.add(e.op.layerId)
    }
    return [...ids]
  }

  /** Symmetric with `applyUndo`: undone → done for one specific entry. */
  applyRedo(targetOpId: string, userId: string): Operation | null {
    this._revision++;this.onRevision?.()
    const target = this.entryById(targetOpId)
    if (!target || !canMoveHistory(target, 'operation_redo', targetOpId, userId)) return null
    for (const e of this._gestureEntries(target, 'undone')) {
      e.state = 'done'
      this._bumpPixelOpCount(e.op, 1)
    }
    return target.op
  }

  /** Convenience: find-then-flip in one call, for callers that don't need
   *  the id split out (e.g. direct, non-networked use of the log). Not used
   *  by PencilEngine's undo()/redo() (#103) — those need the id up front to
   *  build the broadcastable operation, and apply it via `applyUndo`/
   *  `applyRedo` like any other operation. */
  undo(userId: string): Operation | null {
    const target = this.undoTarget(userId)
    return target ? this.applyUndo(target.id, userId) : null
  }

  /** Convenience counterpart to `undo()` — see its docstring. */
  redo(userId: string): Operation | null {
    const target = this.redoTarget(userId)
    return target ? this.applyRedo(target.id, userId) : null
  }

  /** Privileged removal of someone else's operation (teacher). The target goes
   *  straight to `gone` — no redo, the author's own undo stack is untouched. */
  revoke(targetOpId: string): Operation | null {
    this._revision++;this.onRevision?.()
    for (const e of this._entries) {
      if (e.op.id === targetOpId && (e.state !== 'gone' || e.goneReason === 'branch')) {
        // Only a still-`done` entry was ever counted (an `undone` one
        // already wasn't) — revoking that one is the only case that changes
        // the count.
        if (e.state === 'done') this._bumpPixelOpCount(e.op, -1)
        e.state = 'gone'
        e.goneReason = 'revoke'
        return e.op
      }
    }
    return null
  }

  /** Merge original server history and refold the entire known order. A
   * control already held in the tail can target a newly arriving old entry;
   * folding only the new page would permanently miss that transition.
   * Pending locals remain after all confirmed operations. Existing coalesced
   * entries are retained; restoration never coalesces additional identities. */
  absorbHistorical(pageOps: readonly Operation[], refold = false): Operation[] {
    const held = new Map(this._entries.map(entry => [entry.op.id, entry]))
    const page = new Map(pageOps.map(op => [op.id, op]))
    const added = [...page.values()].filter(op => !held.has(op.id))
    // A history page can contain only held IDs while supplying their missing
    // authoritative server ordering (or confirming a pending operation).
    const metadataChanged = [...page.values()].some(op => {
      const previous = held.get(op.id)
      return previous && op.seq !== undefined && (previous.serverSeq !== op.seq || previous.pending || previous.goneReason === 'reject')
    })
    if (!added.length && !metadataChanged && !refold) return []
    const incoming: LogEntry[] = added.map(op => ({ op, state: 'done', serverSeq: op.seq }))
    for (const entry of this._entries) {
      const authoritative = page.get(entry.op.id)
      incoming.push(authoritative?.seq === undefined ? entry : {
        ...entry, op: authoritative, serverSeq: authoritative.seq, pending: false,
        ...(entry.goneReason === 'reject' ? {state: 'done' as const, goneReason: undefined} : {}),
      })
    }
    if (incoming.every(entry => entry.pending || entry.serverSeq !== undefined)) {
      incoming.sort((a, b) => a.pending ? (b.pending ? 0 : 1) : b.pending ? -1 : a.serverSeq! - b.serverSeq!)
    } else {
      // Legacy seq-less imports retain the established prepend convention.
      incoming.sort((a, b) => Number(!!a.pending) - Number(!!b.pending))
    }
    const scratch = new OperationLog()
    const initial = initialControlStates(incoming)
    const controlled = new Set<string>()
    for (const entry of incoming) {
      const op = entry.op
      for (const state of entry.branchBefore ?? []) controlled.add(state.id)
      scratch._appendFoldEntry(entry, initial.get(op.id))
      if (op.type === 'operation_undo' || op.type === 'operation_redo' || op.type === 'operation_revoke') {
        const target = scratch.entryById(op.targetOpId)?.op
        if (target && (op.type === 'operation_revoke' || target.userId === op.userId)) {
          controlled.add(target.id)
          if (op.type !== 'operation_revoke' && target.type === 'stroke' && target.strokeId) {
            for (const other of scratch.gestureEntries(target)) controlled.add(other.op.id)
          }
        }
        if (entry.goneReason === 'reject') continue
        if (op.type === 'operation_undo') scratch.applyUndo(op.targetOpId, op.userId)
        else if (op.type === 'operation_redo') scratch.applyRedo(op.targetOpId, op.userId)
        else scratch.revoke(op.targetOpId)
      }
    }
    // A partial historical window may lack an old controlling event. Do not
    // resurrect a previously resolved removed entry just because of that gap.
    for (const entry of scratch._entries) {
      const previous = held.get(entry.op.id)
      if (previous && previous.state !== 'done' && !controlled.has(entry.op.id)
        && !(previous.goneReason === 'reject' && page.get(entry.op.id)?.seq !== undefined)) {
        entry.state = previous.state
        entry.goneReason = previous.goneReason
      }
    }
    scratch._recountStateIndexes()
    this._historyIndex = scratch._historyIndex
    this._entries = scratch._entries
    this._confirmedCount = scratch._confirmedCount
    this._nextSeq = scratch._nextSeq
    this._pixelOpDoneCount = scratch._pixelOpDoneCount
    this._usersWithUndone = scratch._usersWithUndone
    this._revision++;this.onRevision?.()
    return added
  }

  /** Server rejection is local evidence, distinct from a recorded revoke.
   * Refold removes its whole causal effect, including optimistic branching. */
  rejectPending(opId: string): Operation | null {
    const entry = this._entries.find(e => e.op.id === opId && e.pending && e.goneReason !== 'reject')
    if (!entry) return null
    entry.state = 'gone'; entry.goneReason = 'reject'
    this.absorbHistorical([], true)
    return entry.op
  }

  /** A rejected optimistic event occupies its identity/placement but neither
   * paints nor invalidates redo as a new accepted action would. */
  private _appendFoldEntry(entry: LogEntry, initial?: ControlBeforeState): void {
    if (entry.goneReason !== 'reject') {
      const overtaken = this.append(entry.op, entry.pending ? { pending: true } : { serverSeq: entry.serverSeq }, false)
      const folded = this._entries[this._entries.length - overtaken.length - 1]
      // Refolding must not invent a newly observed pre-control state.
      folded.controlBefore = entry.controlBefore
      folded.branchBefore = entry.branchBefore
      if (initial) {
        folded.state = initial.state
        folded.goneReason = initial.goneReason
        if (initial.state === 'undone') this._usersWithUndone.add(folded.op.userId)
      }
      return
    }
    this._entries.push({...entry, op: {...entry.op, seq: this._nextSeq++}})
    if (!entry.pending) this._confirmedCount++
    this._revision++;this.onRevision?.()
  }

  /** Legacy import of already-resolved entries without original controls.
   * Network history uses absorbHistorical() to resolve controls across page
   * boundaries. This method preserves supplied states, prepends known older
   * entries and renumbers local seq, without inventing new user actions. */
  prependHistorical(entries: readonly LogEntry[], reconcileCanonicalHistory = false): Operation[] {
    this._revision++;this.onRevision?.()
    const held = this._entries
    const incoming = [...entries.map(e => ({ ...e, pending: false })), ...held]
    // A repair may fill a hole inside the known snapshot prefix, rather than
    // merely prepend an older page. Original server order is authoritative;
    // legacy seq-less callers keep their established prepend contract.
    if (incoming.every(e => e.pending || e.serverSeq !== undefined)) {
      incoming.sort((a, b) => a.pending ? (b.pending ? 0 : 1) : b.pending ? -1 : a.serverSeq! - b.serverSeq!)
    }
    const merged = incoming.map((e, i) => ({ ...e, op: { ...e.op, seq: i } }))
    this._historyIndex = undefined
    this._entries = merged
    this._nextSeq = merged.length
    this._confirmedCount += entries.length
    const changed: Operation[] = []
    const newIds = new Set(entries.map(entry => entry.op.id))
    // Conservative background-only admission: any canonical history metadata
    // may interact with a newly supplied page in either direction. There is
    // deliberately no directional target/branch shortcut here. Live append
    // never enters this fold, and default/seq-less prepend stays unchanged.
    const hasHistory = merged.some(entry => entry.op.type === 'operation_undo' || entry.op.type === 'operation_redo' || entry.op.type === 'operation_revoke')
    const joinsOpacity = merged.some((entry, index) => index > 0 && newIds.has(entry.op.id) !== newIds.has(merged[index - 1].op.id) && coalesces(merged[index - 1].op, entry.op))
    if (reconcileCanonicalHistory && (hasHistory || joinsOpacity) && incoming.every(entry => entry.pending || entry.serverSeq !== undefined)) {
      const fold = (ordered: readonly LogEntry[]): OperationLog => {
        const resolved = new OperationLog()
        for (const entry of ordered) {
          if (entry.pending && entry.state === 'gone') continue
          const op = entry.op
          resolved.append(op, entry.pending ? { pending: true } : { serverSeq: entry.serverSeq })
          if (op.type === 'operation_undo') resolved.applyUndo(op.targetOpId, op.userId)
          else if (op.type === 'operation_redo') resolved.applyRedo(op.targetOpId, op.userId)
          else if (op.type === 'operation_revoke') resolved.revoke(op.targetOpId)
        }
        return resolved
      }
      // Compare against the held journal's OWN fold, with the same active
      // pending rules. A non-done local override differs from that baseline;
      // canonical gone does not, so a late Redo may legitimately recover it.
      const heldNonDone = held.filter(entry => !entry.pending && entry.state !== 'done')
      const heldCanonical = heldNonDone.length ? new Map(fold(held).entries.map(entry => [entry.op.id, entry.state])) : null
      const localOverrides = new Set(heldNonDone.filter(entry => (heldCanonical?.get(entry.op.id) ?? 'gone') !== entry.state).map(entry => entry.op.id))
      const resolved = fold(merged)
      const states = new Map(resolved.entries.map(entry => [entry.op.id, entry.state]))
      for (const entry of merged) {
        if (entry.pending || localOverrides.has(entry.op.id)) continue
        // Canonical append coalesces slider identities. Keep the immutable
        // original id as terminal history, not as phantom done opacity.
        const state = states.get(entry.op.id) ?? 'gone'
        if (state !== entry.state) { entry.state = state; changed.push(entry.op) }
      }
      this._pixelOpDoneCount.clear()
      for (const entry of merged) if (entry.state === 'done') this._bumpPixelOpCount(entry.op, 1)
    } else {
      for (const entry of entries) if (entry.state === 'done') this._bumpPixelOpCount(entry.op, 1)
    }
    this._recountStateIndexes()
    return changed
  }

  /** All `done` operations in seq order. */
  doneOperations(): Operation[] {
    const out: Operation[] = []
    for (const e of this._entries) {
      if (e.state === 'done') out.push(e.op)
    }
    return out
  }

  /** Read-only historical replay context, including controls and dry boundaries.
   * Returned contexts are cached until this journal changes; callers must not mutate them. */
  historicalPrefix(beforeSeq: number): OperationLog {
    if (this._historicalPrefixRevision !== this._revision) {
      this._historicalPrefixes.clear()
      this._historicalPrefixRevision = this._revision
    }
    const cached = this._historicalPrefixes.get(beforeSeq)
    if (cached) return cached
    const originals = new Map(this._entries.map(entry => [entry.op.id, entry]))
    const controlled = new Set<string>()
    // A control after the requested cut must suppress final-state fallback,
    // without changing the state at the cut itself.
    for (const { op, branchBefore } of this._entries) {
      for(const state of branchBefore??[])controlled.add(state.id)
      if (op.type !== 'operation_undo' && op.type !== 'operation_redo' && op.type !== 'operation_revoke') continue
      const target = originals.get(op.targetOpId)?.op
      if (!target || (target.seq ?? 0) >= (op.seq ?? 0)
        || (op.type !== 'operation_revoke' && target.userId !== op.userId)) continue
      controlled.add(target.id)
      if (op.type !== 'operation_revoke' && target.type === 'stroke' && target.strokeId) {
        for (const { op: other } of this.gestureEntries(target)) {
          if ((other.seq ?? 0) < (op.seq ?? 0)) controlled.add(other.id)
        }
      }
    }
    const scratch = new OperationLog()
    const initial = initialControlStates(this._entries)
    for (const entry of this._entries) {
      const op = entry.op
      if ((op.seq ?? 0) >= beforeSeq) continue
      scratch._appendFoldEntry(entry, initial.get(op.id))
      if (entry.goneReason === 'reject') continue
      if (op.type === 'operation_undo') scratch.applyUndo(op.targetOpId, op.userId)
      else if (op.type === 'operation_redo') scratch.applyRedo(op.targetOpId, op.userId)
      else if (op.type === 'operation_revoke') scratch.revoke(op.targetOpId)
    }
    for (const entry of scratch._entries) {
      const previous = originals.get(entry.op.id)!
      // Legacy callers can provide resolved states without original controls.
      // Preserve only that information; never import a known future control.
      if (previous.state !== 'done' && !controlled.has(entry.op.id)) {
        entry.state = previous.state
        entry.goneReason = previous.goneReason
      }
    }
    scratch._recountStateIndexes()
    // Bound retained prefix copies in rooms with many structural operations.
    if (this._historicalPrefixes.size >= 4) this._historicalPrefixes.delete(this._historicalPrefixes.keys().next().value!)
    this._historicalPrefixes.set(beforeSeq, scratch)
    return scratch
  }

  /** `done` pixel operations targeting the given layer, optionally only those
   *  ordered strictly before `beforeSeq` (used to reconstruct a merge source
   *  as it was at merge time). */
  layerPixelOps(layerId: string, beforeSeq?: number): PixelOperation[] {
    if (beforeSeq !== undefined) return this.historicalPrefix(beforeSeq).layerPixelOps(layerId)
    const out: PixelOperation[] = []
    for (const e of this._entries) {
      if (e.state !== 'done') continue
      const { op } = e
      if (!isPixelOperation(op) || !pixelOpTargetsLayer(op, layerId)) continue
      out.push(op)
    }
    return out
  }
}
