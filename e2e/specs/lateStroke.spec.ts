import { expect, test } from '@playwright/test'
import { interruptTransport } from '../support/network'
import { createRoom, drawStroke, inkHashes, joinRoom, operations, waitForOperations, waitForRoomReady } from '../support/room'

test('A2: offline stroke survives Undo once, even after Redo and reload', { tag: '@two-browsers' }, async ({ page, browser }) => {
  test.setTimeout(300_000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  const layer = await page.evaluate(() => {
    const layerId = crypto.randomUUID()
    window.__engine!.appendOperation({ type: 'layer_add', id: crypto.randomUUID(), layerId,
      name: 'Clouds', userId: window.__roomStore!.getState().userId, timestamp: Date.now() })
    return layerId
  })
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  const peer = await browser.newPage()
  try {
    const transport = await interruptTransport(peer)
    await joinRoom(peer, room, 'Offline artist')
    await peer.evaluate(id => {
      const store = window.__roomStore!
      store.setState({ layerState: { ...store.getState().layerState, activeId: id, selectedIds: [id] } })
      window.__engine!.setActiveLayer(id)
    }, layer)
    await peer.context().setOffline(true)
    await transport.cut()
    await expect(peer.getByRole('banner').getByRole('status').filter({ hasText: 'No connection' })).toBeVisible()
    await drawStroke(peer, [[610, 350], [700, 390]])
    await waitForOperations(peer, 'stroke')
    const original = (await operations(peer)).find(op => op.type === 'stroke')!
    expect(original.layerId).toBe(layer)
    const ink = await inkHashes(peer, layer)
    expect(ink.length).toBeGreaterThan(0)
    await page.keyboard.press('Control+z')
    await waitForOperations(page, 'operation_undo')
    transport.restore()
    await peer.context().setOffline(false)
    await expect.poll(async () => (await operations(page)).filter(op => op.type === 'stroke').length,
      { timeout: 60_000 }).toBe(1)
    const copy = (await operations(page)).find(op => op.type === 'stroke')!
    expect(copy.id).not.toBe(original.id)
    expect(copy.layerId).not.toBe(layer)
    expect(copy.strokeId).toBe(original.strokeId)
    await expect.poll(() => inkHashes(page, copy.layerId)).toEqual(ink)
    await expect(peer.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
    await page.keyboard.press('Control+Shift+z')
    await waitForOperations(peer, 'operation_redo')
    await peer.reload()
    await waitForRoomReady(peer)
    for (const client of [page, peer]) {
      await waitForOperations(client, 'operation_redo')
      const log = await operations(client)
      expect(log.filter(op => op.type === 'stroke').map(op => op.id)).toEqual([copy.id])
      expect(log.filter(op => op.type === 'layer_add')).toHaveLength(2)
      expect(await inkHashes(client, layer)).toEqual([])
      await expect.poll(() => inkHashes(client, copy.layerId)).toEqual(ink)
    }
  } finally { await peer.close() }
})
