import { test, expect, type Page } from '@playwright/test'
import { createRoom, joinRoom, operations, setBrushSize, waitForOperations, waitForRoomReady } from '../support/room'

async function ink(page: Page) {
  return page.evaluate(async () => {
    const png = await window.__engine!.exportPNG(true)
    const image = await createImageBitmap(png!)
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const data = ctx.getImageData(0, 0, image.width, image.height).data
    let x = 0, y = 0, left = 0, right = 0, hash = 0
    for (let i = 3; i < data.length; i += 4) {
      hash = (Math.imul(hash, 31) + data[i]) | 0
      if (data[i] === 0) continue
      const u = ((i >> 2) % image.width + 0.5) / image.width
      if (u < .5) { left++; x += u; y += (i >> 2) / image.width / image.height }
      else right++
    }
    image.close()
    return { hash, left, right, x: x / left, y: y / left }
  })
}

test('pen hold and symmetry commit together, liquify replays on another client', async ({ browser, page }) => {
  test.setTimeout(300000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  await setBrushSize(page, 48)
  await page.evaluate(async () => {
    const path = '/src/stores/settingsStore.ts'
    const { useSettingsStore } = await import(/* @vite-ignore */ path) as typeof import('../../apps/web/src/stores/settingsStore')
    const settings = useSettingsStore.getState()
    settings.setSymmetry({ axis: 'vertical', percent: 50 })
    settings.setHoldShapes(true)
    settings.setPenStabilization(25)
  })
  const canvas = (await page.locator('canvas').first().boundingBox())!
  const pen = await page.context().newCDPSession(page)
  for (let i = 0; i <= 12; i++) {
    await pen.send('Input.dispatchMouseEvent', { type: i ? 'mouseMoved' : 'mousePressed', button: 'left', buttons: 1,
      pointerType: 'pen', force: .7, x: canvas.x + canvas.width / 2 - 160 + i * 8, y: canvas.y + 280 + (i % 2) * 2 })
  }
  await expect(page.locator('body > svg polyline').last()).toHaveAttribute('style', /color-accent/, {timeout: 10000})
  expect((await operations(page)).filter(op => op.type === 'stroke')).toHaveLength(0)
  await pen.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0,
    pointerType: 'pen', force: 0, x: canvas.x + canvas.width / 2 - 64, y: canvas.y + 280 })
  await waitForOperations(page, 'stroke')
  const before = await ink(page)
  expect(before.left).toBeGreaterThan(50)
  expect(before.right).toBeGreaterThan(50)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await ink(page)).left).toBe(0)
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(async () => (await ink(page)).hash).toBe(before.hash)
  await page.getByRole('button', {name:'Menu',exact:true}).click()
  await page.getByRole('menuitem', {name:'Liquify'}).click()
  const modal = page.getByRole('dialog')
  const preview = (await modal.locator('canvas').boundingBox())!
  await page.mouse.move(preview.x + preview.width * before.x, preview.y + preview.height * before.y)
  await page.mouse.down()
  await page.mouse.move(preview.x + preview.width * before.x, preview.y + preview.height * before.y + 28, {steps: 3})
  await page.mouse.up()
  await page.screenshot({path:'test-results/liquify.png'})
  await modal.getByRole('button', {name:'Apply'}).click({timeout:15000})
  await waitForOperations(page, 'layer_filter')
  const after = await ink(page)
  expect(after.hash).not.toBe(before.hash)
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await ink(page)).hash).toBe(before.hash)
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(async () => (await ink(page)).hash).toBe(after.hash)
  const context = await browser.newContext()
  try {
    const other = await context.newPage()
    await joinRoom(other, room)
    await waitForRoomReady(other)
    await expect.poll(async () => (await ink(other)).hash).toBe(after.hash)
    await page.reload()
    await waitForRoomReady(page)
    await expect.poll(async () => (await ink(page)).hash).toBe(after.hash)
  } finally { await context.close() }
})
