import { test, expect, type Page } from '@playwright/test'
import { createRoom, joinRoom, waitForRoomReady } from '../support/room'

test('edit Cyrillic and Latin text, undo, redo, join and reopen', async ({ browser, page }) => {
  test.setTimeout(360000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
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
  const open = async () => {
    await page.getByRole('button', { name: 'Menu', exact: true }).click({ timeout: 25000 })
    await page.getByRole('menuitem', { name: 'Text layer' }).click({ timeout: 25000 })
  }
  const dialog = page.getByRole('complementary', { name: 'Text layer' })
  const input = page.getByRole('textbox', { name: 'Text layer' })
  const apply = () => dialog.getByRole('button', { name: 'Apply' }).click({timeout:30000})
  const value = 'Привет\nGrafetto'
  await open()
  await input.fill(value)
  await page.screenshot({path: 'test-results/text.png'})
  await apply()
  await expect(dialog).toBeHidden()
  const check = (p: Page, expected: number[]) => expect.poll(() => size(p), {timeout:30000}).toEqual(expected)
  await expect.poll(async () => (await size(page))[2]).toBeLessThan((await size(page))[0])
  const before = await size(page)
  await page.getByRole('button', { name: 'Text', exact: true }).click()
  await expect(input).toHaveValue('')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'More', exact: true }).first().click()
  await page.getByRole('menuitem', { name: 'Edit text', exact: true }).click()
  await expect(input).toHaveValue(value)
  await input.fill(value + '!')
  const frame = (await input.boundingBox())!
  await page.mouse.click(frame.x - 20, frame.y + frame.height + 10)
  await apply()
  await expect(dialog).toBeHidden()
  await expect.poll(async () => (await size(page))[2]).toBeLessThan(before[2])
  const after = await size(page)
  await page.getByRole('button', { name: 'More', exact: true }).first().click()
  await page.getByRole('menuitem', { name: 'Rasterize', exact: true }).click()
  await page.getByRole('button', { name: 'More', exact: true }).first().click()
  await expect(page.getByRole('menuitem', { name: 'Edit text', exact: true })).toBeHidden()
  await page.keyboard.press('Escape')
  await check(page, after)
  await page.keyboard.press('Control+z')
  await page.getByRole('button', { name: 'More', exact: true }).first().click()
  await expect(page.getByRole('menuitem', { name: 'Edit text', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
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
    await page.getByText('Привет', { exact: true }).first().click({ timeout: 25000 })
    await open()
    await expect(input).toHaveValue(value + '!')
  } finally { await peer.close() }
})
