import { SNAPSHOT_SEQ_INTERVAL, assignmentLayerId } from '@grafetto/shared'
import type { PencilEngineAPI } from '../../../engine'
import { decodeLayerTiles, decompressLayerTiles, type SnapshotTile } from '../../../engine/snapshots'
import { api, apiResponse } from '../../../lib/api/api'
import { encodeTileManifest, manifestHashes } from './snapshotTiles'

export type FolderSnapshot = { seq: number; layers: Map<string, SnapshotTile[]> }

export async function fetchFolderSnapshot(roomId: string, folderId: string): Promise<FolderSnapshot | undefined> {
  const params = { roomId, folderId }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await apiResponse('GET /api/rooms/:roomId/folders/:folderId/snapshots',{params},{signal:controller.signal})
    if (response.status === 204) return
    const index: {seq:number;layers:{layerId:string;seq:number}[]} = await response.json()
    const layers = new Map<string, SnapshotTile[]>()
    let bytes = 0
    for (const {layerId,seq} of index.layers) {
      if (seq !== index.seq || !layerId.startsWith(assignmentLayerId(folderId,''))) return
      const blob = await apiResponse('GET /api/rooms/:roomId/folders/:folderId/snapshots/:layerId/:seq',
        {params:{...params,layerId,seq}}, {signal:controller.signal})
      const raw = await decompressLayerTiles(new Uint8Array(await blob.arrayBuffer()))
      bytes += raw.length
      if (bytes > 64*1024*1024) return
      layers.set(layerId,decodeLayerTiles(raw,0).tiles)
    }
    return {seq:index.seq,layers}
  } finally { clearTimeout(timer) }
}

export class FolderPublisher {
  private sent = 0
  private busy = false
  private retry = 0
  private known = new Map<string,Set<string>>()
  restored(seq: number) { this.sent = seq }

  observe(roomId: string, folderId: string, seq: number, engine: PencilEngineAPI) {
    if (!seq || this.busy || Date.now() < this.retry || !crypto.subtle
      || (this.sent && Math.floor(this.sent/SNAPSHOT_SEQ_INTERVAL) >= Math.floor(seq/SNAPSHOT_SEQ_INTERVAL))) return
    if (!engine.assignmentPrefixConfirmed?.(seq)) return
    const captures = new Map<string,Uint8Array>()
    for (const id of engine.liveLayerIds()) {
      if (!id.startsWith(assignmentLayerId(folderId,''))) return
      const raw = engine.bakeNetworkSnapshot(id,true)
      if (!raw) return
      captures.set(id,raw)
    }
    if (!captures.size) return
    this.busy = true
    void (async () => {
      const layers: Record<string,string> = {}
      for (const [id,raw] of captures) layers[id] = await encodeTileManifest(raw,this.known.get(id))
      const result = await api('POST /api/rooms/:roomId/folders/:folderId/snapshots',
        {params:{roomId,folderId}, body:{seq,layers}})
      this.sent = seq
      this.known.clear()
      if (result.stored) for (const [id,encoded] of Object.entries(layers)) this.known.set(id,manifestHashes(encoded))
    })().catch(() => { this.known.clear(); this.retry = Date.now()+15000 })
      .finally(() => { this.busy = false })
  }
}
