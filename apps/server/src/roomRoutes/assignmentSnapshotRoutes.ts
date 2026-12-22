import type { FastifyInstance } from 'fastify'
import { assignmentLayerId, INITIAL_LAYER_ID, type Operation } from '@grafetto/shared'
import { apiRoute } from '../http/apiRoute.js'
import { prisma } from '../db/prisma.js'
import { assignmentCanvasAccess } from '../rooms/assignmentCanvasAccess.js'
import { InvalidSnapshot, publishTiles, restoreTiles } from '../rooms/snapshotTiles.js'
import { buildStructuralLog, deriveLayerIds } from '../rooms/structuralLog.js'

export function registerAssignmentSnapshots(app: FastifyInstance, bodyLimit: number) {
  apiRoute(app,'GET /api/rooms/:roomId/folders/:folderId/snapshots',async (request,reply) => {
    const {roomId,folderId} = request.params
    if (!await assignmentCanvasAccess(roomId,folderId,request.userId)) return reply.code(403).send({error:'forbidden'})
    reply.header('Cache-Control','private, no-store')
    const state = await prisma.assignmentCanvasStructure.findUnique({where:{folderId}})
    if (!state) return reply.code(204).send(undefined)
    const layers = await prisma.assignmentCanvasLayerCheckpoint.findMany({
      where:{folderId,seq:state.seq}, select:{layerId:true,seq:true,hash:true,verification:true},
    })
    if (!layers.length || layers.some(l => l.verification === 'disputed')) return reply.code(204).send(undefined)
    return {seq:state.seq,layers:layers.map(({layerId,seq,hash}) => ({layerId,seq,hash}))}
  })
  apiRoute(app,'GET /api/rooms/:roomId/folders/:folderId/snapshots/:layerId/:seq',async (request,reply) => {
    const {roomId,folderId,layerId} = request.params
    if (!await assignmentCanvasAccess(roomId,folderId,request.userId)) return reply.code(403).send({error:'forbidden'})
    const seq = Number(request.params.seq)
    if (!Number.isSafeInteger(seq) || seq <= 0) return reply.code(400).send({error:'bad_request'})
    const row = await prisma.assignmentCanvasLayerCheckpoint.findUnique({where:{folderId_layerId_seq:{folderId,layerId,seq}}})
    const blob = row && row.verification !== 'disputed' && await restoreTiles(folderId,layerId,seq,row,true)
    if (!blob) return reply.code(404).send({error:'not_found'})
    reply.header('Cache-Control','private, no-store')
    return reply.type('application/octet-stream').send(Buffer.from(blob.data))
  })
  apiRoute(app,'POST /api/rooms/:roomId/folders/:folderId/snapshots',{bodyLimit},async (request,reply) => {
    const {roomId,folderId} = request.params
    const access = await assignmentCanvasAccess(roomId,folderId,request.userId)
    if (!access?.canDraw) return reply.code(403).send({error:'forbidden'})
    const {seq,layers} = request.body
    if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq <= 0 || !layers || typeof layers !== 'object'
        || !Object.keys(layers).length || Object.values(layers).some(v => typeof v !== 'string' || !v.startsWith('t1:'))) {
      return reply.code(400).send({error:'bad_request'})
    }
    const rows = await prisma.assignmentCanvasOperation.findMany({
      where:{folderId,seq:{lte:seq}},orderBy:{seq:'asc'},select:{data:true},
    })
    const log = buildStructuralLog(rows.map(row => row.data as Operation))
    const {aliveIds} = deriveLayerIds(log,[assignmentLayerId(folderId,INITIAL_LAYER_ID)])
    for (const {op} of log) if (op.type === 'folder_add') aliveIds.delete(op.layerId)
    if (rows.length !== seq || aliveIds.size !== Object.keys(layers).length ||
      Object.keys(layers).some(id => !aliveIds.has(id) || !id.startsWith(assignmentLayerId(folderId,'')))) {
      return reply.code(400).send({error:'bad_request'})
    }
    try {
      const result = await publishTiles(folderId,seq,{layers:[...aliveIds]},
        new Map(Object.entries(layers).map(([id,value]) => [id,Buffer.from(value.slice(3))])),true)
      return {ok:true as const,stored:result.created.length,duplicate:result.duplicated.length}
    } catch (error) {
      if (error instanceof InvalidSnapshot) return reply.code(400).send({error:'bad_request'})
      throw error
    }
  })
}
