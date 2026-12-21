import { expect, test } from '@playwright/test'
import { createRoom, drawStroke, waitForOperations, waitForRoomReady } from '../support/room'

test('A3: a late stroke survives reload before recovery and returns exactly once', async ({ page }) => {
  test.setTimeout(180_000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  await drawStroke(page, [[500, 250], [580, 280]])
  await waitForOperations(page, 'stroke')
  const saved = page.getByRole('status').filter({ hasText: 'Saved' })
  await expect(saved).toBeVisible()
  // The target really existed and was deleted on the server. Only the late
  // packet is seeded locally, simulating a device reconnecting with a backlog.
  const source = await page.evaluate(() => {
    const engine = window.__engine!
    const template = engine.getOperations().find(op => op.type === 'stroke')
    if (!template || template.type !== 'stroke') throw new Error('missing stroke')
    const userId = window.__roomStore!.getState().userId
    const layerId = crypto.randomUUID()
    engine.appendOperation({ id: crypto.randomUUID(), userId, type: 'layer_add', layerId, name: 'Sky', timestamp: Date.now() })
    return { ...template, userId, layerId, seq: undefined, id: crypto.randomUUID(), strokeId: crypto.randomUUID() }
  })
  // The previous Saved toast can still be visible before the new layer's ACK.
  await page.waitForFunction(id => window.__engine!.getOperations().some(op =>
    op.type === 'layer_add' && op.layerId === id && op.seq !== undefined), source.layerId)
  await page.evaluate(layerId => {
    const engine = window.__engine!
    const visibleSeq = engine.getOperations().find(op => op.type === 'layer_add' && op.layerId === layerId)?.seq
    if (!visibleSeq) throw new Error('missing confirmed layer')
    engine.appendOperation({ id: crypto.randomUUID(), userId: window.__roomStore!.getState().userId,
      type: 'layer_delete', layerIds: [layerId], visibleSeq, timestamp: Date.now() })
  }, source.layerId)
  await expect(saved).toBeVisible()
  await page.evaluate(async ({ source, room }) => {
    const url = '/src/pages/Room/net/outboxStorage.ts'
    const { createIndexedDbOutboxStorage } = await import(url) as typeof import('../../apps/web/src/pages/Room/net/outboxStorage')
    await createIndexedDbOutboxStorage().put({ op: source, roomId: room, attempts: 0, nextRetryAt: 0 })
  }, { source, room })
  await page.reload()
  await page.waitForFunction(async ({ room, id }) => {
    const url = '/src/pages/Room/net/outboxStorage.ts'
    const { createIndexedDbOutboxStorage } = await import(url) as typeof import('../../apps/web/src/pages/Room/net/outboxStorage')
    return (await createIndexedDbOutboxStorage().getAll(room)).some(e => e.op.id === id && e.recovery === 'source')
  }, { room, id: source.id }, { polling: 50, timeout: 30_000 })
  await page.reload()
  await waitForRoomReady(page)
  const recovered = () => page.evaluate(strokeId => {
    const ops = window.__engine!.getOperations()
    return ops.filter(op => op.type === 'stroke' && op.strokeId === strokeId).map(op => ({
      id: op.id, layer: op.type === 'stroke' && ops.some(add => add.type === 'layer_add' && add.layerId === op.layerId),
    }))
  }, source.strokeId)
  await expect.poll(recovered).toEqual([{ id: expect.any(String), layer: true }])
  await expect(saved).toBeVisible()
  const copy = await recovered()
  expect(copy[0].id).not.toBe(source.id)
  await page.reload()
  await waitForRoomReady(page)
  await expect.poll(recovered).toEqual(copy)
})
