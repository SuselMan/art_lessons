import { test, expect } from '@playwright/test'
import { createRoom, drawStroke, operations, waitForRoomReady } from '../support/room'

test('open a portable board in a clean profile and continue painting', async ({ browser, page }) => {
  test.setTimeout(300_000)
  const source = await createRoom(page)
  await waitForRoomReady(page)
  await drawStroke(page, [[520, 300], [720, 340]])
  await page.getByRole('button', { name: 'Add layer', exact: true }).click()
  await drawStroke(page, [[550, 380], [740, 410]])
  await page.getByRole('button', { name: 'More', exact: true }).first().click()
  await page.getByRole('menuitem', { name: 'Add Layer Mask', exact: true }).click()
  await expect(page.getByText('Black hides, white reveals')).toBeVisible()
  await drawStroke(page, [[550, 380], [740, 410]])
  await page.setViewportSize({ width: 820, height: 900 })
  await page.screenshot({path: 'test-results/mask-narrow.png'})
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  const download = page.waitForEvent('download', { timeout: 45000 })
  await page.getByRole('menuitem', { name: 'Save board · .grafetto' }).click({ timeout: 15000 })
  const file = await download
  const path = await file.path()
  const context = await browser.newContext()
  try {
    const other = await context.newPage()
    await other.goto('/create')
    const input = other.locator('input[accept*=".grafetto"]')
    await input.setInputFiles({ name: 'broken.grafetto', mimeType: 'application/json', buffer: Buffer.from('{}') })
    await expect(other.getByText(/Could not open a copy/)).toBeVisible()
    await input.setInputFiles(path)
    await other.waitForURL(/\/room\//, { timeout: 30000 })
    expect(other.url()).not.toContain(source)
    await waitForRoomReady(other)
    const images = async () => (await operations(other)).filter(o => o.type === 'image_import').length
    await expect.poll(images).toBe(3)
    await drawStroke(other, [[580, 500], [720, 510]])
    await expect.poll(async () => (await operations(other)).some(o => o.type === 'stroke')).toBe(true)
    await other.reload()
    await waitForRoomReady(other)
    await expect.poll(images).toBe(3)
    await expect.poll(() => other.evaluate(() => {
      const { items } = window.__roomStore!.getState().layerState
      return Object.values(items).some(i => i.kind === 'layer' && i.maskFor && items[i.maskFor]?.kind === 'layer')
    })).toBe(true)
    expect((await operations(page)).filter(o => o.type === 'stroke')).toHaveLength(3)
  } finally { await context.close() }
})
