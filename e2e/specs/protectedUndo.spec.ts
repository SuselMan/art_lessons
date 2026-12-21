import { expect, test } from '@playwright/test'
import { createRoom, drawStroke, inkHashes, joinRoom, operations, waitForOperations, waitForRoomReady } from '../support/room'

test('A1: peer work survives held Undo, a separate Undo, Redo and a new join', async ({ page, browser }) => {
  test.setTimeout(300_000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  await drawStroke(page, [[500, 250], [580, 280]])
  await waitForOperations(page, 'stroke')
  const earlier = (await operations(page)).find(op => op.type === 'stroke')!.id
  const saved = page.getByRole('status').filter({ hasText: 'Saved' })
  await expect(saved).toBeVisible()
  const layer = await page.evaluate(() => {
    const layerId = crypto.randomUUID()
    window.__engine!.appendOperation({ type: 'layer_add', id: crypto.randomUUID(), layerId,
      name: 'Clouds', userId: window.__roomStore!.getState().userId, timestamp: Date.now() })
    return layerId
  })
  await expect(saved).toBeVisible()
  const peer = await browser.newPage()
  try {
    await joinRoom(peer, room, 'Second artist')
    await peer.evaluate(id => {
      const store = window.__roomStore!
      store.setState({ layerState: { ...store.getState().layerState, activeId: id, selectedIds: [id] } })
      window.__engine!.setActiveLayer(id)
    }, layer)
    await drawStroke(peer, [[610, 350], [700, 390]])
    await waitForOperations(page, 'stroke', 2)
    const ink = await inkHashes(peer, layer)
    expect(ink.length).toBeGreaterThan(0)
    await expect.poll(() => inkHashes(page, layer)).toEqual(ink)
    await page.keyboard.down('Control')
    await page.keyboard.down('z')
    await page.keyboard.down('z')
    await expect(page.getByText('Cannot undo layer creation. Other participants have worked on this layer.')).toBeVisible()
    await page.keyboard.down('z')
    await page.keyboard.up('z')
    await page.keyboard.up('Control')
    await expect(saved).toBeVisible()
    expect((await operations(page)).some(op => op.type === 'operation_undo')).toBe(false)
    expect(await inkHashes(peer, layer)).toEqual(ink)
    expect(await inkHashes(page, layer)).toEqual(ink)
    await page.keyboard.press('Control+z')
    await waitForOperations(peer, 'operation_undo')
    expect((await operations(peer)).filter(op => op.type === 'operation_undo')).toMatchObject([{ targetOpId: earlier }])
    await page.keyboard.press('Control+Shift+z')
    await waitForOperations(peer, 'operation_redo')
    expect((await operations(peer)).filter(op => op.type === 'operation_redo')).toMatchObject([{ targetOpId: earlier }])
    const newcomer = await browser.newPage()
    try {
      await joinRoom(newcomer, room, 'New artist')
      await expect.poll(() => inkHashes(newcomer, layer)).toEqual(ink)
    } finally { await newcomer.close() }
  } finally { await peer.close() }
})
