import Fastify from 'fastify'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { BrushStorage, empty } from './storage.js'
import { BrushSamples, sampleKey } from './samples.js'
import { registerBrushGalleryRoutes } from './galleryRoutes.js'
import { brushReference } from './contentAddressing.js'
import { mayReadBoardContent } from '../rooms/boardContentAccess.js'
vi.mock('../rooms/boardContentAccess.js', () => ({ mayReadBoardContent: vi.fn(async () => true) }))
vi.mock('../db/prisma.js', () => ({ prisma: { room: { findUnique: vi.fn(async ({ where }: { where: { id: string } }) => ({ id: where.id, lessonId: where.id === 'board' ? 'lesson' : null, ownerId: 'alice', closedAt: null })) } } }))
const dirs: string[] = []
afterEach(() => { vi.clearAllMocks(); vi.mocked(mayReadBoardContent).mockResolvedValue(true); for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }) })
async function fixture(operator = empty(), includeCatalogBrush = false) {
  const dir = mkdtempSync(join(tmpdir(), 'brush-gallery-http-')); dirs.push(dir)
  const storage = new BrushStorage(dir), personal = empty()
  personal.brushes.push({ name: 'Private pen', source: 'private.kpp', warnings: [], descriptor: {
    id: 'imported-' + 'a'.repeat(16), version: 1, model: 'stamp', category: 'paint',
    tip: { kind: 'round', hardness: 1, aspect: 1, rotation: 'fixed', angle: 0 }, paperInteraction: 0, spacing: .1, flow: 1, flowPer: 'pass', opacity: 1, pressureSmoothingPx: 0,
    sizeByPressure: [[0, 1], [1, 1]], flowByPressure: [[0, 1], [1, 1]], opacityByPressure: [[0, 1], [1, 1]],
  } })
  if (includeCatalogBrush) operator.brushes.push(personal.brushes[0])
  storage.install('alice', personal, new Map())
  const app = Fastify(), notify = vi.fn(), samples = new BrushSamples(storage, undefined, () => {})
  app.addHook('onRequest', async request => { request.userId = typeof request.headers['x-test-user'] === 'string' ? request.headers['x-test-user'] : 'alice' })
  await registerBrushGalleryRoutes(app, storage, operator, samples, notify)
  return { app, storage, personal, notify, samples }
}
it('serves stock previews without loading brush sets and still checks room access', async () => {
  const { app, storage, personal, samples } = await fixture(empty(), true)
  const readLibrary = vi.spyOn(storage, 'library')
  try {
    for (const key of [sampleKey('pencil'), sampleKey(personal.brushes[0])]) {
      writeFileSync(samples.path(key), Buffer.from('test preview'))
      const url = '/api/brush-gallery/previews/' + key + '?roomId=lesson'
      expect((await app.inject(url)).statusCode).toBe(200)
      vi.mocked(mayReadBoardContent).mockResolvedValueOnce(false)
      expect((await app.inject(url)).statusCode).toBe(403)
    }
    expect(readLibrary).not.toHaveBeenCalled()
  } finally { await app.close() }
})
it('isolates uploads and hash-addressed previews even when another user knows their reference', async () => {
  const { app, storage, personal, samples } = await fixture()
  try {
    const brush = personal.brushes[0], ref = brushReference(brush), key = sampleKey(brush)
    writeFileSync(samples.path(key), Buffer.from('test preview'))
    expect((await app.inject('/api/brush-gallery?tab=uploads')).json().items).toHaveLength(1)
    expect((await app.inject({ url: '/api/brush-gallery?tab=uploads', headers: { 'x-test-user': 'bob' } })).json().items).toEqual([])
    expect((await app.inject({ method: 'POST', url: '/api/brush-gallery/resolve', headers: { 'x-test-user': 'bob' }, payload: { references: [ref] } })).statusCode).toBe(404)
    expect((await app.inject({ url: '/api/brush-gallery/previews/' + key, headers: { 'x-test-user': 'bob' } })).statusCode).toBe(404)
    storage.pin('lesson', 'alice', [ref])
    expect((await app.inject({ url: '/api/brush-gallery/previews/' + key + '?roomId=lesson', headers: { 'x-test-user': 'bob' } })).statusCode).toBe(200)
    vi.mocked(mayReadBoardContent).mockResolvedValue(false)
    expect((await app.inject({ url: '/api/brush-gallery/previews/' + key + '?roomId=lesson', headers: { 'x-test-user': 'bob' } })).statusCode).toBe(403)
  } finally { await app.close() }
})
it('uses the lesson selection across boards and denies edits to ordinary participants', async () => {
  const { app, storage, personal, notify } = await fixture(), ref = brushReference(personal.brushes[0])
  try {
    const payload = { references: ['native:pencil', ref] }
    expect((await app.inject({ method: 'PATCH', url: '/api/rooms/board/brush-selection', headers: { 'x-test-user': 'bob' }, payload })).statusCode).toBe(403)
    expect((await app.inject({ method: 'PATCH', url: '/api/rooms/board/brush-selection', payload })).statusCode).toBe(200)
    expect(notify).toHaveBeenCalledWith('lesson')
    expect(storage.library('rooms','lesson').brushes).toEqual([])
    storage.pin('lesson','alice',[ref])
    expect((await app.inject('/api/rooms/lesson/brush-selection')).json().references).toEqual(payload.references)
    expect((await app.inject({ method: 'PATCH', url: '/api/rooms/board/brush-selection', payload: { references: ['native:pencil'] } })).statusCode).toBe(200)
    expect(storage.library('rooms', 'lesson').brushes).toEqual(personal.brushes)
  } finally { await app.close() }
})
it('validates pagination and keeps favorites per user', async () => {
  const { app } = await fixture()
  try {
    for (const query of ['limit=1000', 'offset=-1', 'tab=unknown']) expect((await app.inject('/api/brush-gallery?' + query)).statusCode).toBe(400)
    expect((await app.inject({ method: 'PATCH', url: '/api/brush-gallery/favorites', payload: { reference: 'native:pencil', favorite: true } })).statusCode).toBe(200)
    expect((await app.inject('/api/brush-gallery?tab=favorites')).json().items).toHaveLength(1)
    expect((await app.inject({ url: '/api/brush-gallery?tab=favorites', headers: { 'x-test-user': 'bob' } })).json().items).toHaveLength(0)
  } finally { await app.close() }
})

