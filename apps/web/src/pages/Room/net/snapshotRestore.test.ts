import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LayerState, Operation } from '@grafetto/shared'

import { compressLayerTiles, encodeLayerTiles, type SnapshotTile } from '../../../engine/src/oplog/snapshotCodec'
import {
  fetchHistoryPage, HISTORY_PAGE_LIMIT, restoreLatestSnapshot,
  SNAPSHOT_BLOB_CONCURRENCY, SNAPSHOT_FETCH_ATTEMPTS, walkHistoryBackward,
} from './snapshotRestore'

// (#467) Counts inflations so a test can prove they are interleaved with the
// engine handover rather than all done up front. That ordering *is* the fix —
// room F4uw21Ob inflates to 431 MiB across ten layers, and holding them at
// once is what killed the tab on iPadOS — so it needs an assertion that fails
// when someone innocently restores the `Promise.all`.
const { decompressions } = vi.hoisted(() => ({ decompressions: { count: 0 } }))
vi.mock('../../../engine/src/oplog/snapshotCodec', async importActual => {
  const actual = await importActual<typeof import('../../../engine/src/oplog/snapshotCodec')>()
  return {
    ...actual,
    decompressLayerTiles: async (bytes: Uint8Array) => {
      decompressions.count++
      return actual.decompressLayerTiles(bytes)
    },
  }
})

const originalFetch = global.fetch
afterEach(() => { global.fetch = originalFetch })

/** (#427) A restore is now an index request plus one blob request per layer,
 *  so the mock has to route by URL rather than answer everything the same. */
function mockRestoreFetch(
  index: unknown,
  blobs: Record<string, Uint8Array> = {},
): ReturnType<typeof vi.fn> {
  const mockFetch = vi.fn(async (url: string) => {
    if (url.endsWith('/snapshots/index')) return { status: 200, ok: true, json: async () => index }
    const key = url.slice(url.indexOf('/snapshots/') + '/snapshots/'.length)
    const bytes = blobs[key]
    if (!bytes) return { status: 404, ok: false }
    // A real Response hands back a fresh ArrayBuffer; matching that keeps the
    // test honest about the Uint8Array wrapping in the code under test.
    return { status: 200, ok: true, arrayBuffer: async () => bytes.slice().buffer }
  })
  global.fetch = mockFetch as unknown as typeof fetch
  return mockFetch
}

/** (#533) The retry seam. Waiting out a real backoff would make these tests as
 *  slow as the incident they describe. */
const noSleep = async (): Promise<void> => {}

const ONE_LAYER_STATE: LayerState = {
  items: { background: { kind: 'layer', id: 'background', name: 'Background', opacity: 1, visible: true } },
  rootOrder: ['background'], activeId: 'background', selectedIds: [],
}

/** Records everything a restore hands over, plus how many inflations had
 *  happened by the time each layer arrived — which is what the memory
 *  invariant is stated in terms of. */
function recordingSink() {
  const applied: Array<{ layerId: string; tiles: SnapshotTile[]; coveredSeq: number; decompressionsSoFar: number }> = []
  const begun: LayerState[] = []
  return {
    applied,
    begun,
    sink: {
      beginLayers: (layerState: LayerState) => { begun.push(layerState) },
      applyLayer: (layerId: string, tiles: SnapshotTile[], coveredSeq: number) => {
        applied.push({ layerId, tiles, coveredSeq, decompressionsSoFar: decompressions.count })
      },
    },
  }
}

