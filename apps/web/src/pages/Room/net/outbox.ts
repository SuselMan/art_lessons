import { atReview, inCreationOrder, offlineReviewBase } from './offlineReview'
import { isWashStroke, isTransientReject, paintedLayerIds } from '@grafetto/shared'
import type { Operation, RejectReason, SendResult } from '@grafetto/shared'
import { isRecoverableContentOp } from './lostWork'
import { recoveredContent, recoveryQueue, type Recovery } from './recoveryQueue'
import type { OutboxEntry, OutboxStorage } from './outboxStorage'

const INITIAL_BACKOFF_MS = 1000
const MAX_BACKOFF_MS = 30000

// (#298) How many operations may be on the wire at once. Previously
// unbounded: resendAll fired an attempt for every queued entry
// simultaneously, so a backlog of 384 strokes serialized ~55 MB of JSON into
// the socket in one go, every retry round. That is what drove the renderer's
// 275 MB -> 512 MB sawtooth on a tablet until the low-memory killer shot it.
// Small on purpose — a backlog is by definition not latency-sensitive, and
// the live path (one stroke at a time) never reaches this limit anyway.
const MAX_CONCURRENT_SENDS = 2

// (#298) After this many consecutive failures an entry stops retrying on its
// own. It is NOT discarded — it stays queued and persisted, and the next
// resendAll (a reconnect, or rejoining the room) re-arms it. The point is
// only to stop an entry that cannot currently succeed from retrying forever
// in the background; losing the drawing instead would be the worse failure.
const MAX_ATTEMPTS = 12

function shouldRetain(op: Operation, reason: RejectReason): boolean {
  if (op.type === 'annotation_update' || op.type === 'annotation_add') return true
  if (op.type === 'layer_add' || op.type === 'folder_add') return reason === 'target_gone'
  return paintedLayerIds(op).length > 0 && ['target_gone', 'layer_locked', 'layer_owner_locked',
    'room_frozen', 'participant_frozen', 'room_closed', 'stale_source'].includes(reason)
}

export interface OutboxDeps {
  onReviewHeld?: (ops: Operation[], reason: RejectReason) => void
  retainRejected?: boolean
  visibleSeq?: () => number
  recovery?: Recovery
  storage: OutboxStorage
  // (#358) The room this queue belongs to. One Outbox serves exactly one
  // room: it stamps every entry with this id and only ever loads entries
  // carrying it. Without that, the durable half of the queue was shared by
  // every room in the browser profile, and `hydrate`/`resendAll` pulled all of
  // it into whichever room happened to be open — see OutboxEntry.roomId.
  roomId: string
  // Resolves with the server's verdict, or rejects/never settles on a
  // network failure/timeout — the caller (Room/index.tsx) wraps
  // socket.emit('operation', ...) with its own timeout, since a bare
  // socket.io ack has none. See sendOperationWithTimeout.
  send: (op: Operation) => Promise<SendResult>
  // Fires exactly once per operation, the moment it gets a real SendResult
  // (never for a timeout/retry) — Room/index.tsx uses this for the same
  // watermark/pendingIds/confirmation bookkeeping onLocalOperation's ack
  // callback always did, now shared by both the always-optimistic and the
  // deferred (requires_confirmation) dispatch paths.
  onSettled?: (op: Operation, result: SendResult) => void
  // (#298) Whether the socket is in a state where an operation can actually
  // be recorded — i.e. create_room/join_room has completed. Without this the
  // queue drained on *connect*, before the socket had joined anything, and
  // the server has no room to record against: every one of those sends was
  // guaranteed to fail. Returning false parks the queue instead; the next
  // resendAll (called once the join succeeds) releases it.
  canSend?: () => boolean
  // Fires when an entry hits MAX_ATTEMPTS and stops retrying on its own. The
  // operation is still queued and persisted — this is a "stuck, tell the
  // user" signal, not a discard.
  onStalled?: (op: Operation) => void
  // (#201) Fires whenever the queue's size changes, so the UI can say how
  // much work is not yet saved. Before this, the queue was completely
  // invisible: a user who drew through a long drop had no way to tell
  // whether any of it had survived, which is the difference between "I lost
  // an hour" and "the app knows about my 43 strokes".
  onStorageBlocked?: (blocked: boolean) => void
  onPendingChange?: (pending: number, stalled: number) => void
  now?: () => number
  schedule?: (fn: () => void, delayMs: number) => void
}

/** Persistent send queue for operations this client has generated but the
 *  server hasn't yet given a definitive verdict on (reliable history spec
 *  v0.2 §9). Survives reload/crash via `storage` (real usage: IndexedDB,
 *  see outboxStorage.ts) — an operation only ever leaves the queue once it
 *  gets an actual `SendResult`, `ok` or `rejected`; a rejection is final and
 *  is never retried (see SendResult's own doc comment in packages/shared),
 *  only a timeout/network failure is — and the transient rejections, which
 *  are neither (#298, #495: see TRANSIENT_REJECT_REASONS, and runAttempt for
 *  where they rejoin the retry path).
 *  A rejected stroke on a deleted layer stays durable until its replacement
 *  plan commits. This retries delivery of the plan, never the rejected stroke.
 *
 *  One instance serves one room, in memory and in storage alike (#358) — see
 *  OutboxDeps.roomId.
 *
 *  Deliberately does not try to prevent an overlapping retry from double-
 *  sending the same operation — the server already dedups by
 *  `Operation.id` (see rooms.ts's findDuplicateOperation), so a harmless
 *  duplicate send just comes back `{ ok: true, duplicate: true }` instead
 *  of needing its own client-side guard. */