it.each([
  { name: 'Eraser Tip', correctedId: '23d1a828eed511bef55a6eb5', version: 27, role: 'eraser',
    old: [['1e41924549ea74e7703132a5', 27]] as const },
  { name: 'RGBA Rake', correctedId: '2bdf23bc6ead4b255d1afab4', version: 34, role: 'drawing',
    old: [['84bbbf1a5609b7b646fba403', 34], ['0b2c3de5de2b00ad8183e55c', 128]] as const },
])('uses the corrected $name in saved selections while keeping historical strokes resolvable', async ({
  name, correctedId, version, role, old,
}) => {
  const descriptor = {
    version, model: 'stamp', category: 'paint',
    tip: { kind: 'round', hardness: 1, aspect: 1, rotation: 'fixed', angle: 0 },
    paperInteraction: 0, spacing: .1, flow: 1, flowPer: 'pass', opacity: 1, pressureSmoothingPx: 0,
    sizeByPressure: [[0, 1], [1, 1]], flowByPressure: [[0, 1], [1, 1]], opacityByPressure: [[0, 1], [1, 1]],
  } satisfies Omit<ReturnType<typeof empty>['brushes'][number]['descriptor'], 'id'>
  const operator = empty(), row = { name, source: 'stock.kpp', warnings: [] }
  const archived = old.map(([id, version]) => ({
    ...row, archived: true, replacedBy: `brush:imported-${correctedId}@${descriptor.version}`, descriptor: { ...descriptor, id: 'imported-' + id, version },
  }))
  const corrected = {
    ...row,
    descriptor: { ...descriptor, id: 'imported-' + correctedId,
      ...(role === 'eraser' ? { behavior: { version: 2 as const, erase: true } } : {}) },
  }
  operator.brushes.push(...archived, corrected)
  const legacy = archived.map(brushReference), current = brushReference(corrected)
  const { app, storage } = await fixture(operator)
  try {
    storage.replaceSelection('lesson', 'alice', ['native:pencil', ...legacy], operator)
    storage.pin('board', 'alice', legacy, operator)
    storage.atomic(storage.path('preferences', 'alice'), legacy)
    const selection = await app.inject('/api/rooms/board/brush-selection')
    expect(selection.json().references).toEqual(['native:pencil', current])
    for (const tab of ['library', 'favorites']) {
      const gallery = await app.inject('/api/brush-gallery?tab=' + tab + '&q=' + encodeURIComponent(name))
      expect(gallery.json().items).toMatchObject([{ reference: current, role }])
    }
    const patch = await app.inject({
      method: 'PATCH', url: '/api/rooms/board/brush-selection', payload: { references: legacy },
    })
    expect(patch.statusCode).toBe(role === 'eraser' ? 400 : 200)
    if (role === 'eraser') expect(patch.json().error).toBe('last_drawing_brush')
    expect(storage.library('rooms', 'board').brushes.map(brushReference)).toEqual(legacy)
  } finally { await app.close() }
})
