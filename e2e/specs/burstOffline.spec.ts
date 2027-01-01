import { expect, test, type Page } from '@playwright/test'
import { interruptTransport } from '../support/network'
import { slow } from '../support/pace'
import { createRoom, setBrushSize, operations, waitForOperations, waitForRoomReady } from '../support/room'

async function ink(page: Page) {
  return page.evaluate(async () => {
    const blob = await window.__engine!.exportPNG(true)
    if (!blob) throw new Error('Missing transparent export')
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  })
}

async function compare(page: Page, original: string, stage: string, exact = false) {
  const result = await page.evaluate(async ([before, after]) => {
    async function read(url: string) {
      const bmp = await createImageBitmap(await (await fetch(url)).blob())
      const canvas = document.createElement('canvas')
      canvas.width = bmp.width
      canvas.height = bmp.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(bmp, 0, 0)
      bmp.close()
      return ctx.getImageData(0, 0, canvas.width, canvas.height)
    }
    const a = await read(before), b = await read(after)
    if (a.width !== b.width || a.height !== b.height) throw new Error('Dimensions changed')
    let alphaPeak = 0, visiblePeak = 0, changed = 0, peak = 0, missing = 0, added = 0, pixels = 0
    for (let i = 0; i < a.data.length; i += 4) {
      let delta = 0
      for (let c = 0; c < 4; c++) delta = Math.max(delta, Math.abs(a.data[i + c] - b.data[i + c]))
      if (a.data[i + 3]) pixels++
      if (!delta) continue
      changed++
      alphaPeak = Math.max(alphaPeak, Math.abs(a.data[i + 3] - b.data[i + 3]))
      // Compare 8-bit premultiplied samples. Unpremultiplication in the
      // PNG can magnify a one-step change at the translucent pencil edge.
      for (let c = 0; c < 3; c++) visiblePeak = Math.max(visiblePeak,
        Math.abs(Math.round(a.data[i + c] * a.data[i + 3] / 255) - Math.round(b.data[i + c] * b.data[i + 3] / 255)))
      peak = Math.max(peak, delta)
      if (!a.data[i + 3]) added++
      if (!b.data[i + 3]) missing++
    }
    return { alphaPeak, visiblePeak, changed, peak, missing, added, pixels }
  }, [original, await ink(page)])
  console.log(stage, JSON.stringify(result))
  expect(result.pixels).toBeGreaterThan(0)
  if (exact) expect.soft(result.changed, stage).toBe(0)
  expect.soft(result.missing + result.added, stage).toBe(0)
  expect.soft(result.alphaPeak, stage).toBeLessThanOrEqual(1)
  expect.soft(result.visiblePeak, stage).toBeLessThanOrEqual(1)
}

test.use({ viewport: { width: 1000, height: 700 }, video: 'off' })

test('offline burst stops at 100 even on keyboard and restores all ink through reconnect', async ({ page }) => {
  test.setTimeout(slow(360_000))
  const transport = await interruptTransport(page)
  const id = await createRoom(page)
  await waitForRoomReady(page)
  await page.context().setOffline(true)
  await transport.cut()
  await expect(page.getByRole('banner').getByRole('status').filter({ hasText: 'No connection' })).toBeVisible()
  await setBrushSize(page, 18)
  const box = await page.locator('canvas').first().boundingBox()
  if (!box) throw new Error('No drawing canvas')
  for (let i = 0; i < 125; i++) {
    const x = 250 + (i % 10) * 35, y = 160 + Math.floor(i / 10) * 24
    await page.mouse.move(box.x + x, box.y + y)
    await page.mouse.down()
    await page.mouse.move(box.x + x + 20, box.y + y)
    await page.mouse.up()
  }
  await waitForOperations(page, 'stroke', 125)
  const strokes = (await operations(page)).filter(op => op.type === 'stroke').map(op => op.id)
  expect(strokes).toHaveLength(125)
  const original = await ink(page)
  for (let i = 0; i < 125; i++) await page.keyboard.press('Control+z')
  const targets = async (direction: 'operation_undo' | 'operation_redo') =>
    (await operations(page)).flatMap(op => op.type === direction ? [op.targetOpId] : [])
  expect(await targets('operation_undo')).toEqual(strokes.slice(-100).reverse())
  expect(await ink(page)).not.toEqual(original)
  for (let i = 0; i < 110; i++) await page.keyboard.press('Control+Shift+z')
  expect(await targets('operation_redo')).toEqual(strokes.slice(-100))
  await compare(page, original, 'offline redo')
  expect((await operations(page)).filter(op => op.type === 'stroke').map(op => op.id)).toEqual(strokes)
  const restored = await ink(page)
  const saved = page.getByRole('banner').getByRole('status').filter({ hasText: /^Saved$/ })
  transport.restore()
  await page.context().setOffline(false)
  await expect(saved).toBeVisible({ timeout: slow(90_000) })
  await page.goto('/room/' + id)
  await waitForRoomReady(page)
  await expect(saved).toBeVisible({ timeout: slow(90_000) })
  await compare(page, original, 'cold join')
  await compare(page, restored, 'redo vs cold join', true)
})