export class Outbox {
  private readonly onReviewHeld?: OutboxDeps['onReviewHeld']
  private readonly retainRejected: boolean
  private readonly visibleSeq?: () => number
  private disconnectedAt?: number

  noteDisconnect(since = this.now()) { this.disconnectedAt ??= since }

  private readonly storage: OutboxStorage
  private readonly roomId: string
  private readonly send: (op: Operation) => Promise<SendResult>
  private readonly onSettled?: (op: Operation, result: SendResult) => void
  private readonly canSend?: () => boolean
  private readonly onStalled?: (op: Operation) => void
  private readonly onPendingChange?: (pending: number, stalled: number) => void
  private readonly now: () => number
  private readonly schedule: (fn: () => void, delayMs: number) => void
  // Ids waiting for a send slot, oldest first — see MAX_CONCURRENT_SENDS.
  private readonly waiting: string[] = []
  // The server checks Undo/Redo asynchronously against the current head.
  // Advancing it during that check forces a retry and moves history behind
  // newer strokes. Keep the command exclusive, including its retry delay.
  private exclusiveInFlight?: string
  private order = 0
  private readonly reviews = new Set<string>()
  private readonly retries = new Map<string, () => void>()
  // Ids that hit MAX_ATTEMPTS and stopped retrying until the next resendAll.
  private readonly stalled = new Set<string>()
  private readonly generatorHistoryInstalled = new Set<string>()
  // opIds with a runAttempt currently in flight — purely to avoid piling up
  // redundant concurrent attempts for the same entry (e.g. resendAll()
  // called again before an earlier attempt's timeout has even settled), not
  // a correctness requirement (see the class doc comment on duplicates).
  private readonly inFlight = new Set<string>()
  // (#296) The queue itself. `storage` is now *only* a durability mirror —
  // it exists so a reload or crash doesn't lose unconfirmed work, and
  // nothing on the send path reads from it.
  //
  // It used to be the other way round: enqueue awaited storage.put before
  // attempting a send, and runAttempt looked the operation up via
  // storage.getAll(). One IndexedDB failure therefore meant the operation
  // was never sent at all — it painted locally and silently never left the
  // device. Reported from a real Android tablet on 2026-07-26: strokes drawn
  // there never reached the server or any peer, while the same room worked
  // from desktop. A crashed tab is a very ordinary way to leave IndexedDB
  // unopenable, so this failed exactly when it was needed most.
  private readonly pending = new Map<string, OutboxEntry>()
  private readonly durableWrites = new Set<string>()
  // (#358) Set by dispose(): this queue's room is behind us and nothing it
  // still holds may reach the wire or the UI. See dispose's own comment.
  private disposed = false

  private readonly recovery?: Recovery
  private readonly batch?: ReturnType<typeof recoveryQueue>
  private readonly onStorageBlocked?: (blocked: boolean) => void
  private readonly unmirrored = new Set<string>()
  private readonly waitingGestures = new Set<string>()
  private readonly waitingHistory = new Set<string>()
  private readonly successors = new Map<string, string>()

  constructor(deps: OutboxDeps) {
    this.onStorageBlocked = deps.onStorageBlocked
    this.retainRejected = !!deps.recovery || !!deps.retainRejected
    this.onReviewHeld = deps.onReviewHeld
    this.visibleSeq = deps.visibleSeq
    this.storage = deps.storage
    this.recovery = deps.recovery
    if (deps.recovery) this.batch = recoveryQueue(deps.recovery, deps.storage,
      () => !this.disposed && (this.canSend?.() ?? true),
      () => this.pending.values(),
      (sources, next) => {
        if (this.disposed) return
        for (const source of sources) {
          this.waitingHistory.delete(source.op.id)
          this.pending.delete(source.op.id)
          this.stalled.delete(source.op.id)
        }
        if (!next?.length) {
          this.onPendingChange?.(this.pending.size, this.stalled.size)
          this.settleIdleWaiters()
          if (!next) void this.resendAll()
          return
        }
        for (const entry of next) this.pending.set(entry.op.id, entry)
        this.onPendingChange?.(this.pending.size, this.stalled.size)
        for (const entry of next) this.attempt(entry.op.id)
      },
      sources => {
        if (this.disposed) return
        for (const source of sources) this.stalled.add(source.op.id)
        this.onPendingChange?.(this.pending.size, this.stalled.size)
        this.settleIdleWaiters()
      })
    this.roomId = deps.roomId
    this.send = deps.send
    this.onSettled = deps.onSettled
    this.canSend = deps.canSend
    this.onStalled = deps.onStalled
    this.onPendingChange = deps.onPendingChange
    this.now = deps.now ?? Date.now
    this.schedule = deps.schedule ?? ((fn, ms) => { setTimeout(fn, ms) })
  }

  hasPendingHistory(targetOpId: string, applied?: ReadonlySet<string>): boolean {
    for (const { op } of this.pending.values()) {
      if ((op.type === 'operation_undo' || op.type === 'operation_redo') && op.targetOpId === targetOpId && !applied?.has(op.id)) return true
    }
    return false
  }

