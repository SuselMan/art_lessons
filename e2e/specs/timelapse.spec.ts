import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createRoom, drawStroke, waitForRoomReady } from '../support/room'

test('time-lapse is a playable silent video of the sheet', async ({ page }) => {
  test.setTimeout(240000)
  await createRoom(page)
  await waitForRoomReady(page)
  await drawStroke(page, [[600, 400], [800, 400]])
  await drawStroke(page, [[600, 480], [800, 480]])
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Export', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '4 fps' }).click({ timeout: 15000 })
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 90000 }),
    page.getByRole('dialog').getByRole('button', { name: 'Export' }).click({ timeout: 15000 }),
  ])
  const bytes = await readFile(await download.path())
  expect(bytes.toString('latin1')).not.toContain('A_OPUS')
  const result = await page.evaluate(async data => {
    const video = document.createElement('video')
    video.src = 'data:video/webm;base64,' + data
    video.muted = true
    await video.play()
    await new Promise<void>((resolve, reject) => {
      video.onended = () => resolve()
      video.onerror = () => reject(Error('Invalid WebM'))
    })
    return [video.videoWidth, video.videoHeight, video.currentTime]
  }, bytes.toString('base64'))
  expect(Math.max(result[0], result[1])).toBe(960)
  expect(result[2]).toBeGreaterThan(0)
})
