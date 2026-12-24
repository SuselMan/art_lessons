import { compressLayerTiles, decodeLayerTiles, decompressLayerTiles, type SnapshotTile } from './snapshotCodec'

interface RecordValue {
  key: string
  saved: number
  digest: string
  history: string
  blob: Uint8Array
}

async function hash(raw: Uint8Array) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', raw as Uint8Array<ArrayBuffer>))
  return Array.from(digest, n => n.toString(16).padStart(2,'0')).join('')
}

// The journal owns unsent work. This disposable cache is scoped to the
// authorized drawing and never advances a network watermark.
async function access<T>(write: boolean, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve,reject) => {
    const open = indexedDB.open('grafetto-layer-checkpoints' + (import.meta.env.VITE_SCOPED_PREVIEW === '1' ? import.meta.env.BASE_URL : ''),1)
    open.onupgradeneeded = () => open.result.createObjectStore('layers',{keyPath:'key'}).createIndex('saved','saved')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => resolve(open.result)
  })
  try {
    return await new Promise<T>((resolve,reject) => {
      const tx = db.transaction('layers',write ? 'readwrite' : 'readonly')
      const store = tx.objectStore('layers')
      const request = action(store)
      if (write) {
        const keys = store.index('saved').getAllKeys()
        keys.onsuccess = () => {
          for (const key of keys.result.slice(0,-32)) store.delete(key)
        }
      }
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

export async function saveLocalLayer(key: string, history: string, raw: Uint8Array) {
  const blob = await compressLayerTiles(raw)
  if (blob.length > 8 * 1024 * 1024) return
  const record: RecordValue = {key,saved:Date.now(),history:await hash(new TextEncoder().encode(history)),digest:await hash(blob),blob}
  await access(true, store => store.put(record))
}

export async function readLocalLayer(key: string, history: string): Promise<SnapshotTile[] | undefined> {
  const record: RecordValue | undefined = await access(false, store => store.get(key))
  if (!record || record.history !== await hash(new TextEncoder().encode(history))
    || record.digest !== await hash(record.blob)) return
  return decodeLayerTiles(await decompressLayerTiles(record.blob),0).tiles
}