  // Read only entries belonging to the current author, even on a shared device.
  heldChanges() {
    const author = this.recovery?.author()
    const entries = [...this.stalled].map(id => this.pending.get(id))
      .filter((e): e is OutboxEntry => !!e?.heldReason && !!author && e.op.userId === author)
    const forkPoint = entries[0]?.offlineBase
    if (forkPoint !== undefined && entries.length === this.pending.size &&
        entries.every(e => e.recovery === 'blocked' && e.offlineBase === forkPoint)) {
      // Seed operations in a cloned room have a new author and new IDs.
      // Keep the original queue intact if history reaches into that seed.
      const edits = entries.flatMap(e => [...(e.forkPrefix ?? []), e.op])
      const ids = new Set(edits.map(op => op.id))
      const portable = edits.every(op => (op.type !== 'operation_undo' && op.type !== 'operation_redo') ||
        ids.has(op.targetOpId))
      return { entries, history: [], visible: [], canSeparate: false, forkBase: portable ? forkPoint : undefined, ordered: true }
    }
    const canSeparate = entries.length > 0 && entries.every(({ op, heldReason }) =>
      heldReason === 'stale_source' && op.longReconnect && isRecoverableContentOp(op) &&
      (op.type !== 'stroke' || (!['eraser', 'smudge'].includes(op.tool) && !isWashStroke(op))))
    const base = entries[0]?.op.reviewedSeq
    const content = entries.map(e => e.op).filter(isRecoverableContentOp)
    const { history, visible } = recoveredContent(content, this.pending.values())
    const canFork = base !== undefined && entries.length + history.length === this.pending.size && entries.every(({ op, heldReason, recovery }) =>
      recovery === 'source' && heldReason === 'stale_source' && op.longReconnect &&
      op.reviewedSeq === base && isRecoverableContentOp(op))
    return { entries, history, visible, canSeparate, forkBase: canFork ? base : undefined }
  }

  private forking = false

  async forkHeldChanges(create: (id: string, throughSeq: number) => Promise<string>) {
    const { entries, history, visible, forkBase, ordered } = this.heldChanges()
    const sources = [...entries, ...history]
    const active = () => !this.disposed && this.canSend?.() !== false && this.disconnectedAt === undefined
    if (this.forking || !active() || forkBase === undefined) return
    this.forking = true
    try {
      const roomId = await create(this.roomId, forkBase)
      if (!roomId || roomId === this.roomId) throw new Error('Invalid recovery room')
      if (!active() || this.heldChanges().forkBase !== forkBase ||
          sources.length !== this.pending.size || sources.some(e => this.pending.get(e.op.id) !== e)) return
      const next: OutboxEntry[] = []
      if (ordered) {
        // A peer may have edited the source before some of our own edits
        // were accepted. Those edits are absent from the cloned prefix.
        const edits = sources.sort(inCreationOrder).flatMap(e => [...(e.forkPrefix ?? []), e.op])
        const ids = new Map(edits.map(op => [op.id, crypto.randomUUID()]))
        for (const edit of edits) {
          const op = atReview(edit, forkBase)
          op.id = ids.get(edit.id)!
          if (op.type === 'operation_undo' || op.type === 'operation_redo') {
            op.targetOpId = ids.get(op.targetOpId)!
          }
          delete op.longReconnect
          next.push({ op, roomId, attempts: 0, nextRetryAt: 0, order: next.length + 1,
            disconnectedAt: this.now(), offlineBase: offlineReviewBase(op) })
        }
      }
      for (const op of visible.sort((a, b) => a.timestamp - b.timestamp)) {
        const copy = { ...op, id: crypto.randomUUID() }
        delete copy.longReconnect
        next.push({ op: copy, roomId, attempts: 0, nextRetryAt: 0, recovery: 'replacement', after: next.at(-1)?.op.id })
      }
      const won = await this.storage.replace(sources, next)
      if (this.disposed) return
      for (const { op } of sources) {
        this.waitingHistory.delete(op.id)
        this.stalled.delete(op.id)
        this.pending.delete(op.id)
      }
      this.onPendingChange?.(this.pending.size, this.stalled.size)
      if (!won) { await this.resendAll(); return }
      return roomId
    } finally { this.forking = false }
  }

  separateHeldChanges() {
    if (this.forking) return
    if (this.disposed || this.canSend?.() === false || this.disconnectedAt !== undefined) return
    const { entries, canSeparate } = this.heldChanges()
    if (!canSeparate) return
    for (const entry of entries) {
      if (isRecoverableContentOp(entry.op)) this.batch?.add(entry, entry.op)
    }
  }

  get pendingCount(): number { return this.pending.size }
  get stalledCount(): number { return this.stalled.size }

  /** (#176, ADR 014 §4) Resolves once nothing is still trying to go out —
   *  every entry either confirmed or stalled — or after `timeoutMs`,
   *  whichever comes first. A page turn waits on this before it asks the
   *  server to move the socket: an operation carries no board of its own, so
   *  one still on the wire when the socket moves would be recorded against
   *  the *next* board.
   *
   *  Bounded on purpose. With the connection down the queue never drains, and
   *  a person who wants the next page should not be held on this one for it:
   *  once this instance is disposed its entries stay persisted under their
   *  own board and go out the next time that board is opened (see dispose),
   *  so switching with work still queued delays it rather than losing it.
   *  Stalled entries count as settled for the same reason — they are not going
   *  anywhere until a resendAll, and that is a reconnect's business. */
  whenIdle(timeoutMs: number): Promise<void> {
    if (this.isIdle()) return Promise.resolve()
    return new Promise(resolve => {
      const timer = setTimeout(() => { this.idleWaiters.delete(finish); resolve() }, timeoutMs)
      const finish = () => { clearTimeout(timer); resolve() }
      this.idleWaiters.add(finish)
    })
  }

