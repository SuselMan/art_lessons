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
  await page.getByRole('button', { name: 'Add layer', exact: true }).click()
  await page.waitForFunction(() => window.__engine!.getOperations().some(op =>
    op.type === 'layer_add' && op.seq !== undefined))
  const source = await page.evaluate(() => {
    const ops = window.__engine!.getOperations()
    const template = ops.find(op => op.type === 'stroke')
    const layer = ops.find(op => op.type === 'layer_add')
    if (!template || !layer) throw new Error('missing stroke or new layer')
    return { ...template, layerId: layer.layerId, seq: undefined, id: crypto.randomUUID(), strokeId: crypto.randomUUID() }
  })
  await page.getByRole('button', { name: /^Delete (layer|selected)$/ }).click()
  await page.waitForFunction(id => window.__engine!.getOperations().some(op =>
    op.type === 'layer_delete' && op.layerIds.includes(id) && op.seq !== undefined), source.layerId)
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
  const recovered = () => page.evaluate(({ strokeId, originalId }) => {
    const ops = window.__engine!.getOperations()
    return ops.filter(op => op.type === 'stroke' && op.strokeId === strokeId).map(op => ({
      id: op.id, original: op.id === originalId, confirmed: op.seq !== undefined, layer: op.type === 'stroke' && ops.some(add => add.type === 'layer_add' && add.layerId === op.layerId),
    }))
  }, { strokeId: source.strokeId, originalId: source.id })
  // During rehydration the original may be visible before the replacement is committed.
  await expect.poll(recovered, { timeout: 45_000 }).toEqual([{ id: expect.any(String), original: false, confirmed: true, layer: true }])
  await expect(saved).toBeVisible()
  const copy = await recovered()
  expect(copy[0].id).not.toBe(source.id)
  await page.reload()
  await waitForRoomReady(page)
  await expect.poll(recovered).toEqual(copy)
})
