import { expect, test, type Page } from '@playwright/test'
import { activeLayerId, createRoom, drawStroke, inkHashes, joinRoom, operations, waitForOperations, waitForRoomReady } from '../support/room'

async function select(page: Page, layer: string) {
  await page.evaluate(id => {
    const store = window.__roomStore!
    store.setState({ layerState: { ...store.getState().layerState, activeId: id, selectedIds: [] } })
    window.__engine!.setActiveLayer(id)
  }, layer)
}

async function merge(page: Page, source: string) {
  const name = await page.evaluate(id => window.__roomStore!.getState().layerState.items[id].name, source)
  const row = page.locator('div', { has: page.getByText(name, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'More', exact: true }) }).last()
  await row.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Merge down', exact: true }).click()
  await waitForOperations(page, 'layer_merge')
}

test('Merge protects peer work on restored sources and on the result', async ({ page, browser }) => {
  test.setTimeout(300_000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  const other = await activeLayerId(page)
  await page.getByRole('button', { name: 'Add layer', exact: true }).click()
  await waitForOperations(page, 'layer_add')
  const layer = await activeLayerId(page)
  expect(layer).not.toBe(other)
  await drawStroke(page, [[500, 250], [580, 280]])
  await waitForOperations(page, 'stroke')
  const peer = await browser.newPage()
  try {
    await joinRoom(peer, room, 'Second artist')
    await waitForOperations(peer, 'stroke')
    await select(peer, layer)
    await merge(page, layer)
    await waitForOperations(peer, 'layer_merge')
    await page.keyboard.press('Control+z')
    await waitForOperations(peer, 'operation_undo')
    await select(peer, layer)
    await drawStroke(peer, [[610, 350], [700, 390]])
    await waitForOperations(page, 'stroke', 2)
    const restored = await inkHashes(peer, layer)
    await expect.poll(() => inkHashes(page, layer)).toEqual(restored)
    await page.keyboard.press('Control+Shift+z')
    await expect(page.getByText('Cannot repeat merge.', { exact: false })).toBeVisible()
    expect(await inkHashes(page, layer)).toEqual(restored)
    await merge(page, layer)
    await waitForOperations(peer, 'layer_merge')
    const result = (await operations(peer)).find(op => op.type === 'layer_merge')!.layerId
    await expect.poll(() => activeLayerId(page)).toBe(result)
    await select(peer, result)
    await drawStroke(peer, [[520, 425], [620, 475]])
    await waitForOperations(page, 'stroke', 3)
    const merged = await inkHashes(peer, result)
    expect(merged).not.toEqual(restored)
    await expect.poll(() => inkHashes(page, result)).toEqual(merged)
    await page.keyboard.press('Control+z')
    await expect(page.getByText('Cannot undo merge.', { exact: false })).toBeVisible()
    expect(await inkHashes(page, result)).toEqual(merged)
    await peer.reload()
    await waitForRoomReady(peer)
    await expect.poll(() => inkHashes(peer, result)).toEqual(merged)
  } finally { await peer.close() }
})