  private isIdle(): boolean {
    return this.disposed || this.pending.size === this.stalled.size
  }

  private readonly idleWaiters = new Set<() => void>()

  /** Called wherever the pending/stalled counts move — the same moments
   *  `onPendingChange` fires. */
  private settleIdleWaiters(): void {
    if (!this.isIdle() || this.idleWaiters.size === 0) return
    const waiters = [...this.idleWaiters]
    this.idleWaiters.clear()
    for (const finish of waiters) finish()
  }

  /** (#358) Retires this queue when its room is left. After this nothing it
   *  holds is sent, and none of its callbacks fire again.
   *
   *  Scoping storage by room was only half of "one room's unsent work stays
   *  out of the next room". Room builds one Outbox per room id but never
   *  unmounts between rooms (`/room/:id` is one route, one component), so
   *  without this the previous room's instance stayed alive with its retry
   *  timers armed — and its `send` closes over the *shared* socket ref, which
   *  by then has joined the next room. An operation carries no room of its
   *  own, so the server recorded whatever arrived against the room the socket
   *  was in: the original bug, reached through the live queue instead of
   *  through IndexedDB.
   *
   *  The work is not lost and is deliberately not flushed here — every entry
   *  is already persisted under its own `roomId`, so opening that room again
   *  loads and sends it (see loadPersisted). Timers are not cancelled either,
   *  because `schedule` is a seam with no handle to cancel: the callbacks
   *  still fire and `attempt` turns them into no-ops, which costs one dead
   *  function call per stranded entry and keeps the seam a one-liner.
   *
   *  `onPendingChange` must stop firing too, not merely stop being useful:
   *  it drives the "N unsent" counter of whichever room is now on screen, so
   *  a retiring queue reporting its own leftovers would make the new room
   *  claim work it never had. */
  dispose(): void {
    this.disposed = true
    this.batch?.reset()
    this.successors.clear()
    this.waitingGestures.clear()
    this.waitingHistory.clear()
    this.retries.clear()
    this.waiting.length = 0
    this.pending.clear()
    this.stalled.clear()
    this.settleIdleWaiters()
  }

  private readonly accepted = new Map<number, string>()

  isUndoingLayer(id: string) {
    for (const entry of this.pending.values()) if (entry.undoLayerId === id) return true
    return false
  }

  captureApplied(applied: ReadonlySet<string>) {
    return [...this.pending.keys()].filter(id => applied.has(id))
  }

  private reviewedOperation({ op, reviewedIds }: OutboxEntry) {
    if (op.type !== 'layer_delete' || op.visibleSeq === undefined || !reviewedIds?.length) return op
    // Only traverse the contiguous ACKs of optimistic edits already visible
    // when the dialog opened. A peer or a different tab leaves a gap.
    const seen = new Set(reviewedIds)
    let seq = op.visibleSeq
    while (this.accepted.has(seq + 1) && seen.has(this.accepted.get(seq + 1)!)) seq++
    return seq === op.visibleSeq ? op : atReview(op, seq)
  }

  /** Queues `op` and makes the first send attempt immediately. Persisting it
   *  is best-effort and never gates the send (#296). */
  async enqueue(op: Operation, context?: Pick<OutboxEntry, 'undoLayerId' | 'reviewedIds'>): Promise<void> {
    if (this.disposed) return
    if (this.durableWrites.has(op.id)) throw new Error('outbox: durable operation already being written')
    if (this.visibleSeq && op.reviewedSeq === undefined) op = { ...op, reviewedSeq: this.visibleSeq() }
    const now = this.now()
    const disconnectedAt = this.disconnectedAt ?? (this.canSend && !this.canSend() ? now : undefined)
    const entry: OutboxEntry = { op, roomId: this.roomId, attempts: 0, nextRetryAt: now,
      ...(disconnectedAt === undefined ? context : { disconnectedAt, offlineBase: offlineReviewBase(op), order: ++this.order }) }
    if (entry.offlineBase !== undefined) this.reviews.add(op.id)
    this.pending.set(op.id, entry)
    this.onPendingChange?.(this.pending.size, this.stalled.size)
    await this.persist(entry)
    this.attempt(op.id)
  }

  /** Experimental durable handoff: unlike enqueue, storage failure is fatal.
   * Once put resolves the caller may release its copy, even if this room was
   * disposed while the write was in flight: a later hydrate owns the entry. */
  async enqueueDurable(op: Operation): Promise<void> {
    if (this.disposed) throw new Error('outbox: disposed')
    if (this.pending.has(op.id) || this.durableWrites.has(op.id)) throw new Error('outbox: duplicate durable operation')
    this.durableWrites.add(op.id)
    const entry: OutboxEntry = { op, roomId: this.roomId, attempts: 0, nextRetryAt: this.now() }
    try {
      await this.storage.put(entry)
      if (this.disposed) return
      this.pending.set(op.id, entry)
      this.onPendingChange?.(this.pending.size, this.stalled.size)
      this.attempt(op.id)
    } finally {
      this.durableWrites.delete(op.id)
    }
  }

