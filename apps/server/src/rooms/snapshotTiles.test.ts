import { createHash } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { prisma } from '../db/prisma.js'
import { inspectTiles, InvalidSnapshot, publishTiles, restoreTiles } from './snapshotTiles.js'

function frame(x: number, material = false) {
  const raw = Buffer.alloc(material ? 32 : 20)
  const offset = material ? 4 : 0
  if (material) raw.writeUInt32LE(1)
  raw.writeInt32LE(x, offset)
  raw.writeUInt32LE(1, offset + 8)
  raw.writeUInt32LE(1, offset + 12)
  raw[raw.length-1] = 77
  return { hash: createHash('sha256').update(raw).digest('hex'), payload: gzipSync(raw).toString('base64') }
}
const encode = (tiles: unknown[], material = false) => Buffer.from(JSON.stringify({material, tiles}))
it('authenticates uncompressed frames, coordinates and both material planes', async () => {
  const tile = frame(-1024,true)
  const missing = async () => undefined
  const full = await inspectTiles(encode([tile],true),missing)
  const reused = await inspectTiles(encode([{hash:tile.hash}],true),async hash => full.blobs.get(hash))
  expect(reused.hash).toBe(full.hash)
  expect(reused.blobs.size).toBe(0)
  for (const bad of [encode([tile]), encode([tile,tile],true), encode([{hash:tile.hash}],true),
    encode([{...tile,hash:'0'.repeat(64)}],true),encode([{...tile,payload:'xxxx'}],true)]) {
    await expect(inspectTiles(bad,missing)).rejects.toThrow(InvalidSnapshot)
  }
})

// Runs only against a disposable schema prepared by the integration harness.
it.skipIf(!process.env.SNAPSHOT_TEST_SCHEMA)('publishes atomically, isolates boards and collects only unreachable tiles', async () => {
  const [scope] = await prisma.$queryRaw<{name:string}[]>`SELECT current_schema() AS name`
  expect(scope.name).toMatch(/^qa_tile_[0-9]+$/)
  // The range check and foreign keys must succeed before the deliberately
  // failing last statement. A rejection on a missing parent proves no rollback.
  const owner = await prisma.user.create({ data: {} })
  await prisma.room.createMany({ data: ['a', 'b', 'rollback'].map(id => ({
    id, name: id, paper: 'white', ownerId: owner.id,
  })) })
  await prisma.assignment.create({ data: {
    lessonId: 'a', name: 'Tile isolation', order: 0,
    folders: { create: ['alice', 'bob'].map(id => ({ id, ownerId: id, name: id, nextSeq: 202 })) },
  } })
  const tile = frame(-128)
  const initial = new Map([['layer',encode([tile])]])
  // Force a failure in the last statement, after the manifest and links.
  await prisma.$executeRaw`ALTER TABLE "RoomLayerState" ADD CONSTRAINT qa_commit CHECK ("roomId" <> 'rollback')`
  await expect(publishTiles('rollback',100,{},initial)).rejects.toThrow()
  expect(await prisma.roomLayerSnapshot.count({where:{roomId:'rollback'}})).toBe(0)
  expect(await prisma.$queryRaw`SELECT hash FROM "SnapshotTile"`).toEqual([])
  await publishTiles('a',100,{},initial)
  const delta = new Map([['layer',encode([{hash:tile.hash},frame(0)])]])
  await expect(publishTiles('b',200,{},delta)).rejects.toThrow(InvalidSnapshot)
  await publishTiles('a',200,{},delta)
  expect((await publishTiles('a',200,{},delta)).duplicated).toEqual(['layer'])
  await prisma.roomLayerSnapshot.deleteMany({where:{roomId:'a',seq:100}})
  const row = await prisma.roomLayerSnapshot.findFirstOrThrow({where:{roomId:'a'},select:{data:true,hash:true}})
  const data = (await restoreTiles('a','layer',200,row))!.data
  expect(gunzipSync(data)).toEqual(Buffer.concat([Buffer.from([2,0,0,0]),gunzipSync(Buffer.from(tile.payload,'base64')),gunzipSync(Buffer.from(frame(0).payload,'base64'))]))
  await prisma.roomLayerSnapshot.deleteMany({where:{roomId:'a'}})
  await publishTiles('alice',100,{},initial,true)
  await expect(publishTiles('bob',200,{},delta,true)).rejects.toThrow(InvalidSnapshot)
  await publishTiles('alice',200,{},delta,true)
  expect((await publishTiles('alice',201,{},delta,true)).duplicated).toEqual(['layer'])
  const checkpoint = await prisma.assignmentCanvasLayerCheckpoint.findFirstOrThrow({where:{folderId:'alice',seq:200}})
  expect(gunzipSync((await restoreTiles('alice','layer',200,checkpoint,true))!.data)).toEqual(gunzipSync(data))
  await prisma.assignmentCanvasLayerCheckpoint.deleteMany({where:{folderId:'alice'}})
  expect(await prisma.$queryRaw`SELECT hash FROM "SnapshotTile"`).toEqual([])
})
