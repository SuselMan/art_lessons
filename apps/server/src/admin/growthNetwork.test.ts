import Fastify from 'fastify'
import { expect, it, vi } from 'vitest'
import { registerBetaRoutes } from './betaRoutes.js'

const { insert, count } = vi.hoisted(() => ({ insert: vi.fn(), count: vi.fn() }))
vi.mock('../db/prisma.js', () => ({ prisma: { $executeRaw: insert, growthCount: { upsert: count } } }))
it('keys traffic by trusted proxy IP only and skips opted-out requests and crawlers', async () => {
  vi.stubEnv('GROWTH_SECRET', 'test-only')
  const app = Fastify({ trustProxy: 1 })
  try {
    registerBetaRoutes(
      app,
      async () => undefined,
      () => new Set(),
    )
    const send = (ip: string, headers = {}, extra = {}) =>
      app.inject({
        method: 'POST',
        url: '/api/growth',
        headers: { 'x-forwarded-for': ip, ...headers },
        payload: { source: 'direct', campaign: 'none', event: 'landing', ...extra },
      })
    expect((await send('192.0.2.1')).statusCode).toBe(200)
    await send('192.0.2.45, 192.0.2.1', {}, { visitor: 'invalid' })
    await send('192.0.2.2')
    const keys = insert.mock.calls.map((args) => args[1])
    expect(keys[0]).toMatch(/^net1:[a-f0-9]{64}$/)
    expect(keys[1]).toBe(keys[0])
    expect(keys[2]).not.toBe(keys[0])
    for (const headers of [
      { dnt: '1' },
      { 'sec-gpc': '1' },
      { 'user-agent': 'Googlebot' },
      { 'sec-fetch-site': 'cross-site' },
    ])
      await send('192.0.2.3', headers)
    expect((await send('192.0.2.3', {}, { post: 'unknown' })).statusCode).toBe(400)
    expect(count).toHaveBeenCalledTimes(3)
    expect(insert).toHaveBeenCalledTimes(3)
  } finally {
    await app.close()
    vi.unstubAllEnvs()
  }
})
