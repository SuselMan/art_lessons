import { expect, test, type Page } from '@playwright/test'
import { activeLayerId, createRoom, joinRoom, waitForRoomReady } from '../support/room'

test('layer appearance survives undo, peer join and reload', async ({ page, browser }) => {
  test.setTimeout(180_000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  await page.getByRole('button', { name: 'Add layer', exact: true }).click()
  const id = await activeLayerId(page)
  const appearance = (p: Page) => p.evaluate(key => {
    const item = window.__roomStore!.getState().layerState.items[key]
    return item?.kind === 'layer' ? [item.blendMode ?? 'normal', !!item.clipped] : null
  }, id)
  const select = page.getByRole('button', { name: 'Blend mode', exact: true })
  await select.click()
  await page.getByRole('option', { name: 'Multiply' }).click()
  await page.getByRole('button', { name: 'Clip', exact: true }).click()
  await expect.poll(() => appearance(page)).toEqual(['multiply', true])
  await page.keyboard.press('Control+z')
  await expect.poll(() => appearance(page)).toEqual(['multiply', false])
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(() => appearance(page)).toEqual(['multiply', true])
  const peer = await browser.newContext()
  try {
    const other = await peer.newPage()
    await joinRoom(other, room)
    await waitForRoomReady(other)
    await expect.poll(() => appearance(other)).toEqual(['multiply', true])
    await select.click()
    await page.getByRole('option', { name: 'Screen', exact: true }).click()
    await expect.poll(() => appearance(other)).toEqual(['screen', true])
    await page.reload()
    await waitForRoomReady(page)
    await expect.poll(() => appearance(page)).toEqual(['screen', true])
  } finally { await peer.close() }
})