describe('restoreLatestSnapshot', () => {
  beforeEach(() => { decompressions.count = 0 })

  it('restores the snapshot selected alongside the folder operation stream', async () => {
    const tile = { originX: 0, originY: 0, width: 1, height: 1, pixels: new Uint8Array([0, 0, 0, 255]) }
    const data = await compressLayerTiles(encodeLayerTiles([tile]))
    const fetch = mockRestoreFetch({ seq: 301 }, { 'background/300': data })
    const { sink, applied } = recordingSink()
    const outcome = await restoreLatestSnapshot('room-1', sink, {
      snapshot: { seq: 300, layerState: ONE_LAYER_STATE, layers: [{ layerId: 'background', seq: 300, hash: 'h' }] },
    })
    expect(outcome).toMatchObject({ status: 'restored', head: { seq: 300 } })
    expect(applied).toMatchObject([{ layerId: 'background', coveredSeq: 300, tiles: [tile] }])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("reports 'none' on a 204 (room has no snapshot yet)", async () => {
    global.fetch = vi.fn().mockResolvedValue({ status: 204, ok: true })
    const { sink, begun } = recordingSink()
    expect(await restoreLatestSnapshot('room-1', sink)).toEqual({ status: 'none' })
    expect(begun).toEqual([])
  })

  // (#474) A 500 and a 204 used to be the same `null`. They are opposites: one
  // is the room saying it has nothing baked, the other is a fault that leaves
  // the client replaying a history the server may have withheld.
  it("reports a failure, not 'none', when the index request fails", async () => {
    global.fetch = vi.fn().mockResolvedValue({ status: 500, ok: false })
    const outcome = await restoreLatestSnapshot('room-1', recordingSink().sink, { sleep: noSleep })
    expect(outcome).toMatchObject({ status: 'failed', stage: 'index', appliedLayerIds: [] })
  })

  it('reports a failure rather than throwing when the network is down', async () => {
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const outcome = await restoreLatestSnapshot('room-1', recordingSink().sink, { sleep: noSleep })
    expect(outcome).toMatchObject({ status: 'failed', stage: 'index' })
  })

  it('decodes a real snapshot response into layerState + per-layer tiles', async () => {
    const tile = { originX: 0, originY: 0, width: 2, height: 2, pixels: Uint8Array.from({ length: 16 }, (_, i) => i) }
    const data = await compressLayerTiles(encodeLayerTiles([tile]))
    mockRestoreFetch(
      { seq: 300, layerState: ONE_LAYER_STATE, layers: [{ layerId: 'background', seq: 300, hash: 'h' }] },
      { 'background/300': data },
    )
    const { sink, applied, begun } = recordingSink()

    const outcome = await restoreLatestSnapshot('room-1', sink)

    expect(outcome.status).toBe('restored')
    if (outcome.status !== 'restored') throw new Error('unreachable')
    expect(outcome.head.seq).toBe(300)
    expect(outcome.head.layerState).toEqual(ONE_LAYER_STATE)
    // (#474) The plan is what a report is checked against, so it has to carry
    // the wire weight of what was actually downloaded.
    expect(outcome.plan).toEqual([{ layerId: 'background', seq: 300, bytes: data.byteLength }])
    expect(begun).toEqual([ONE_LAYER_STATE])
    expect(applied[0].layerId).toBe('background')
    expect(applied[0].tiles[0].width).toBe(2)
    expect([...applied[0].tiles[0].pixels]).toEqual([...tile.pixels])
  })

  // (#467) The whole reason this function hands layers over one at a time.
  // Each layer must be inflated only when its turn comes, so no two inflated
  // buffers are alive together — with a bounded room that is 33 MiB per layer
  // whether or not anything is drawn on it.
  it('inflates each layer only when its turn to be applied comes', async () => {
    const layerState: LayerState = {
      items: {
        'layer-1': { kind: 'layer', id: 'layer-1', name: 'One', opacity: 1, visible: true },
        'layer-2': { kind: 'layer', id: 'layer-2', name: 'Two', opacity: 1, visible: true },
        'layer-3': { kind: 'layer', id: 'layer-3', name: 'Three', opacity: 1, visible: true },
      },
      rootOrder: ['layer-1', 'layer-2', 'layer-3'], activeId: 'layer-1', selectedIds: [],
    }
    const tile = { originX: 0, originY: 0, width: 1, height: 1, pixels: new Uint8Array(4) }
    const data = await compressLayerTiles(encodeLayerTiles([tile]))
    mockRestoreFetch(
      {
        seq: 300, layerState,
        layers: [
          { layerId: 'layer-1', seq: 300, hash: 'a' },
          { layerId: 'layer-2', seq: 300, hash: 'b' },
          { layerId: 'layer-3', seq: 300, hash: 'c' },
        ],
      },
      { 'layer-1/300': data, 'layer-2/300': data, 'layer-3/300': data },
    )
    const { sink, applied } = recordingSink()

    await restoreLatestSnapshot('room-1', sink)

    // Exactly one inflation per handover, and never one in advance: layer i is
    // applied with i+1 inflations done. A `Promise.all` that inflated up front
    // would show 3 at the very first call.
    expect(applied.map(a => a.decompressionsSoFar)).toEqual([1, 2, 3])
    expect(applied.map(a => a.layerId)).toEqual(['layer-1', 'layer-2', 'layer-3'])
  })

  // The layers have to exist before pixels can go into them, and nothing may
  // be created until every blob is safely in hand — otherwise a restore that
  // fails half way leaves the engine holding part of a room.
  it('creates the layers once, after every blob has arrived', async () => {
    const tile = { originX: 0, originY: 0, width: 1, height: 1, pixels: new Uint8Array(4) }
    const data = await compressLayerTiles(encodeLayerTiles([tile]))
    mockRestoreFetch(
      { seq: 300, layerState: ONE_LAYER_STATE, layers: [{ layerId: 'background', seq: 300, hash: 'h' }] },
      { 'background/300': data },
    )
    const { sink, begun } = recordingSink()

    await restoreLatestSnapshot('room-1', sink)

    expect(begun.length).toBe(1)
    expect(decompressions.count).toBe(1)
  })

  // (#374) Coverage is per layer, so each entry carries its own seq — two
  // layers are routinely caught up to different points, and the engine needs
  // each one's to know which arriving operations are already in its pixels.
  it('keeps each layer own coverage seq rather than the room one', async () => {
    const layerState: LayerState = {
      items: {
        'layer-1': { kind: 'layer', id: 'layer-1', name: 'One', opacity: 1, visible: true },
        'layer-2': { kind: 'layer', id: 'layer-2', name: 'Two', opacity: 1, visible: true },
      },
      rootOrder: ['layer-1', 'layer-2'], activeId: 'layer-1', selectedIds: [],
    }
    const tile = { originX: 0, originY: 0, width: 1, height: 1, pixels: Uint8Array.from({ length: 4 }, (_, i) => i) }
    const data = await compressLayerTiles(encodeLayerTiles([tile]))
    mockRestoreFetch(
      {
        seq: 300, layerState,
        layers: [{ layerId: 'layer-1', seq: 300, hash: 'a' }, { layerId: 'layer-2', seq: 100, hash: 'b' }],
      },
      { 'layer-1/300': data, 'layer-2/100': data },
    )

    const { sink, applied } = recordingSink()
    await restoreLatestSnapshot('room-1', sink)

    expect(applied.map(a => [a.layerId, a.coveredSeq])).toEqual([['layer-1', 300], ['layer-2', 100]])
  })

  // A layer the room has but nobody ever baked is ordinary: it arrives as
  // operations instead. Reading the absence as an empty layer is #369.
  it('reports a layer with no stored pixels as simply absent', async () => {
    const layerState: LayerState = {
      items: { 'layer-1': { kind: 'layer', id: 'layer-1', name: 'One', opacity: 1, visible: true } },
      rootOrder: ['layer-1'], activeId: 'layer-1', selectedIds: [],
    }
    mockRestoreFetch({ seq: 300, layerState, layers: [] })

    const { sink, applied } = recordingSink()
    const outcome = await restoreLatestSnapshot('room-1', sink)

    expect(applied).toEqual([])
    if (outcome.status !== 'restored') throw new Error('unreachable')
    expect(outcome.head.layerState.items['layer-1']).toBeDefined()
  })

  // (#427) A layer the *index* named is one the server counted as covered, so
  // it withheld that layer's operations. Handing back the rest of the room
  // with that layer quietly missing would lose drawing exactly the way #369
  // did; failing the whole restore falls back to a replay that still has it.
  it('returns null when a layer the index named cannot be fetched', async () => {
    const tile = { originX: 0, originY: 0, width: 1, height: 1, pixels: new Uint8Array(4) }
    const data = await compressLayerTiles(encodeLayerTiles([tile]))
    mockRestoreFetch(
      {
        seq: 300, layerState: ONE_LAYER_STATE,
        layers: [{ layerId: 'background', seq: 300, hash: 'a' }, { layerId: 'gone', seq: 300, hash: 'b' }],
      },
      { 'background/300': data },
    )

    const { sink, applied, begun } = recordingSink()

    expect(await restoreLatestSnapshot('room-1', sink)).toMatchObject({
      status: 'failed', stage: 'blobs', appliedLayerIds: [],
    })
    // (#467) Stronger than it was before the streaming rewrite, and it has to
    // be: with pixels applied as they decode, "returns null" alone would no
    // longer mean the engine was left untouched. Nothing may reach it at all.
    expect(begun).toEqual([])
    expect(applied).toEqual([])
  })

  it('requests the index, then one immutable blob URL per layer', async () => {
    const tile = { originX: 0, originY: 0, width: 1, height: 1, pixels: new Uint8Array(4) }
    const data = await compressLayerTiles(encodeLayerTiles([tile]))
    const mockFetch = mockRestoreFetch(
      { seq: 300, layerState: ONE_LAYER_STATE, layers: [{ layerId: 'background', seq: 200, hash: 'h' }] },
      { 'background/200': data },
    )

    await restoreLatestSnapshot('my-room', recordingSink().sink)

    expect(mockFetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/rooms/my-room/snapshots/index',
      // Addressed by seq, not by "latest" — that is what makes it cacheable.
      '/api/rooms/my-room/snapshots/background/200',
    ])
    // Plain GETs that carry the identity cookie; the index goes through api(),
    // the blobs are read as bytes, and neither sends a body.
    for (const [, init] of mockFetch.mock.calls) {
      expect(init).toMatchObject({ credentials: 'include' })
      expect(init).not.toHaveProperty('body')
    }
  })

  // (#533) Everything below is one production morning: a laptop whose uplink
  // was busy with the video call the lesson was on, 28 blobs on the wire at
  // once, two of them arriving, and a teacher shown an empty room for twenty
  // minutes. Each of these fails against the version that shipped that day.

  /** One layer, one tile — enough to prove a restore completed. */
  async function oneLayerBlob(): Promise<Uint8Array> {
    return compressLayerTiles(encodeLayerTiles([
      { originX: 0, originY: 0, width: 1, height: 1, pixels: new Uint8Array(4) },
    ]))
  }

  const ONE_LAYER_INDEX = {
    seq: 300, layerState: ONE_LAYER_STATE,
    layers: [{ layerId: 'background', seq: 300, hash: 'h' }],
  }

  /** Routes the index and hands every blob request to `onBlob`, so a test only
   *  has to describe how the link misbehaves. */
  function mockFlakyFetch(onBlob: () => Promise<unknown>, index: unknown = ONE_LAYER_INDEX): void {
    global.fetch = vi.fn(async (url: string) => {
      if (url.endsWith('/snapshots/index')) return { status: 200, ok: true, json: async () => index }
      return onBlob()
    }) as unknown as typeof fetch
  }

  it('retries a blob whose request fails, and still restores', async () => {
    const data = await oneLayerBlob()
    let attempts = 0
    mockFlakyFetch(async () => {
      attempts++
      if (attempts < 3) throw new TypeError('Failed to fetch')
      return { status: 200, ok: true, arrayBuffer: async () => data.slice().buffer }
    })

    const { sink, applied } = recordingSink()
    const outcome = await restoreLatestSnapshot('room-1', sink, { sleep: noSleep })

    expect(outcome.status).toBe('restored')
    expect(attempts).toBe(3)
    expect(applied.map(a => a.layerId)).toEqual(['background'])
  })

  // The precise shape of the incident: nginx logged all 28 responses as sent,
  // and the browser only ever finished reading two of them. A retry that
  // covered the response line and not the body would have covered nothing.
  it('retries when the body read fails, not just the request', async () => {
    const data = await oneLayerBlob()
    let attempts = 0
    mockFlakyFetch(async () => {
      attempts++
      return attempts < 2
        ? { status: 200, ok: true, arrayBuffer: async () => { throw new TypeError('network error') } }
        : { status: 200, ok: true, arrayBuffer: async () => data.slice().buffer }
    })

    const outcome = await restoreLatestSnapshot('room-1', recordingSink().sink, { sleep: noSleep })

    expect(outcome.status).toBe('restored')
    expect(attempts).toBe(2)
  })

  it('gives up after four attempts and reports the failure at blobs', async () => {
    let attempts = 0
    mockFlakyFetch(async () => { attempts++; throw new TypeError('Failed to fetch') })

    const { sink, begun } = recordingSink()
    const outcome = await restoreLatestSnapshot('room-1', sink, { sleep: noSleep })

    expect(attempts).toBe(SNAPSHOT_FETCH_ATTEMPTS)
    expect(outcome).toMatchObject({ status: 'failed', stage: 'blobs', appliedLayerIds: [] })
    // Still all-or-nothing: nothing was handed to the engine, so the caller is
    // free to keep whatever it had rather than show half a room.
    expect(begun).toEqual([])
  })

  // A 404 is the server answering, not the link stuttering. Asking three more
  // times only delays the honest failure by the length of the backoff.
  it('does not retry a status that is an answer rather than a blip', async () => {
    let attempts = 0
    mockFlakyFetch(async () => { attempts++; return { status: 404, ok: false } })

    const outcome = await restoreLatestSnapshot('room-1', recordingSink().sink, { sleep: noSleep })

    expect(attempts).toBe(1)
    expect(outcome).toMatchObject({ status: 'failed', stage: 'blobs' })
  })

  it('keeps at most SNAPSHOT_BLOB_CONCURRENCY blob requests in flight', async () => {
    const data = await oneLayerBlob()
    const layerIds = Array.from({ length: 12 }, (_, i) => `layer-${i}`)
    let inFlight = 0
    let peak = 0
    mockFlakyFetch(
      async () => {
        inFlight++
        peak = Math.max(peak, inFlight)
        // A tick of real waiting, so overlap is observable at all — with an
        // immediately-resolved mock every request would look sequential.
        await new Promise(resolve => setTimeout(resolve, 1))
        inFlight--
        return { status: 200, ok: true, arrayBuffer: async () => data.slice().buffer }
      },
      {
        seq: 300,
        layerState: {
          items: Object.fromEntries(layerIds.map(id => [id, { kind: 'layer', id, name: id, opacity: 1, visible: true }])),
          rootOrder: layerIds, activeId: layerIds[0], selectedIds: [],
        },
        layers: layerIds.map(layerId => ({ layerId, seq: 300, hash: 'h' })),
      },
    )

    const outcome = await restoreLatestSnapshot('room-1', recordingSink().sink, { sleep: noSleep })

    expect(outcome.status).toBe('restored')
    expect(peak).toBe(SNAPSHOT_BLOB_CONCURRENCY)
  })
})

describe('fetchHistoryPage', () => {
  beforeEach(() => { global.fetch = vi.fn() })

  it('requests the correctly-shaped URL with beforeSeq and limit', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true, json: async () => [] })
    await fetchHistoryPage('room-1', 300, 250)
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/rooms/room-1/operations?beforeSeq=300&limit=250', expect.objectContaining({ credentials: 'include', method: 'GET' }),
    )
  })

  it('returns the parsed operations array on success', async () => {
    const ops = [{ id: 'a' }, { id: 'b' }]
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: true, json: async () => ops })
    expect(await fetchHistoryPage('room-1', 300)).toEqual(ops)
  })

  it('returns an empty array on a failed response, without throwing', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({ ok: false })
    expect(await fetchHistoryPage('room-1', 300)).toEqual([])
  })

  it('returns an empty array when the request itself throws', async () => {
    (global.fetch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('network down'))
    await expect(fetchHistoryPage('room-1', 300)).resolves.toEqual([])
  })
})

