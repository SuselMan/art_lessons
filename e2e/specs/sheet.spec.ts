import { test, expect, type Page } from '@playwright/test'
import { createRoom, drawStroke, joinRoom, waitForRoomReady } from '../support/room'

test('resize a sheet, undo, redo, join and reopen', async ({ browser, page }) => {
  test.setTimeout(360000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  await drawStroke(page, [[520, 300], [720, 340]])
  await page.getByRole('button', { name: 'Add layer', exact: true }).click()
  await drawStroke(page, [[550, 380], [740, 410]])
  const size = (p: Page) => p.evaluate(async () => {
    const png = await window.__engine!.exportPNG(true)
    const image = await createImageBitmap(png!)
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const data = ctx.getImageData(0, 0, image.width, image.height).data
    let x = image.width, y = image.height
    for (let i = 3; i < data.length; i += 4) if (data[i] > 4) {
      x = Math.min(x, (i >> 2) % image.width)
      y = Math.min(y, Math.floor((i >> 2) / image.width))
    }
    const result = [image.width, image.height, x, y]
    image.close()
    return result
  })
  const before = await size(page)
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Canvas size' }).click()
  const dialog = page.getByRole('dialog')
  const after = [before[0] + 30, before[1] - 60, before[2] + 30, before[3] - 60]
  for (const [i, n] of [-30, 60, after[0], after[1]].entries()) await dialog.getByRole('spinbutton').nth(i).fill(String(n))
  await page.screenshot({path: 'test-results/sheet.png'})
  await dialog.getByRole('button', { name: 'Apply' }).click({timeout:30000})
  const check = (p: Page, expected: number[]) => expect.poll(() => size(p), {timeout:30000}).toEqual(expected)
  await check(page, after)
  await page.keyboard.press('Control+z')
  await check(page, before)
  await page.keyboard.press('Control+Shift+z')
  await check(page, after)
  const peer = await browser.newContext()
  try {
    const other = await peer.newPage()
    await joinRoom(other, room)
    await waitForRoomReady(other)
    await check(other, after)
    await page.reload()
    await waitForRoomReady(page)
    await check(page, after)
  } finally { await peer.close() }
})
