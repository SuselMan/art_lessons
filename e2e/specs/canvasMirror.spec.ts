import { expect, test } from '@playwright/test'

import { createRoom, setBrushSize, waitForOperations, waitForRoomReady } from '../support/room'

test('the mirror menu keeps the brush cursor and ink under the pen on a rotated page', async ({ page }) => {
  await createRoom(page)
  await waitForRoomReady(page)
  await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().room?.infinite)).toBe(false)
  const canvas = page.locator('canvas').first()
  const box = (await canvas.boundingBox())!
  const cursor = page.locator('[class*="brushCursorOutline"]')
  const mirror = page.getByRole('button', { name: 'Mirror canvas', exact: true })
  const horizontal = page.getByRole('menuitemcheckbox', { name: 'Mirror canvas horizontally' })
  const vertical = page.getByRole('menuitemcheckbox', { name: 'Mirror canvas vertically' })

  await page.evaluate(() => {
    const store = window.__roomStore!.getState()
    store.setViewport({ ...store.viewport, angle: Math.PI / 10 })
  })
  await setBrushSize(page, 48)
  const pen = await page.context().newCDPSession(page)
  const x = Math.round(box.x + box.width / 2 + 47)
  const y = Math.round(box.y + box.height / 2 - 59)

  for (const [index, option] of [horizontal, vertical, horizontal].entries()) {
    await mirror.click()
    await expect(option).toHaveAttribute('aria-checked', index === 2 ? 'true' : 'false')
    await option.click()

    await pen.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'pen' })
    await expect.poll(async () => {
      const outline = await cursor.boundingBox()
      if (!outline) return Infinity
      return Math.hypot(outline.x + outline.width / 2 - x, outline.y + outline.height / 2 - y)
    }).toBeLessThan(2)

    await pen.send('Input.dispatchMouseEvent', {
      type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1, pointerType: 'pen', force: 0.8,
    })
    for (let step = 1; step <= 8; step++) {
      await pen.send('Input.dispatchMouseEvent', {
        type: 'mouseMoved', x: x + step * 3, y, buttons: 1, pointerType: 'pen', force: 0.8,
      })
    }
    await pen.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased', x: x + 24, y, button: 'left', buttons: 0, clickCount: 1, pointerType: 'pen',
    })
    await waitForOperations(page, 'stroke', index + 1)
    await expect.poll(() => page.evaluate(({ x, y }) => {
      const rect = document.querySelector('canvas')!.getBoundingClientRect()
      const { viewport, room } = window.__roomStore!.getState()
      if (!room) throw new Error('e2e: room not ready')
      const dx = x - rect.left - viewport.cx
      const dy = y - rect.top - viewport.cy
      const cos = Math.cos(viewport.angle)
      const sin = Math.sin(viewport.angle)
      const mirror = viewport.mirror ?? 0
      const worldX = (dx * cos + dy * sin) / viewport.zoom * (mirror & 1 ? -1 : 1)
      const worldY = (-dx * sin + dy * cos) / viewport.zoom * (mirror & 2 ? -1 : 1)
      const color = window.__engine!.pickColor(worldX + room.width / 2, worldY + room.height / 2)
      return color ? Math.max(...color) : 1
    }, { x: x + 12, y })).toBeLessThan(0.94)
  }
})