  /** Atomically transfer all target layers of one generator input batch. */
  async enqueueDurableBatch(ops: readonly Operation[]): Promise<void> {
    if (this.disposed || !ops.length) throw new Error('outbox: disposed or empty batch')
    const ids = new Set(ops.map(op => op.id))
    if (ids.size !== ops.length || ops.some(op => this.pending.has(op.id) || this.durableWrites.has(op.id))) throw new Error('outbox: duplicate durable operation')
    for (const id of ids) this.durableWrites.add(id)
    const entries = ops.map(op => ({ op, roomId: this.roomId, attempts: 0, nextRetryAt: this.now() }))
    try {
      await this.storage.putMany(entries)
      if (this.disposed) return
      for (const entry of entries) this.pending.set(entry.op.id, entry)
      this.onPendingChange?.(this.pending.size, this.stalled.size)
      for (const entry of entries) this.attempt(entry.op.id)
    } finally { for (const id of ids) this.durableWrites.delete(id) }
  }

  /** Stage a generator batch without sending it. History must be installed
   * before release; the durable flag also survives a crash or reload. */
  async stageGeneratorBatch(ops: readonly Operation[]): Promise<void> {
    if (this.disposed || !ops.length) throw new Error('outbox: disposed or empty batch')
    const ids = new Set(ops.map(op => op.id))
    const existing = ops.map(op => this.pending.get(op.id))
    if (existing.every((entry, i) => entry?.generatorHistoryPending && JSON.stringify(entry.op) === JSON.stringify(ops[i]))) return
    if (ids.size !== ops.length || ops.some(op => this.pending.has(op.id) || this.durableWrites.has(op.id))) throw new Error('outbox: duplicate durable operation')
    for (const id of ids) this.durableWrites.add(id)
    const entries: OutboxEntry[] = ops.map(op => ({ op, roomId: this.roomId, attempts: 0, nextRetryAt: this.now(), generatorHistoryPending: true }))
    try {
      await this.storage.putMany(entries)
      if (this.disposed) return
      for (const entry of entries) { this.pending.set(entry.op.id, entry); this.stalled.add(entry.op.id) }
      this.onPendingChange?.(this.pending.size, this.stalled.size)
    } finally { for (const id of ids) this.durableWrites.delete(id) }
  }

  /** Call after hydrate to reconstruct history before releasing staged input. */
  stagedGeneratorOperations(): readonly Operation[] {
    return [...this.pending.values()].filter(entry => entry.generatorHistoryPending && !this.generatorHistoryInstalled.has(entry.op.id)).map(entry => entry.op)
  }

  /** Release only after the caller installed every operation into local history. */
  async releaseGeneratorBatch(ids: readonly string[]): Promise<void> {
    if (this.disposed || !ids.length || new Set(ids).size !== ids.length) throw new Error('outbox: invalid generator release')
    const entries = ids.map(id => this.pending.get(id))
    if (entries.some(entry => !entry || !entry.generatorHistoryPending || entry.generatorTerminalReject !== undefined || this.durableWrites.has(entry.op.id))) throw new Error('outbox: generator batch is not staged')
    // Do not clear the durable flag: the installed log belongs to this page
    // lifetime. A reload must reconstruct it again before another send.
    for (const id of ids) { this.generatorHistoryInstalled.add(id); this.stalled.delete(id) }
    this.onPendingChange?.(this.pending.size, this.stalled.size)
    for (const id of ids) this.attempt(id)
  }

  /** (#313) Pulls a previous page load's unconfirmed work into the live
   *  queue *without* attempting to send any of it.
   *
   *  `resendAll` already does this as a side effect, but it may only run
   *  once a join has succeeded (#298's canSend gate) — and the moment the
   *  count matters most is exactly when that hasn't happened and can't:
   *  opening a room with no connection. Separating the load lets the offline
   *  screen say how much work is waiting instead of leaving the user to
   *  guess whether any of it survived. */
  async hydrate(strict = false): Promise<void> {
    await this.loadPersisted(strict)
    if (this.disposed) return
    this.onPendingChange?.(this.pending.size, this.stalled.size)
  }

  private async loadPersisted(strict = false): Promise<void> {
    // Checked again *after* the read below, not only here: a room switch is
    // exactly the kind of thing that happens while an IndexedDB read is in
    // flight, and repopulating `pending` after dispose would undo it (#358).
    if (this.disposed) return
    try {
      // Scoped to this room (#358). Everything queued for a *different* room
      // stays exactly where it is — durable, unsent, and waiting for that room
      // to be opened again, which is the only place it can legally go.
      const persisted = await this.storage.getAll(this.roomId)
      if (this.disposed) return
      for (const entry of persisted.sort(inCreationOrder)) {
        if (!this.pending.has(entry.op.id) && !this.durableWrites.has(entry.op.id)) {
          this.order = Math.max(this.order, entry.order ?? 0)
          this.pending.set(entry.op.id, entry)
          if (entry.heldReason || entry.recovery === 'blocked' || entry.generatorTerminalReject !== undefined || (entry.generatorHistoryPending && !this.generatorHistoryInstalled.has(entry.op.id))) this.stalled.add(entry.op.id)
        }
      }
    } catch (err) {
      // Nothing to recover from a broken store, but everything queued in
      // this session still has to go out.
      if (strict) throw err
      console.error('outbox: could not read persisted queue', err)
    }
  }

