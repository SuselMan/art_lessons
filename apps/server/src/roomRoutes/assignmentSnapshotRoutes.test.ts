import Fastify from 'fastify'
import { expect, it, vi } from 'vitest'
import { registerAssignmentSnapshots } from './assignmentSnapshotRoutes.js'

const access = vi.hoisted(() => vi.fn())
const find = vi.hoisted(() => vi.fn())
vi.mock('../rooms/assignmentCanvasAccess.js', () => ({ assignmentCanvasAccess: access }))
vi.mock('../db/prisma.js', () => ({ prisma: {
  assignmentCanvasStructure: { findUnique: find },
  assignmentCanvasOperation: { findMany: find },
  assignmentCanvasLayerCheckpoint: { findUnique: find },
} }))

it('rechecks folder membership for index, bytes and publication, even after an allowed read', async () => {
  const app = Fastify()
  app.addHook('preHandler', async request => { request.userId = 'viewer' })
  registerAssignmentSnapshots(app, 100000)
  const url = '/api/rooms/lesson/folders/other/snapshots'
  try {
    access.mockResolvedValue({canDraw:false})
    find.mockResolvedValue(null)
    expect((await app.inject({url})).statusCode).toBe(204)
    expect((await app.inject({url,method:'POST',payload:{}})).statusCode).toBe(403)
    access.mockResolvedValue(null)
    expect((await app.inject({url})).statusCode).toBe(403)
    expect((await app.inject({url:url+'/ink/100'})).statusCode).toBe(403)
    expect(access).toHaveBeenCalledTimes(4)
    expect(access).toHaveBeenLastCalledWith('lesson','other','viewer')
    expect(find).toHaveBeenCalledTimes(1)
    access.mockResolvedValue({canDraw:true})
    find.mockResolvedValue([{data:{type:'stroke',layerId:'ink',seq:1}}])
    expect((await app.inject({url,method:'POST',payload:{seq:1,layers:{foreign:'t1:{}'}}})).statusCode).toBe(400)
  } finally { await app.close() }
})
