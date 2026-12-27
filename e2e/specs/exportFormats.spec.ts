import { expect, test } from '@playwright/test'
import { createRoom, drawStroke, waitForRoomReady } from '../support/room'

test('export offers image and layered formats without partial history video', async ({ page }) => {
  test.setTimeout(240000)
  await createRoom(page)
  await waitForRoomReady(page)
  await drawStroke(page, [[600, 400], [800, 400]])
  await drawStroke(page, [[600, 480], [800, 480]])
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Export', exact: true }).click()
  const dialog = page.getByRole('dialog')
  for (const name of [/PNG/i, /^PSD$/, /^ORA$/]) {
    await expect(dialog.getByRole('button', { name })).toBeVisible()
  }
  await expect(dialog).not.toContainText(/time.?lapse|webm|fps/i)
})