  /** Re-attempts every operation still in the queue — call once on every
   *  reconnect (a fresh socket connection means any attempt in flight on
   *  the old one is moot, whether or not it actually reached the server;
   *  the dedup check above is exactly what makes resending safe).
   *
   *  Also the point where a previous page load's unconfirmed work is
   *  recovered from storage: anything durable that this instance doesn't
   *  already know about joins the queue. */
  async resendAll(): Promise<void> {
    await this.loadPersisted()
    if (this.disposed) return
    // Re-arms anything that gave up: a reconnect (or a completed join) is
    // exactly the change of circumstances that could make it succeed now.
    this.stalled.clear()
    this.reviews.clear()
    const rejoined = !this.canSend || this.canSend()
    const now = this.now()
    for (const entry of this.pending.values()) {
      if (!entry.recovery && entry.offlineBase !== undefined) this.reviews.add(entry.op.id)
      const since = entry.disconnectedAt ?? this.disconnectedAt
      if (rejoined && since !== undefined && now - since > 60_000 && !entry.recovery &&
          isRecoverableContentOp(entry.op)) {
        entry.op = { ...entry.op, longReconnect: true }
      }
      if (entry.heldReason || entry.recovery === 'blocked' || entry.generatorTerminalReject !== undefined || (entry.generatorHistoryPending && !this.generatorHistoryInstalled.has(entry.op.id))) this.stalled.add(entry.op.id)
      else entry.attempts = 0
    }
    this.onPendingChange?.(this.pending.size, this.stalled.size)
    if (rejoined) {
      this.disconnectedAt = undefined
      // An edit made after hydration may already be waiting. Replay the
      // older persisted edits first, including any layer it depends on.
      this.waiting.length = 0
      this.retries.clear()
    }
    for (const opId of [...this.pending.keys()]) this.attempt(opId)
  }

  private markStored(id: string) {
    if (this.unmirrored.delete(id) && !this.unmirrored.size && !this.disposed) this.onStorageBlocked?.(false)
  }

  async retryStorage() {
    for (const id of [...this.unmirrored]) {
      const entry = this.pending.get(id)
      if (!entry || this.disposed) continue
      try { await this.storage.put(entry) } catch { return }
      this.markStored(id)
    }
  }

  private async persist(entry: OutboxEntry): Promise<void> {
    try {
      await this.storage.put(entry)
      this.markStored(entry.op.id)
    } catch (err) {
      if (this.disposed || !this.pending.has(entry.op.id)) return
      if (!this.unmirrored.size) this.onStorageBlocked?.(true)
      this.unmirrored.add(entry.op.id)
      // Durability across reloads is lost for this operation; delivery is
      // not. Never rethrow — see `pending`'s doc comment.
      console.error('outbox: could not persist operation', entry.op.id, err)
    }
  }

  private attempt(opId: string): void {
    // Where a scheduled retry of a retired queue dies (#358) — see dispose on
    // why the timers themselves are left to fire.
    if (this.disposed) return
    if (this.inFlight.has(opId) || this.stalled.has(opId)) return
    if (!this.waiting.includes(opId)) this.waiting.push(opId)
    this.pump()
  }

  /** Starts as many queued attempts as MAX_CONCURRENT_SENDS allows. Parks
   *  the whole queue while `canSend` says the socket cannot record anything
   *  yet — entries stay in `waiting`, and the resendAll that follows a
   *  successful join releases them. */
  private pump(): void {
    if (this.disposed || this.disconnectedAt !== undefined) return
    while (this.inFlight.size < MAX_CONCURRENT_SENDS && this.waiting.length > 0) {
      if (this.exclusiveInFlight || (this.canSend && !this.canSend())) return
      const first = this.pending.get(this.waiting[0]!)
      if (first?.reviewedIds?.length && this.inFlight.size) return
      const next = first?.op
      const history = next?.type === 'operation_undo' || next?.type === 'operation_redo'
      if (history && (this.inFlight.size || this.retries.has(next.targetOpId))) return
      // Serialize the prefix leading up to a reviewed edit. Only our own
      // contiguous ACKs are evidence that its review cursor can advance.
      if (this.reviews.size && (this.inFlight.size || this.retries.size)) return
      if (next && this.retries.has(next.id)) return
      const opId = this.waiting.shift()!
      const entry = this.pending.get(opId)
      if (!entry || this.inFlight.has(opId) || this.stalled.has(opId)) continue
      if (this.recovery && entry.op.userId !== this.recovery.author()) {
        this.stallChain(opId)
        this.settleIdleWaiters()
        this.onPendingChange?.(this.pending.size, this.stalled.size)
        continue
      }
      // A refused stroke may be recovered with a different id. Its offline
      // history must wait for the verdict, even when sends run concurrently.
      const op = entry.op
      if (this.recovery && (op.type === 'operation_undo' || op.type === 'operation_redo')
          && this.pending.has(op.targetOpId) && isRecoverableContentOp(this.pending.get(op.targetOpId)!.op)) {
        if (this.stalled.has(op.targetOpId)) this.stalled.add(opId)
        this.waitingHistory.add(opId)
        continue
      }
      if (entry.recovery) {
        if (entry.heldReason || !this.recovery || entry.op.userId !== this.recovery.author() || entry.recovery === 'blocked') {
          this.stallChain(opId)
          this.onPendingChange?.(this.pending.size, this.stalled.size)
          this.settleIdleWaiters()
          continue
        }
        if (entry.recovery === 'source') {
          if (isRecoverableContentOp(entry.op)) {
            this.recoverSource(entry)
            continue
          }
          // Legacy clears can still be parked here by a previous build.
          if (entry.op.type !== 'layer_clear') continue
        }
        if (entry.after && this.pending.has(entry.after)) {
          this.successors.set(entry.after, opId)
          if (this.stalled.has(entry.after)) {
            this.stallChain(opId)
            this.onPendingChange?.(this.pending.size, this.stalled.size)
            this.settleIdleWaiters()
          }
          continue
        }
      }
      if (history || this.reviews.size) this.exclusiveInFlight = opId
      this.inFlight.add(opId)
      void this.runAttempt(opId)
    }
  }

