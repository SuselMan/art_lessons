import { SNAPSHOT_SEQ_INTERVAL } from '@grafetto/shared'
import { createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { createGzip, gunzip } from 'node:zlib'
import { pipeline } from 'node:stream/promises'
import { prisma } from '../db/prisma.js'

const inflate = promisify(gunzip)
const marker = Buffer.from('GT01')
type Tile = { hash: string; payload?: string }
type Stored = { hash: string; payload: Uint8Array }
export class InvalidSnapshot extends Error {}
function check(ok: unknown): asserts ok {
  if (!ok) throw new InvalidSnapshot()
}

export async function inspectTiles(bytes: Uint8Array, lookup: (hash: string) => Promise<Uint8Array | undefined>) {
  let manifest
  try { manifest = JSON.parse(Buffer.from(bytes).toString()) } catch { throw new InvalidSnapshot() }
  check(manifest && typeof manifest.material === 'boolean' && Array.isArray(manifest.tiles) && manifest.tiles.length <= 16384)
  const tiles: Tile[] = manifest.tiles
  const header = Buffer.alloc(manifest.material ? 12 : 4)
  if (manifest.material) {
    header.writeUInt32LE(0xffffffff)
    header.writeUInt32LE(1, 4)
  }
  header.writeUInt32LE(tiles.length, header.length - 4)
  const digest = createHash('sha256').update(header)
  const origins = new Set<string>()
  const blobs = new Map<string, Uint8Array>()
  let remaining = 512 * 1024 * 1024
  for (const tile of tiles) {
    check(tile && typeof tile.hash === 'string' && /^[a-f0-9]{64}$/.test(tile.hash))
    check(tile.payload === undefined || typeof tile.payload === 'string')
    const payload = tile.payload === undefined ? await lookup(tile.hash) : Buffer.from(tile.payload, 'base64')
    check(payload && remaining > 0)
    const raw = await inflate(payload, { maxOutputLength: Math.min(remaining, 64 * 1024 * 1024) })
      .catch(() => { throw new InvalidSnapshot() })
    remaining -= raw.length
    const off = manifest.material ? 4 : 0
    check(raw.length >= off + 16 && createHash('sha256').update(raw).digest('hex') === tile.hash)
    const planes = off ? raw.readUInt32LE() : 0
    const width = raw.readUInt32LE(off + 8)
    const height = raw.readUInt32LE(off + 12)
    const origin = raw.subarray(off, off + 8).toString('hex')
    check(!origins.has(origin) && planes <= 1 && width && height &&
      raw.length === off + 16 + width * height * 4 * (planes ? 3 : 1))
    origins.add(origin)
    digest.update(raw)
    if (tile.payload !== undefined) blobs.set(tile.hash, payload)
  }
  return { data: Buffer.concat([marker, header]), hash: digest.digest('hex'), blobs, hashes: tiles.map(t => t.hash) }
}

export async function publishTiles(roomId: string, seq: number, state: unknown, layers: ReadonlyMap<string, Uint8Array>, assignment = false) {
  const versions = new Map<string, Awaited<ReturnType<typeof inspectTiles>>>()
  for (const [layer, bytes] of layers) {
    // A hash is never a capability to read pixels from a different board.
    versions.set(layer, await inspectTiles(bytes, async hash => {
      const [row] = assignment ? await prisma.$queryRaw<Stored[]>`
        SELECT t.payload FROM "AssignmentTileLink" l JOIN "SnapshotTile" t ON t.hash=l.hash
        WHERE l."folderId"=${roomId} AND l."layerId"=${layer} AND l.hash=${hash} LIMIT 1`
        : await prisma.$queryRaw<Stored[]>`
        SELECT t.payload FROM "RoomLayerSnapshot" s JOIN "SnapshotTileLink" l ON l."snapshotId"=s.id
        JOIN "SnapshotTile" t ON t.hash=l.hash
        WHERE s."roomId"=${roomId} AND s."layerId"=${layer} AND l.hash=${hash} LIMIT 1`
      return row?.payload
    }))
  }
  return prisma.$transaction(async tx => {
    const created: string[] = [], duplicated: string[] = [], mismatched: string[] = []
    if (assignment) {
      const [folder] = await tx.$queryRaw<{nextSeq:number}[]>`
        SELECT "nextSeq" FROM "AssignmentCanvasFolder" WHERE id=${roomId} FOR UPDATE`
      check(folder && seq < folder.nextSeq)
      const current = await tx.assignmentCanvasStructure.findUnique({where:{folderId:roomId}})
      if (current && Math.floor(current.seq / SNAPSHOT_SEQ_INTERVAL) >= Math.floor(seq / SNAPSHOT_SEQ_INTERVAL)) return {created,duplicated:[...layers.keys()],mismatched}
    }
    for (const [layerId, version] of versions) {
      const { data, hash, blobs, hashes } = version
      const rows = assignment ? await tx.$queryRaw<{ id:string }[]>`
        INSERT INTO "AssignmentCanvasLayerCheckpoint" ("folderId","layerId",seq,data,hash)
        VALUES (${roomId},${layerId},${seq},${data},${hash}) RETURNING "folderId" AS id`
        : await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO "RoomLayerSnapshot" (id,"roomId","layerId",seq,data,hash)
        VALUES (gen_random_uuid()::text,${roomId},${layerId},${seq},${data},${hash})
        ON CONFLICT ("roomId","layerId",seq) DO NOTHING RETURNING id`
      if (!rows.length) {
        duplicated.push(layerId)
        const existing = await tx.roomLayerSnapshot.findUnique({ where: {roomId_layerId_seq:{roomId,layerId,seq}}, select:{hash:true} })
        if (existing?.hash !== hash) mismatched.push(layerId)
        continue
      }
      for (const [key, payload] of [...blobs].sort(([a],[b]) => a.localeCompare(b))) {
        await tx.$executeRaw`INSERT INTO "SnapshotTile" (hash,payload) VALUES (${key},${payload}) ON CONFLICT DO NOTHING`
      }
      if (assignment && hashes.length) await tx.$executeRaw`
        INSERT INTO "AssignmentTileLink" ("folderId","layerId",seq,ordinal,hash)
        SELECT ${roomId},${layerId},${seq},(n-1)::int,h FROM unnest(${hashes}::text[]) WITH ORDINALITY AS x(h,n) ORDER BY h`
      else if (hashes.length) await tx.$executeRaw`
        INSERT INTO "SnapshotTileLink" ("snapshotId",ordinal,hash)
        SELECT ${rows[0].id}, (n-1)::int, h FROM unnest(${hashes}::text[]) WITH ORDINALITY AS x(h,n) ORDER BY h`
      created.push(layerId)
    }
    if (assignment) {
      await tx.assignmentCanvasStructure.upsert({
        where:{folderId:roomId}, create:{folderId:roomId,seq,state:state as object}, update:{seq,state:state as object},
      })
      await tx.assignmentCanvasLayerCheckpoint.deleteMany({where:{folderId:roomId,seq:{lt:seq-2*SNAPSHOT_SEQ_INTERVAL}}})
    } else if (state !== undefined) await tx.$executeRaw`
      INSERT INTO "RoomLayerState" (id,"roomId",seq,state,"updatedAt")
      VALUES (gen_random_uuid()::text,${roomId},${seq},${JSON.stringify(state)}::jsonb,now())
      ON CONFLICT ("roomId") DO UPDATE SET seq=excluded.seq,state=excluded.state,"updatedAt"=now()
      WHERE "RoomLayerState".seq < excluded.seq`
    return { created, duplicated, mismatched }
  }, { timeout: 15000 })
}

export async function restoreTiles(roomId: string, layerId: string, seq: number, row: {data: Uint8Array; hash: string}, assignment = false) {
  const bytes = Buffer.from(row.data)
  if (!bytes.subarray(0, marker.length).equals(marker)) return row
  const header = bytes.subarray(marker.length)
  const tiles = assignment ? await prisma.$queryRaw<Stored[]>`
    SELECT t.hash,t.payload FROM "AssignmentTileLink" l JOIN "SnapshotTile" t ON t.hash=l.hash
    WHERE l."folderId"=${roomId} AND l."layerId"=${layerId} AND l.seq=${seq} ORDER BY l.ordinal`
    : await prisma.$queryRaw<Stored[]>`
    SELECT t.hash,t.payload FROM "RoomLayerSnapshot" s JOIN "SnapshotTileLink" l ON l."snapshotId"=s.id
    JOIN "SnapshotTile" t ON t.hash=l.hash
    WHERE s."roomId"=${roomId} AND s."layerId"=${layerId} AND s.seq=${seq} ORDER BY l.ordinal`
  if (tiles.length !== header.readUInt32LE(header.length - 4)) return null
  const digest = createHash('sha256').update(header)
  const chunks: Buffer[] = []
  await pipeline(async function* () {
    yield header
    for (const tile of tiles) {
      const raw = await inflate(tile.payload, { maxOutputLength: 64 * 1024 * 1024 })
      digest.update(raw)
      yield raw
    }
  }, createGzip(), async source => { for await (const chunk of source) chunks.push(chunk) })
  return digest.digest('hex') === row.hash ? {data: Buffer.concat(chunks), hash: row.hash} : null
}
