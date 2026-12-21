import { expect, test, type Page } from '@playwright/test'
import { activeLayerId, createRoom, drawStroke, inkHashes, joinRoom, operations, waitForOperations, waitForRoomReady } from '../support/room'

async function openClear(page: Page, layer: string) {
  const name = await page.evaluate(id => window.__roomStore!.getState().layerState.items[id].name, layer)
  const row = page.locator('div', { has: page.getByText(name, { exact: true }) })
    .filter({ has: page.getByRole('button', { name: 'More' }) }).last()
  await row.getByRole('button', { name: 'More' }).click()
  await page.getByRole('menuitem', { name: 'Clear layer' }).click()
  const confirm = page.getByRole('button', { name: 'Clear layer', exact: true })
  await expect(confirm).toBeVisible()
  return confirm
}

test('A4: each intervening stroke invalidates Clear until the artist reviews the latest layer', async ({ page, browser }) => {
  test.setTimeout(300_000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  const layer = await activeLayerId(page)
  await drawStroke(page, [[500, 250], [580, 280]])
  await waitForOperations(page, 'stroke')
  const peer = await browser.newPage()
  try {
    await joinRoom(peer, room, 'Second artist')
    await waitForOperations(peer, 'stroke')
    const warning = page.getByText('Layer not cleared.', { exact: false })
    for (let i = 0; i < 2; i++) {
      const confirm = await openClear(page, layer)
      await drawStroke(peer, [[610, 350 + i * 70], [700, 390 + i * 70]])
      await waitForOperations(page, 'stroke', i + 2)
      const ink = await inkHashes(peer, layer)
      expect(ink.length).toBeGreaterThan(0)
      await expect.poll(() => inkHashes(page, layer)).toEqual(ink)
      await confirm.click()
      await expect(warning).toBeVisible()
      expect((await operations(page)).some(op => op.type === 'layer_clear')).toBe(false)
      expect(await inkHashes(page, layer)).toEqual(ink)
      expect(await inkHashes(peer, layer)).toEqual(ink)
      await page.getByRole('status').filter({ hasText: 'Layer not cleared.' }).getByRole('button').click()
      await expect(warning).toBeHidden()
    }
    await (await openClear(page, layer)).click()
    for (const client of [page, peer]) {
      await waitForOperations(client, 'layer_clear')
      await expect.poll(() => inkHashes(client, layer)).toEqual([])
    }
    await peer.reload()
    await waitForRoomReady(peer)
    await expect.poll(() => inkHashes(peer, layer)).toEqual([])
  } finally { await peer.close() }
})