// (#291) The walk used to run to seq 0 unconditionally. That only stayed
// affordable while the server pruned pre-snapshot operations on idle; once
// #289 disabled pruning, opening a long room pulled its entire history —
// 66 MB in one response for production room nHImlawW, enough to freeze a
// desktop renderer and OOM a tablet. These pin the bound.
describe('walkHistoryBackward', () => {
  // Server contract (getOperationsBefore): the newest `limit` operations
  // strictly below `beforeSeq`, oldest first.
  function fakeServer(totalOps: number) {
    const calls: Array<{ beforeSeq: number; limit: number }> = []
    const fetchPage = async (_roomId: string, beforeSeq: number, limit = HISTORY_PAGE_LIMIT) => {
      calls.push({ beforeSeq, limit })
      const all = Array.from({ length: totalOps }, (_, i) => ({ id: `op-${i + 1}`, seq: i + 1 }))
      const below = all.filter(op => op.seq < beforeSeq)
      return below.slice(Math.max(0, below.length - limit)) as unknown as Operation[]
    }
    return { calls, fetchPage }
  }

  it('stops `depth` operations short of fromSeq instead of walking to the room start', async () => {
    const { fetchPage } = fakeServer(500)
    const seen: number[] = []
    await walkHistoryBackward('room-1', 500, 100, page => seen.push(...page.map(op => op.seq!)), fetchPage)

    // Exactly `depth` operations, ending just below fromSeq — 400..499, not
    // 1..499.
    expect(Math.min(...seen)).toBe(400)
    expect(Math.max(...seen)).toBe(499)
    expect(seen).toHaveLength(100)
  })

  it('never asks for more than the window still needs', async () => {
    const { calls, fetchPage } = fakeServer(500)
    await walkHistoryBackward('room-1', 500, 100, () => {}, fetchPage)

    expect(calls[0]).toEqual({ beforeSeq: 500, limit: 100 })
    for (const call of calls) expect(call.limit).toBeLessThanOrEqual(100)
  })

  it('walks the whole history when the room is younger than the window', async () => {
    const { fetchPage } = fakeServer(30)
    const seen: number[] = []
    await walkHistoryBackward('room-1', 30, 100, page => seen.push(...page.map(op => op.seq!)), fetchPage)

    expect(Math.min(...seen)).toBe(1)
    expect(seen).toHaveLength(29)
  })

  it('does nothing at all for depth 0', async () => {
    const { calls, fetchPage } = fakeServer(500)
    await walkHistoryBackward('room-1', 500, 0, () => { throw new Error('should not be called') }, fetchPage)
    expect(calls).toHaveLength(0)
  })

  it('gives up on an empty page rather than spinning', async () => {
    const fetchPage = vi.fn().mockResolvedValue([])
    await walkHistoryBackward('room-1', 500, 100, () => { throw new Error('should not be called') }, fetchPage)
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  // A server that ignored beforeSeq (or rows with no seq) would otherwise
  // hand back the same page forever.
  it('gives up when a page does not actually advance the cursor', async () => {
    const fetchPage = vi.fn().mockResolvedValue([{ id: 'x', seq: 500 }, { id: 'y', seq: 501 }])
    let pages = 0
    await walkHistoryBackward('room-1', 500, 100, () => { pages++ }, fetchPage)

    expect(fetchPage).toHaveBeenCalledTimes(1)
    expect(pages).toBe(1)
  })
})


describe('index coverage invalidated after room_state (#728)', () => {
  it('loads only missing layer history through the inclusive fixed snapshot boundary before completing restore', async () => {
    const requested: string[] = []
    const prefix: Operation[] = [
      { id: 'colour3', seq: 3, type: 'stroke', userId: 'A', timestamp: 3, layerId: 'background', tool: 'pencil', preset: 'HB', color: [0, 0, 0], dabs: [] },
      { id: 'undo5', seq: 5, type: 'operation_undo', userId: 'A', timestamp: 5, targetOpId: 'colour3' },
    ]
    global.fetch = vi.fn(async (url: string) => {
      requested.push(url)
      if (url.endsWith('/snapshots/index')) return { status: 200, ok: true, json: async () => ({ seq: 5, layerState: ONE_LAYER_STATE, layers: [] }) }
      const u = new URL(url, 'http://qa')
      expect(u.searchParams.get('layerIds')).toBe('background')
      return { status: 200, ok: true, json: async () => u.searchParams.get('beforeSeq') === '6' ? prefix : [] }
    }) as unknown as typeof fetch
    const history = vi.fn().mockResolvedValue(undefined)
    const outcome = await restoreLatestSnapshot('race', { ...recordingSink().sink, restoreHistory: history })
    expect(outcome.status).toBe('restored')
    expect(history).toHaveBeenCalledWith(prefix)
    expect(requested.filter(u => u.includes('/operations')).map(u => new URL(u, 'http://qa').searchParams.get('beforeSeq'))).toEqual(['6', '3'])
  })
  it('opens independently checkpointed layers without re-fetching their covered history (#739)', async () => {
    const state: LayerState = {
      ...ONE_LAYER_STATE,
      items: {
        ...ONE_LAYER_STATE.items,
        ink: { kind: 'layer', id: 'ink', name: 'Ink', opacity: 1, visible: true },
      },
      rootOrder: ['ink', 'background'],
    }
    const bytes = await compressLayerTiles(encodeLayerTiles([]))
    const fetch = mockRestoreFetch({ seq: 106000, layerState: state, layers: [
      { layerId: 'background', seq: 78000, hash: 'paper' },
      { layerId: 'ink', seq: 99500, hash: 'ink' },
    ] }, { 'background/78000': bytes, 'ink/99500': bytes })
    const { sink, applied } = recordingSink()
    const history = vi.fn().mockResolvedValue(undefined)
    expect((await restoreLatestSnapshot('old-room', { ...sink, restoreHistory: history })).status).toBe('restored')
    expect(applied.map(layer => layer.coveredSeq)).toEqual([78000, 99500])
    expect(history).not.toHaveBeenCalled()
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/rooms/old-room/snapshots/index',
      '/api/rooms/old-room/snapshots/background/78000',
      '/api/rooms/old-room/snapshots/ink/99500',
    ])
  })
  it('retries the same dependency page after a temporary service failure', async () => {
    const urls: string[] = []
    let attempts = 0
    const op: Operation = { id: 'ink', seq: 3, type: 'stroke', userId: 'A', timestamp: 3,
      layerId: 'background', tool: 'pencil', preset: 'HB', color: [0, 0, 0], dabs: [] }
    global.fetch = vi.fn(async (url: string) => {
      if (url.endsWith('/snapshots/index')) return { status: 200, ok: true, json: async () => ({
        seq: 5, layerState: ONE_LAYER_STATE, layers: [],
      }) }
      urls.push(url)
      if (++attempts === 1) return { status: 503, ok: false, json: async () => ({ error: 'forbidden' }) }
      return { status: 200, ok: true, json: async () => url.includes('beforeSeq=6') ? [op] : [] }
    }) as unknown as typeof fetch
    const history = vi.fn().mockResolvedValue(undefined)
    expect((await restoreLatestSnapshot('rejoin', { ...recordingSink().sink, restoreHistory: history }, { sleep: noSleep })).status).toBe('restored')
    expect(urls[0]).toBe(urls[1])
    expect(history).toHaveBeenCalledWith([op])
  })
  it('does not retry forbidden snapshot access', async () => {
    const fetch = vi.fn().mockResolvedValue({ status: 403, ok: false, json: async () => ({ error: 'forbidden' }) })
    global.fetch = fetch
    const { sink, begun } = recordingSink()
    expect((await restoreLatestSnapshot('denied', sink, { sleep: noSleep })).status).toBe('failed')
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(begun).toEqual([])
  })
  it('never requests heavy prefix history for fully covered safe layers', async () => {
    const fetch = mockRestoreFetch({ seq: 5, layerState: ONE_LAYER_STATE, layers: [{ layerId: 'background', seq: 5, hash: 'x' }] }, {
      'background/5': await compressLayerTiles(encodeLayerTiles([])),
    })
    const history = vi.fn().mockResolvedValue(undefined)
    expect((await restoreLatestSnapshot('safe', { ...recordingSink().sink, restoreHistory: history })).status).toBe('restored')
    expect(history).not.toHaveBeenCalled()
    expect(fetch.mock.calls.some(([url]) => url.includes('/operations'))).toBe(false)
  })
})


