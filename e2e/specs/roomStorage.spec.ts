import { expect, test } from '@playwright/test'
import { activeLayerId, createRoom, drawStroke, hasLayerContent, waitForOperations, waitForRoomReady } from '../support/room'

test('room survives quota errors and moves legacy brush data out of localStorage', async ({ page }) => {
  const legacyKey = 'grafetto:brush-library:v1:previous-room'
  const manifest = { schemaVersion: 1, brushes: [], assets: [], skipped: [] }
  await page.addInitScript(({ legacyKey, manifest }) => {
    localStorage.setItem('al_locale', 'en')
    localStorage.setItem(legacyKey, JSON.stringify(manifest))
    localStorage.setItem('__unrelatedTestData', 'keep')
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('al_room_settings:')) throw new DOMException('Storage full', 'QuotaExceededError')
      setItem.call(this, key, value)
    }
  }, { legacyKey, manifest })

  await createRoom(page)
  await waitForRoomReady(page)
  await page.evaluate(() => window.__roomStore!.getState().setTool('brushPen'))
  await expect(page.locator('canvas').first()).toBeVisible()
  await expect(page.getByText('Something went wrong', { exact: true })).toHaveCount(0)
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), legacyKey)).toBeNull()
  expect(await page.evaluate(() => localStorage.getItem('__unrelatedTestData'))).toBe('keep')
  expect(await page.evaluate(async () => {
    const cache = await caches.open('grafetto-brush-manifests-v1')
    return (await cache.match(new URL('/__brush_manifest_cache/previous-room', location.origin)))?.json()
  })).toEqual(manifest)

  const layer = await activeLayerId(page)
  const canvas = (await page.locator('canvas').first().boundingBox())!
  await drawStroke(page, [[canvas.width / 2, canvas.height / 2], [canvas.width / 2 + 40, canvas.height / 2]])
  await waitForOperations(page, 'stroke')
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  await page.reload()
  await page.locator('form button[type="submit"]').click()
  await waitForRoomReady(page)
  await expect.poll(() => hasLayerContent(page, layer)).toBe(true)
})