  // The quiet timer can expire between replies for two chunks. Wait for
  // all verdicts before handing a gesture and its Undo to the batcher.
  private recoverGesture(op: Operation): void {
    if (!this.batch || op.type !== 'stroke' || !op.strokeId || op.userId !== this.recovery?.author()) return
    const sources: OutboxEntry[] = []
    for (const entry of this.pending.values()) {
      const part = entry.op
      if (part.type !== 'stroke' || part.strokeId !== op.strokeId || part.userId !== op.userId) continue
      if (!entry.recovery) {
        this.waitingGestures.add(op.strokeId)
        return
      }
      if (entry.recovery === 'source' && !entry.heldReason) sources.push(entry)
    }
    this.waitingGestures.delete(op.strokeId)
    for (const entry of sources) {
      if (entry.op.type === 'stroke') this.batch.add(entry, entry.op)
    }
  }

  private recoverSource(entry: OutboxEntry): void {
    const { op } = entry
    if (op.type === 'stroke' && op.strokeId) this.recoverGesture(op)
    else if (isRecoverableContentOp(op)) this.batch?.add(entry, op)
  }

  // A dependent copy cannot make progress until its predecessor does.
  // Include it in the stalled count so leaving a board need not time out.
  private stallChain(id: string): void {
    let current: string | undefined = id
    while (current && this.pending.has(current) && !this.stalled.has(current)) {
      this.stalled.add(current)
      for (const id of this.waitingHistory) {
        const op = this.pending.get(id)?.op
        if ((op?.type === 'operation_undo' || op?.type === 'operation_redo') && op.targetOpId === current) this.stalled.add(id)
      }
      current = this.successors.get(current)
    }
  }

  private async checkpoint(entry: OutboxEntry, seq: number) {
    const ids = this.reviews.values()
    let nextId = ids.next().value
    if (nextId === entry.op.id) nextId = ids.next().value
    const next = nextId && this.pending.get(nextId)
    if (!next || next.offlineBase === undefined || next.op.userId !== entry.op.userId) return false
    const base = Math.max(next.offlineBase, entry.offlineBase ?? 0)
    if (seq <= base) return false
    const advanced = seq === base + 1
      ? { ...next, offlineBase: seq, op: atReview(next.op, seq) }
      : { ...next, offlineBase: base, op: atReview(next.op, base),
          forkPrefix: [...(next.forkPrefix ?? []), ...(entry.forkPrefix ?? []), entry.op] }
    // A restart must see either the predecessor (safe to resend by ID)
    // or its proof, never a later destructive edit with an unproved head.
    if (!await this.storage.replace([entry, next], [advanced])) return false
    if (!this.disposed) this.pending.set(next.op.id, advanced)
    return true
  }

  private async holdReview(entry: OutboxEntry, reason: RejectReason) {
    const pending = [...this.pending.values()]
    const entries = pending.slice(pending.indexOf(entry))
      .filter(e => e.op.userId === entry.op.userId && !e.recovery && !e.generatorHistoryPending && !e.generatorTerminalReject)
    const held = entries.map(e => ({ ...e, recovery: 'blocked' as const, heldReason: reason, offlineBase: entry.offlineBase ?? entry.op.reviewedSeq }))
    if (!await this.storage.replace(entries, held)) throw new Error('Review queue changed')
    if (this.disposed) return
    for (const change of held) {
      this.pending.set(change.op.id, change)
      this.reviews.delete(change.op.id)
      this.stalled.add(change.op.id)
    }
    this.onReviewHeld?.(held.map(e => e.op), reason)
    this.onPendingChange?.(this.pending.size, this.stalled.size)
    this.settleIdleWaiters()
  }