it('restores structural prefix before safe bitmap handover, including a deleted layer absent from the uploaded tree', async () => {
  const tile = {originX:0,originY:0,width:1,height:1,pixels:new Uint8Array([1,2,3,255])}
  const bytes = await compressLayerTiles(encodeLayerTiles([tile]))
  const prefix: Operation[] = [{id:'S-add',seq:1,timestamp:1,userId:'A',type:'layer_add',layerId:'S',name:'S'}, {id:'S-delete',seq:3,timestamp:3,userId:'A',type:'layer_delete',layerIds:['S']}]
  const urls:string[]=[]
  global.fetch = vi.fn(async (url:string) => {
    urls.push(url)
    if(url.endsWith('/snapshots/index')) return {status:200,ok:true,json:async()=>({seq:5,layerState:{items:{...ONE_LAYER_STATE.items,'layer-1':{kind:'layer',id:'layer-1',name:'Layer',opacity:1,visible:true}},rootOrder:['layer-1','background'],activeId:'layer-1',selectedIds:[]},layers:[{layerId:'background',seq:5,hash:'safe'}],replayStructure:true,historyLayers:['S']})}
    if(url.includes('/operations')) return {status:200,ok:true,json:async()=>url.includes('beforeSeq=6')?prefix:[]}
    return {status:200,ok:true,arrayBuffer:async()=>bytes.slice().buffer}
  }) as unknown as typeof fetch
  const order:string[]=[]
  const outcome=await restoreLatestSnapshot('room-1',{
    beginLayers:(_state,structural)=>{expect(structural).toBe(true);order.push('base')},
    restoreHistory:async(ops,structural)=>{expect(ops).toEqual(prefix);order.push(structural ? 'prefix' : 'pixel-reconcile')},
    applyLayer:id=>{expect(id).toBe('background');order.push('safe-bitmap')},
  })
  expect(outcome).toMatchObject({status:'restored',head:{replayStructure:true}})
  expect(order).toEqual(['base','prefix','safe-bitmap','pixel-reconcile'])
  expect(urls.find(url=>url.includes('beforeSeq=6'))).toContain('S')
})

