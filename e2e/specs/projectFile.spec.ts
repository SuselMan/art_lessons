import { test, expect } from '@playwright/test'
import { createRoom, drawStroke, operations, waitForRoomReady, waitForOperations } from '../support/room'

test('two boards open as a private independent project', async ({ browser, page }) => {
  test.setTimeout(300000)
  const source = await createRoom(page)
  await waitForRoomReady(page)
  await drawStroke(page, [[520, 300], [720, 340]])
  await waitForOperations(page, 'stroke')
  await page.getByRole('button', { name: /^(Open|Collapse) Boards$/ }).click({ timeout: 25000 })
  await page.getByRole('button', { name: 'New board', exact: true }).click({ timeout: 25000 })
  await page.waitForFunction(id => window.__roomStore!.getState().boardId !== id, source)
  await waitForRoomReady(page)
  await page.getByRole('button', { name: 'Open Layers', exact: true }).click({ timeout: 10000 })
  await page.getByRole('button', { name: 'Add layer', exact: true }).click({ timeout: 25000 })
  await drawStroke(page, [[550, 380], [740, 410]])
  await waitForOperations(page, 'stroke')
  await page.getByRole('button', { name: 'Menu', exact: true }).click({ timeout: 25000 })
  const download = page.waitForEvent('download', { timeout: 60000 })
  await page.getByRole('menuitem', { name: 'Save all boards · .grafetto' }).click({ timeout: 25000 })
  const file = await download
  const context = await browser.newContext()
  try {
    const other = await context.newPage()
    await other.goto('/create')
    await other.locator('input[accept*=".grafetto"]').setInputFiles(await file.path())
    await other.getByRole('button', { name: 'Open copy', exact: true }).click({ timeout: 20000 })
    await other.waitForURL(/\/room\//, { timeout: 40000 })
    expect(other.url()).not.toContain(source)
    await waitForRoomReady(other)
    const images = async () => (await operations(other)).filter(o => o.type === 'image_import').length
    await expect.poll(images).toBe(1)
    const boards = await other.evaluate(() => window.__roomStore!.getState().boards)
    expect(boards).toHaveLength(2)
    await other.getByRole('button', { name: /^(Open|Collapse) Boards$/ }).click({ timeout: 25000 })
    await other.getByRole('region', { name: 'Boards' }).locator('[role="button"][aria-pressed]').nth(1).click({ timeout: 25000 })
    await other.waitForFunction(id => window.__roomStore!.getState().boardId === id, boards[1].id)
    await waitForRoomReady(other)
    await expect.poll(images).toBe(2)
  } finally { await context.close() }
})
