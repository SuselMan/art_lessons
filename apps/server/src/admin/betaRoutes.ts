import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { prisma } from '../db/prisma.js'
import { apiRoute } from '../http/apiRoute.js'

const kinds = ['problem', 'idea', 'review']
const states = ['new', 'progress', 'closed']
const sources = 'direct telegram vk youtube pinterest x discord dtf pikabu reddit instagram threads bluesky tiktok'.split(' ')
const campaigns = 'none beta_class beta_krita beta_graphite beta_duet beta_review beta_export beta_lesson'.split(' ')
const valid = (value: unknown, allowed: string[]): value is string => typeof value === 'string' && allowed.includes(value)
const optional = (value: unknown, max: number): value is string | undefined =>
  value === undefined || (typeof value === 'string' && value.length <= max && !value.includes('\0'))

export function registerBetaRoutes(app: FastifyInstance, preHandler: (req: FastifyRequest, reply: FastifyReply) => Promise<FastifyReply | undefined>) {
  apiRoute(app, 'POST /api/feedback', {
    bodyLimit: 24000, config: { skipIdentity: true, rateLimit: { max: 12, timeWindow: '5 minutes' } },
  }, async (req, reply) => {
    const { requestId, kind, body, contact, diagnostics } = req.body ?? {}
    if (typeof requestId !== 'string' || !/^[a-f0-9]{32}$/.test(requestId) || !valid(kind, kinds)
      || !optional(body, 4000) || !body?.trim() || !optional(contact, 200) || !optional(diagnostics, 200)) {
      return reply.code(400).send({ error: 'invalid_feedback' })
    }
    // A nonempty, idempotent update lets Prisma use atomic INSERT ON CONFLICT on PostgreSQL.
    return prisma.feedback.upsert({
      where: { requestId }, update: { requestId }, select: { id: true },
      create: { requestId, kind, body: body.trim(), contact: contact?.trim() || null, diagnostics },
    })
  })

  apiRoute(app, 'GET /api/admin/feedback', { preHandler }, async (req, reply) => {
    const { kind, status, offset } = req.query
    const skip = Number(offset ?? 0)
    if ((kind !== undefined && !valid(kind, kinds)) || (status !== undefined && !valid(status, states))
      || !Number.isInteger(skip) || skip < 0 || skip > 10000000) return reply.code(400).send({ error: 'invalid_filter' })
    const where = { kind, status }
    reply.header('Cache-Control', 'no-store')
    const [rows, total, fresh] = await prisma.$transaction([
      prisma.feedback.findMany({ where, skip, take: 50, orderBy: { id: 'desc' }, omit: { requestId: true } }),
      prisma.feedback.count({ where }), prisma.feedback.count({ where: { status: 'new' } }),
    ])
    return { rows: rows.map(row => ({ ...row, createdAt: row.createdAt.toISOString() })), total, fresh }
  })

  apiRoute(app, 'POST /api/admin/feedback/:id', { preHandler }, async (req, reply) => {
    const id = Number(req.params.id)
    const status = req.body?.status
    if (req.headers['sec-fetch-site'] === 'cross-site' || !Number.isInteger(id) || id < 1 || id > 2147483647
      || !valid(status, states)) return reply.code(400).send({ error: 'invalid_status' })
    const result = await prisma.feedback.updateMany({ where: { id }, data: { status } })
    if (!result.count) return reply.code(404).send({ error: 'not_found' })
    return { ok: true as const }
  })

  apiRoute(app, 'POST /api/growth', {
    bodyLimit: 512, config: { skipIdentity: true, rateLimit: { max: 240, timeWindow: '1 minute' } },
  }, async (req, reply) => {
    const { source, campaign, event } = req.body ?? {}
    if (!valid(source, sources) || !valid(campaign, campaigns) || !valid(event, ['landing', 'help', 'editor', 'draw'])) {
      return reply.code(400).send({ error: 'invalid_event' })
    }
    const day = new Date()
    day.setUTCHours(0, 0, 0, 0)
    const key = { day, source, campaign, event }
    await prisma.growthCount.upsert({
      where: { day_source_campaign_event: key }, create: key, update: { count: { increment: 1 } },
    })
    return { ok: true as const }
  })

  apiRoute(app, 'GET /api/admin/growth', { preHandler }, async () => {
    const day = new Date()
    day.setUTCHours(0, 0, 0, 0)
    day.setUTCDate(day.getUTCDate() - 29)
    const rows = await prisma.growthCount.groupBy({
      by: ['source', 'campaign', 'event'], where: { day: { gte: day } }, _sum: { count: true },
      orderBy: [{ source: 'asc' }, { campaign: 'asc' }],
    })
    return { since: day.toISOString(), rows: rows.map(({ _sum, ...key }) => ({ ...key, count: _sum.count ?? 0 })) }
  })
}