it('holds exactly one decoded layer while installation awaits physical UP; abort stops the old next inflate',async()=>{
 decompressions.count=0
 const {createTestEngine,paperReady,simulateStrokeStart,simulateStrokeMove,simulateStrokeEnd}=await import('../../../engine/testing/engineTestUtils')
 const {engine}=createTestEngine({userId:'A',pageWidth:8,pageHeight:8},{width:8,height:8});await paperReady(engine)
 const state:LayerState={items:{background:ONE_LAYER_STATE.items.background,L2:{kind:'layer',id:'L2',name:'Two',visible:true,opacity:1}},rootOrder:['background','L2'],activeId:'background',selectedIds:[]}
 engine.setBaseLayers(['background','L2']);engine.setActiveLayer('background');engine.setTool('pencil')
 simulateStrokeStart(engine,2,4);simulateStrokeMove(engine,4,4)
 const blob=await compressLayerTiles(encodeLayerTiles([{originX:0,originY:0,width:8,height:8,pixels:new Uint8Array(256)}]))
 mockRestoreFetch({seq:1,layerState:state,layers:[{layerId:'background',seq:1},{layerId:'L2',seq:1}]},{'background/1':blob,'L2/1':blob})
 const applied:string[]=[]
 const sink=(signal:AbortSignal)=>({beginLayers:()=>{},applyLayer:(id:string,tiles:SnapshotTile[],seq:number)=>{applied.push(id);return engine.restoreLayerFromSnapshot(id,tiles,seq,signal)}})
 const old=new AbortController(),fresh=new AbortController()
 try{
  const first=restoreLatestSnapshot('room',sink(old.signal),{signal:old.signal})
  await vi.waitFor(()=>expect(applied).toEqual(['background']))
  expect(decompressions.count).toBe(1);expect(engine.takeSnapshotRestoreAudit()).toEqual([])
  const held=(engine as unknown as {_deferredSnapshotInstalls:Map<string,{tiles:unknown}>})._deferredSnapshotInstalls.get('background')!
  old.abort()
  expect(held.tiles).toBeNull()
  expect(await first).toMatchObject({status:'failed',appliedLayerIds:[]})
  const second=restoreLatestSnapshot('room',sink(fresh.signal),{signal:fresh.signal})
  await vi.waitFor(()=>expect(applied).toEqual(['background','background']))
  expect(decompressions.count).toBe(2)
  simulateStrokeEnd(engine,6,4)
  expect(await second).toMatchObject({status:'restored'})
  expect(decompressions.count).toBe(3)
  expect(applied).toEqual(['background','background','L2'])
  expect(engine.takeSnapshotRestoreAudit().map(item=>item.layerId)).toEqual(['background','L2'])
 }finally{old.abort();fresh.abort();engine.destroy()}
})

