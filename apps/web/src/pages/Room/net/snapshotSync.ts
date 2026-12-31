import { saveBoardThumbnail } from '../../../lib/browser/boardThumbnail'
import { useRoomStore } from '../../../stores/roomStore'
import { isBoardObserver } from '../observerMode'
import type { LayerState, RouteResponse } from '@grafetto/shared'
import { SNAPSHOT_SEQ_INTERVAL } from '@grafetto/shared'
import type { PencilEngineAPI } from '../../../engine'
import { api, apiResponse, ApiError } from '../../../lib/api/api'
import { reportInvariant } from '../../../lib/observability/reportInvariant'
import { encodeTileManifest, manifestHashes } from './snapshotTiles'
import { snapshotBase64 } from './snapshotBase64'
import { compressSnapshot } from './snapshotCompression'

const SNAPSHOT_INDEX_TIMEOUT_MS = 5000
// Leaves room for base64 overhead under the 2 MiB upload cap even with PNG fallback.
export const BOARD_PREVIEW_MAX_SIDE = 600

/** Optional reconciliation must not keep bootstrap admission locked forever.
 * Race the whole response/body read, even if a transport ignores its abort.
 * Only the winning result reaches the caller's coverage mutation. */
async function firstSnapshotIndex(roomId: string, owner: { client: string; lease?: string }): Promise<RouteResponse<'GET /api/rooms/:roomId/snapshots/index'> | null> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new DOMException('Snapshot index deadline exceeded', 'TimeoutError'))
    }, SNAPSHOT_INDEX_TIMEOUT_MS)
  })
  try {
    const request = apiResponse('GET /api/rooms/:roomId/snapshots/index', { params: { roomId } }, { signal: controller.signal, headers: { 'X-Snapshot-Client': owner.client } })
      .then(response => {
        if (!controller.signal.aborted) owner.lease = response.headers?.get('X-Snapshot-Lease') ?? undefined
        return response.status === 204 ? null : response.json() as Promise<RouteResponse<'GET /api/rooms/:roomId/snapshots/index'>>
      })
    return await Promise.race([request, deadline])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/** New physical metadata is optional during mixed-version rollout. Validate
 * the whole new array; malformed metadata retains the legacy selected-index law. */
function firstStoredCoverage(index: RouteResponse<'GET /api/rooms/:roomId/snapshots/index'> | null): readonly { layerId: string; seq: number }[] {
  const stored = index?.storedCoverage
  return Array.isArray(stored) && stored.every(entry => entry !== null && typeof entry === 'object'
    && typeof entry.layerId === 'string' && entry.layerId.length > 0 && entry.layerId.length <= 100
    && Number.isSafeInteger(entry.seq) && entry.seq > 0)
    ? stored : index?.layers ?? []
}

type EncodedSnapshotLayers = Readonly<Record<string, string>>

async function encodeSnapshotLayers(layers: Map<string, Uint8Array>, workerCompression: boolean, reusable?: Map<string, Set<string>>): Promise<EncodedSnapshotLayers> {
  const encoded: Record<string, string> = {}
  for (const [layerId, raw] of layers) {
    encoded[layerId] = reusable ? await encodeTileManifest(raw, reusable.get(layerId)) : await snapshotBase64(await compressSnapshot(raw, workerCompression))
  }
  return Object.freeze(encoded)
}

/** (#371/#374) One gzipped `encodeLayerTiles` payload per layer, keyed by
 *  layerId — the server stores each as its own row, at its own coverage. There
 *  is no room-level bundle: sending the layers separately is what lets a layer
 *  be left out without that absence reading as "this layer is empty", which is
 *  the loss #369 was. */
async function uploadSnapshot(
  roomId: string, seq: number, layerState: LayerState, layers: Map<string, Uint8Array>,
  onUploadFailed?: (captureRefused: boolean) => Promise<void>,
  workerCompression = false,
  prepared?: Promise<EncodedSnapshotLayers>, lease?: string,
): Promise<boolean> {
  try {
    const encoded = await (prepared ?? encodeSnapshotLayers(layers, workerCompression))
    await api('POST /api/rooms/:roomId/snapshots', { params: { roomId }, body: { seq, layerState, layers: encoded, lease } })
    return true
  } catch (error) {
    // (#627) The one failure worth telling anyone about: the server refusing
    // the structure because it omits layers the log says are alive (#462).
    // That is a client that tried to erase them, and swallowing it with the
    // rest is how it went unseen.
    if (error instanceof ApiError && error.code === 'stale_layer_state') {
      const body = error.body
      const missing: string[] = body && typeof body === 'object' && 'missing' in body && Array.isArray(body.missing)
        ? body.missing.filter((id: unknown): id is string => typeof id === 'string')
        : []
      reportInvariant('snapshot refused by the server — stale layer state', {
        roomId, seq, missingCount: missing.length, missing: missing.join(','),
      })
    }
    if (onUploadFailed) {
      // A transport error may hide a successful server commit too. Reconcile
      // actual coverage before another expensive bootstrap capture.
      try { await onUploadFailed(error instanceof ApiError
        && (error.code === 'not_a_checkpoint_seq' || error.code === 'stale_layer_state')) } catch { /* Retain retry eligibility. */ }
    }
    return false
  }
}

/** #210: room-list preview thumbnail. (#595, ADR 015 §5) Baked by
 *  `engine.bakePreview()` — the same frame as the manual "export PNG" button
 *  (paper baked in), but shrunk on the GPU and read back small, then WebP
 *  (PNG where the browser cannot encode WebP; the server sniffs the format
 *  from the bytes). The old route — full-size exportPNG, decode, 2D-canvas
 *  downscale, re-encode — was a full-sheet readback plus two PNG encodes on
 *  the device that is drawing, too heavy for the class grid's every-few-
 *  seconds cadence. Best-effort: no retry, swallow failures.
 *
 *  Resolves true only when the server stored it. A 429 (the server accepts
 *  one preview per board every few seconds) is an ordinary "not this time",
 *  not an error: false, silently, like any other skipped upload.
 *
 *  Two call sites (#211 epic follow-up): `createSnapshotUploader`'s
 *  `onSeqObserved` below piggybacks it on the same SNAPSHOT_SEQ_INTERVAL
 *  boundary as uploadSnapshot, and Room/index.tsx's unmount cleanup also
 *  calls this directly on room exit. The boundary-only trigger (the
 *  original #210 design — a separate unload hook was discussed and
 *  rejected then) turned out to leave any room under SNAPSHOT_SEQ_INTERVAL
 *  operations with no thumbnail at all, since it never crosses a boundary;
 *  the exit hook guarantees every room gets baked at least once, the first
 *  time anyone leaves it — the boundary path still matters on its own for
 *  long-running rooms so the list preview updates without anyone having to
 *  leave first. */
export async function uploadThumbnail(roomId: string, engine: PencilEngineAPI): Promise<boolean> {
  if (isBoardObserver()) return false
  try {
    const author = useRoomStore.getState().userId
    const preview = await engine.bakePreview(BOARD_PREVIEW_MAX_SIDE)
    if (!preview) return false
    if (author) void saveBoardThumbnail(author, roomId, preview, true)
    const bytes = new Uint8Array(await preview.arrayBuffer())
    await api('POST /api/rooms/:roomId/thumbnail', { params: { roomId }, body: { data: await snapshotBase64(bytes) } })
    // (#176) Reported back so the board strip can refresh the picture of the
    // page just left — thumbnails are not announced over the socket.
    return true
  } catch {
    // Best-effort — see doc comment above. A 429 lands here too: rate-limited
    // is simply "not stored this time", nothing to report or retry.
    return false
  }
}

/** Tracks which SNAPSHOT_SEQ_INTERVAL boundaries this client has already
 *  attempted to bake+upload this session, and bakes+uploads exactly once per
 *  boundary. Call `onSeqObserved` every time the caller's own tracked
 *  "highest seq I've seen" (Room/index.tsx's latestKnownSeqRef) advances —
 *  both for its own acked local operations and for peer_operation — it
 *  detects on its own whether that crossed a new boundary. */
// Bounds retained retry bytes, without imposing a new upload size limit.
const MAX_BOOTSTRAP_RETRY_BYTES = 40 * 1024 * 1024
const BOOTSTRAP_RETRY_BASE_MS = 1000
const BOOTSTRAP_RETRY_MAX_MS = 30_000

export function createSnapshotUploader(roomId: string, options: { workerCompression?: boolean } = {}) {
  const owner = { client: crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-') } as { client: string; lease?: string }
  const reusable = new Map<string, Set<string>>()
  let thumbnailBoundary = 0
  let structureDue = 0
  const firstCovered = new Set<string>()
  const firstBaked = new Set<string>()
  let historyRevision: number | undefined
  let observedInterval = -1
  let recheckAt = Infinity
  const refresh = new Set<string>()
  function reconcile(index: Awaited<ReturnType<typeof firstSnapshotIndex>>, requestedSeq: number) {
    recheckAt = Infinity
    for (const entry of firstStoredCoverage(index)) {
      // A settled repair can itself be invalidated. Revisit only that debt
      // at mid-interval, even when subsequent operations are ordinary ink.
      const midpoint = (observedInterval + 0.5) * SNAPSHOT_SEQ_INTERVAL
      if (requestedSeq < midpoint && entry.seq < midpoint && !index?.layers?.some(l => l.layerId === entry.layerId && l.seq === entry.seq)) {
        recheckAt = midpoint
      }
      firstCovered.add(entry.layerId)
      refresh.delete(entry.layerId)
    }
    for (const id of index?.refreshLayerIds ?? []) {
      firstCovered.delete(id)
      // A clean layer still needs replacement if the newest stored
      // version was invalidated. Unchanged, usable layers need no new bytes.
      if (!index?.layers?.some(layer => layer.layerId === id &&
        layer.seq === index.storedCoverage?.find(entry => entry.layerId === id)?.seq)) refresh.add(id)
    }
  }
  let bootstrap = false
  let bootstrapUploading = false
  let reconciledSeq = -1
  let reconciling = false
  let retryAt = 0
  let failures = 0
  let candidate: {
    engine: PencilEngineAPI
    seq: number
    layerState: LayerState
    layerIds: string[]
    encoded: Promise<EncodedSnapshotLayers>
    retain: boolean
  } | undefined

  return {
    /** Armed by every completed catch-up: existing coverage does not cover newly created layers. */
    requestFirstSnapshot(): void { bootstrap = true },

    /** The caller reads this watermark and structure in the same task as bake.
     * A refused wet/pending layer remains eligible for the next observation. */
    tryFirstSnapshot(seq: number, engine: PencilEngineAPI, layerState: LayerState): void {
      if (!bootstrap || bootstrapUploading || seq <= 0) return
      const interval = Math.floor(seq / SNAPSHOT_SEQ_INTERVAL)
      if (historyRevision !== engine.snapshotHistoryRevision || observedInterval !== interval || seq >= recheckAt) {
        recheckAt = Infinity
        reconciledSeq = -1
        historyRevision = engine.snapshotHistoryRevision
        observedInterval = interval
      }
      // A candidate describes one immutable historical state. Neither newer
      // pixels nor another engine may be silently labelled with its old seq.
      if (candidate && (candidate.engine !== engine || candidate.seq !== seq)) candidate = undefined
      if (Date.now() < retryAt) return
      if (candidate) {
        const uncovered = candidate.layerIds.filter(id => !firstCovered.has(id))
        if (!uncovered.length) { candidate = undefined; return }
        if (uncovered.length !== candidate.layerIds.length) {
          candidate = { ...candidate, layerIds: uncovered, encoded: candidate.encoded.then(encoded =>
            Object.freeze(Object.fromEntries(uncovered.map(id => [id, encoded[id]])))) }
        }
      }
      // Once some index has been reconciled, covered-only activity needs
      // neither another metadata GET nor GPU capture at each new seq.
      // Unknown initial coverage is still reconciled once before deciding.
      if (!candidate && !structureDue && reconciledSeq >= 0 && !Object.values(layerState.items).some(item =>
        item.kind === 'layer' && !firstCovered.has(item.id)
        && (refresh.has(item.id) || engine.isLayerDirty(item.id) || firstBaked.has(item.id)))) return
      // Coverage is per-layer, not a room-wide "snapshot exists" flag.
      // Reconcile BEFORE any GPU capture at a new honest watermark. The
      // asynchronous response never bakes: a later timer re-reads seq/state
      // and all publishing/paint guards, so new pixels cannot receive old seq.
      if (!candidate && (reconciledSeq < 0 || (!owner.lease && reconciledSeq !== seq))) {
        if (reconciling) return
        const revisionAtRequest = historyRevision
        reconciling = true
        void firstSnapshotIndex(roomId, owner).then(index => {
          if (observedInterval !== interval || revisionAtRequest !== historyRevision) return
          reconcile(index, seq)
          if (index && index.seq >= structureDue) structureDue = 0
          reconciledSeq = seq
        }).catch(error => {
          retryAt = Date.now() + (error instanceof ApiError && error.status === 403 ? 60_000 : BOOTSTRAP_RETRY_BASE_MS)
        }).finally(() => { reconciling = false })
        return
      }
      if (!candidate) {
        const known = new Set(Object.keys(layerState.items))
        if (engine.liveLayerIds().some(id => !known.has(id))) return
        const layers = new Map<string, Uint8Array>()
        for (const item of Object.values(layerState.items)) {
          if (item.kind !== 'layer' || firstCovered.has(item.id)) continue
          // A failed upload has already cleared dirty, so firstBaked remains
          // eligible even after a candidate was invalidated or exceeded cap.
          if (!refresh.has(item.id) && !engine.isLayerDirty(item.id) && !firstBaked.has(item.id)) continue
          const baked = refresh.has(item.id) ? engine.bakeNetworkSnapshot(item.id, true) : engine.bakeNetworkSnapshot(item.id)
          if (baked) {
            firstBaked.add(item.id)
            layers.set(item.id, baked)
          }
        }
        if (!layers.size && !structureDue) return
        // Capture the mutable structure now, not after async compression.
        // The retained candidate contains immutable encoded strings only;
        // release raw tile payloads as soon as compression has completed.
        const captured = {
          engine, seq, layerState: structuredClone(layerState), layerIds: [...layers.keys()],
          retain: true, encoded: Promise.resolve({} as EncodedSnapshotLayers),
        }
        captured.encoded = encodeSnapshotLayers(layers, options.workerCompression ?? false, owner.lease && crypto.subtle ? reusable : undefined).then(encoded => {
          // Count UTF-16 conservatively even on engines using Latin-1 strings.
          captured.retain = Object.values(encoded).reduce((bytes, value) => bytes + value.length * 2, 0) <= MAX_BOOTSTRAP_RETRY_BYTES
          return encoded
        }, error => { captured.retain = false; throw error }).finally(() => { layers.clear() })
        candidate = captured
      }
      const captured = candidate
      bootstrapUploading = true
      void uploadSnapshot(roomId, captured.seq, captured.layerState, new Map(), async refused => {
        reusable.clear()
        if (owner.lease) captured.retain = false
        if (refused) captured.retain = false // stale watermark/structure needs a new honest capture
        const index = await firstSnapshotIndex(roomId, owner)
        reconcile(index, captured.seq)
      }, options.workerCompression, captured.encoded, owner.lease).then(ok => {
        if (ok) {
          if (structureDue <= captured.seq) structureDue = 0
          for (const id of captured.layerIds) { firstCovered.add(id); firstBaked.delete(id); refresh.delete(id) }
          if (owner.lease) {
            void captured.encoded.then(encoded => {
              for (const [layer, data] of Object.entries(encoded)) {
                if (data.startsWith('t1:')) reusable.set(layer, manifestHashes(data))
              }
            })
            reconciledSeq = -1
          }
          owner.lease = undefined
          candidate = undefined
          failures = 0
          retryAt = 0
        } else {
          failures++
          retryAt = Date.now() + Math.min(BOOTSTRAP_RETRY_MAX_MS,
            BOOTSTRAP_RETRY_BASE_MS * 2 ** Math.min(failures - 1, 5))
          if (!captured.retain || captured.layerIds.every(id => firstCovered.has(id))) candidate = undefined
        }
      }).finally(() => { bootstrapUploading = false })
    },
    onSeqObserved(previousSeq: number, newSeq: number, engine: PencilEngineAPI, layerState: LayerState): void {
      const fromBoundary = Math.floor(previousSeq / SNAPSHOT_SEQ_INTERVAL)
      const toBoundary = Math.floor(newSeq / SNAPSHOT_SEQ_INTERVAL)
      if (toBoundary <= fromBoundary) return
      const boundarySeq = toBoundary * SNAPSHOT_SEQ_INTERVAL
      if (!boundarySeq || boundarySeq <= thumbnailBoundary) return
      const known = new Set(Object.keys(layerState.items))
      const missing = engine.liveLayerIds().filter(id => !known.has(id))
      if (missing.length) {
        reportInvariant('snapshot upload refused — layer state omits live layers', {
          roomId, seq: newSeq, missing: missing.join(','), known: [...known].join(','),
        })
        return
      }
      thumbnailBoundary = boundarySeq
      bootstrap = true
      structureDue = boundarySeq
      reconciledSeq = -1
      void uploadThumbnail(roomId, engine)
    },
  }
}
