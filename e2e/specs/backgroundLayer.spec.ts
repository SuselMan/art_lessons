import { expect, test } from '@playwright/test'
import { createRoom, joinRoom } from '../support/room'

test('background visibility and color update peers and survive reopening', async ({ page, browser }) => {
  await page.addInitScript(() => localStorage.setItem('al_locale', 'en'))
  const roomId = await createRoom(page)
  const peer = await browser.newContext()
  try {
    await peer.addInitScript(() => localStorage.setItem('al_locale', 'en'))
    const viewer = await peer.newPage()
    await joinRoom(viewer, roomId)
    const actions = page.getByRole('button', { name: 'Background actions', exact: true })
    const backgroundVisible = () => viewer.evaluate(() =>
      window.__roomStore!.getState().layerState.items.background.visible)
    const color = () => viewer.evaluate(() =>
      window.__roomStore?.getState().layerState.backgroundColor)

    const background = page.locator('[class*="rowBackground"]')
    await background.getByRole('button', { name: 'Hide', exact: true }).click()
    await expect(background.getByRole('button', { name: 'Show', exact: true })).toBeVisible()
    await expect.poll(backgroundVisible).toBe(false)
    await actions.click()
    await page.getByRole('menuitem', { name: 'Show', exact: true }).click()
    await expect.poll(backgroundVisible).toBe(true)

    await actions.click()
    await page.getByRole('menuitem', { name: 'Choose background color' }).click()
    const picker = page.getByRole('dialog', { name: 'Choose background color' })
    await picker.getByRole('textbox', { name: 'Hex color' }).fill('#47a6c1')
    await picker.getByRole('button', { name: 'Save', exact: true }).click()
    await expect.poll(color).toBe('#47a6c1')
    await joinRoom(viewer, roomId)
    await expect.poll(color).toBe('#47a6c1')
  } finally {
    await peer.close()
  }
})