it('fails the whole restore on a real engine upload error after an earlier layer succeeded', async () => {
  const { createTestEngine } = await import('../../../engine/testing/engineTestUtils')
  const { engine, canvas } = createTestEngine({ userId: 'A' }, { width: 8, height: 8 })
  engine.setBaseLayers(['background', 'L2'])
  const pixels = new Uint8Array(256).fill(200)
  const blob = await compressLayerTiles(encodeLayerTiles([{ originX: 0, originY: 0, width: 8, height: 8, pixels }]))
  const state: LayerState = { items: { ...ONE_LAYER_STATE.items, L2: { kind: 'layer', id: 'L2', name: 'Two', visible: true, opacity: 1 } }, rootOrder: ['background', 'L2'], activeId: 'background', selectedIds: [] }
  mockRestoreFetch({ seq: 100, layerState: state, layers: [{ layerId: 'background', seq: 100 }, { layerId: 'L2', seq: 100 }] }, { 'background/100': blob, 'L2/100': blob })
  const gl = canvas.getContext('webgl') as unknown as { getError(): number }
  const original = gl.getError.bind(gl)
  try {
    const outcome = await restoreLatestSnapshot('room-1', { beginLayers: () => {}, applyLayer: (id, tiles, seq) => {
      if (id === 'L2') { let calls = 0; gl.getError = () => ++calls === 2 ? 0x0505 : original() }
      return engine.restoreLayerFromSnapshot(id, tiles, seq)
    } })
    expect(outcome).toMatchObject({ status: 'failed', stage: 'apply', appliedLayerIds: ['background'] })
    expect(engine.bakeNetworkSnapshot('L2')).toBeNull()
    expect(engine.takeSnapshotRestoreAudit()).toMatchObject([{ layerId: 'background', glError: 0 }, { layerId: 'L2', glError: 0x0505 }])
  } finally { gl.getError = original; engine.destroy() }
})

it('restores a captured snapshot and its dependency history without network access', async () => {
  const tile = { originX: 0, originY: 0, width: 1, height: 1, pixels: new Uint8Array([5, 6, 7, 255]) }
  const bytes = await compressLayerTiles(encodeLayerTiles([tile]))
  const fetch = mockRestoreFetch({ seq: 300, layerState: ONE_LAYER_STATE,
    layers: [{ layerId: 'background', seq: 300, hash: 'h' }] }, { 'background/300': bytes })
  const capture = vi.fn()
  const result = await restoreLatestSnapshot('a', recordingSink().sink, { onRestored: capture })
  expect(result.status).toBe('restored')
  fetch.mockClear()
  const local = structuredClone(capture.mock.calls[0][0])
  local.history = [{ id: 'target', seq: 299 }]
  const restoreHistory = vi.fn()
  const { sink, applied } = recordingSink()
  const replay = await restoreLatestSnapshot('a', { ...sink, restoreHistory }, { local })
  expect(replay.status).toBe('restored')
  expect(applied[0].tiles).toEqual([tile])
  expect(restoreHistory).toHaveBeenCalledWith(local.history)
  expect(fetch).not.toHaveBeenCalled()
})