  private async runAttempt(opId: string): Promise<void> {
    // `inFlight` must stay set for this entry's *entire* duration — getAll,
    // the (potentially slow) send, and settling — not just the initial
    // lookup: clearing it any earlier would let resendAll (or another
    // enqueue racing it) start a fully redundant second send while the
    // first is still genuinely in flight, not just "not yet started".
    try {
      const entry = this.pending.get(opId)
      if (!entry) return // already settled (by this attempt's own earlier sibling, or resendAll racing enqueue)

      try {
        const result: SendResult = entry.op.type === 'layer_clear' && entry.recovery
          ? { ok: false, reason: 'stale_clear' }
          : await this.send(this.reviewedOperation(entry))
        // (#358) The room was left while this was on the wire. Whatever the
        // server made of it, this queue no longer speaks for anybody: don't
        // clear the durable copy and don't report a settlement to a UI that
        // has moved to another room. The entry stays persisted under its own
        // roomId and goes out again — deduped by id — when that room is next
        // opened.
        if (this.disposed || this.canSend && !this.canSend()) return
        // (#298, #495) Some rejections aren't verdicts on the operation —
        // the socket hadn't joined yet, or the server threw while recording.
        // Treat those exactly like a timeout: back off and try again, rather
        // than discarding work over a failure the user had no part in.
        //
        // (#495) The list is the contract's, not ours: which rejections are
        // final is a property of the reason, and keeping the judgement here
        // is how the next transient reason gets silently treated as final and
        // costs somebody a stroke.
        if (!result.ok && isTransientReject(result.reason)) throw new Error(result.reason)
        if (!result.ok && !entry.recovery && (entry.offlineBase !== undefined ||
            (this.reviews.size && result.reason === 'stale_source' && entry.disconnectedAt !== undefined &&
             entry.op.reviewedSeq !== undefined))) {
          await this.holdReview(entry, result.reason)
          return
        }
        if (!result.ok && entry.op.type === 'stroke' && entry.op.generatorInput264 !== undefined) {
          // Persist the verdict before reporting it. Never discard the source
          // events: the experimental replay path may need manual recovery.
          const rejected = { ...entry, generatorTerminalReject: result.reason }
          await this.storage.put(rejected)
          if (this.disposed) return
          this.pending.set(opId, rejected)
          this.stallChain(opId)
          this.onSettled?.(entry.op, result)
          this.onStalled?.(entry.op)
          this.onPendingChange?.(this.pending.size, this.stalled.size)
          this.settleIdleWaiters()
          return
        }
        if (!result.ok && (entry.recovery === 'replacement' ||
          (!entry.recovery && (this.retainRejected || entry.op.longReconnect) && shouldRetain(entry.op, result.reason)))) {
          const automatic = result.reason === 'target_gone' && isRecoverableContentOp(entry.op) && !!this.recovery
          const saved: OutboxEntry = { ...entry, recovery: entry.recovery ? 'blocked' : 'source',
            ...(!automatic ? { heldReason: result.reason } : {}) }
          const stored = this.unmirrored.has(opId)
            ? await this.storage.put(saved).then(() => true)
            : await this.storage.replace([entry], [saved])
          if (this.disposed) return
          this.markStored(opId)
          if (!stored) {
            this.pending.delete(opId)
            void this.resendAll()
            return
          }
          this.pending.set(opId, saved)
          if (this.canSend && !this.canSend()) return
          this.onSettled?.(entry.op, result)
          if (automatic && saved.recovery === 'source' && entry.op.userId === this.recovery?.author() && isRecoverableContentOp(entry.op)) {
            this.recoverSource(saved)
          } else {
            this.stallChain(opId)
            if (!saved.heldReason) this.onStalled?.(entry.op)
            this.onPendingChange?.(this.pending.size, this.stalled.size)
            this.settleIdleWaiters()
          }
          return
        }
        if (result.ok && !entry.recovery) {
          this.accepted.set(result.seq, opId)
          if (this.accepted.size > 512) this.accepted.delete(this.accepted.keys().next().value!)
        }
        const replaced = result.ok && this.reviews.size > 0 && await this.checkpoint(entry, result.seq)
        if (this.disposed) return
        this.reviews.delete(opId)
        this.pending.delete(opId)
        this.markStored(opId)
        if (this.batch && entry.op.type === 'stroke' && entry.op.strokeId && !entry.recovery &&
            this.waitingGestures.has(entry.op.strokeId)) this.recoverGesture(entry.op)
        if (result.ok && entry.report) this.recovery?.complete(entry.report)
        const successor = this.successors.get(opId)
        this.successors.delete(opId)
        if (successor) this.attempt(successor)
        for (const id of this.waitingHistory) {
          const history = this.pending.get(id)?.op
          if (history && (history.type === 'operation_undo' || history.type === 'operation_redo') && history.targetOpId === opId) {
            this.waitingHistory.delete(id)
            this.attempt(id)
          }
        }
        // Settle against this board before yielding to IndexedDB. A page turn
        // during deletion must neither invoke the next board's refs nor lose
        // a definitive target_gone recovery payload.
        this.onSettled?.(entry.op, result)
        if (!this.disposed) {
          this.onPendingChange?.(this.pending.size, this.stalled.size)
          this.settleIdleWaiters()
        }
        try {
          if (!replaced) await this.storage.delete(opId)
        } catch (err) {
          // Worst case a settled operation is re-sent after a reload and the
          // server dedups it by id — see the class doc comment.
          console.error('outbox: could not clear persisted operation', opId, err)
        }
      } catch {
        if (this.disposed) return
        entry.attempts += 1
        // Never overwrite another tab's committed recovery with a stale retry.
        if (!this.recovery || this.unmirrored.has(opId)) await this.persist(entry)
        if (this.disposed || this.canSend && !this.canSend()) return
        if (entry.attempts >= MAX_ATTEMPTS) {
          // Stop retrying on our own — but keep it queued and persisted, so
          // the next reconnect/join gets to try again rather than the work
          // being thrown away. See MAX_ATTEMPTS.
          this.stallChain(opId)
          this.onStalled?.(entry.op)
          if (!this.disposed) {
            this.onPendingChange?.(this.pending.size, this.stalled.size)
            this.settleIdleWaiters()
          }
          return
        }
        const delay = Math.min(INITIAL_BACKOFF_MS * 2 ** (entry.attempts - 1), MAX_BACKOFF_MS)
        entry.nextRetryAt = this.now() + delay
        // A retry of the target must precede its waiting Undo. A retry of
        // Undo itself keeps its slot. Rejoining invalidates old timers.
        if (this.exclusiveInFlight === opId) this.waiting.unshift(opId)
        const retry = () => {
          if (this.disposed || this.retries.get(opId) !== retry) return
          this.retries.delete(opId)
          if (!this.waiting.includes(opId)) this.waiting.unshift(opId)
          this.pump()
        }
        this.retries.set(opId, retry)
        this.schedule(retry, delay)
      }
    } finally {
      if (this.exclusiveInFlight === opId) this.exclusiveInFlight = undefined
      this.inFlight.delete(opId)
      this.pump()
    }
  }
}
