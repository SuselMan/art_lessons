import { expect, test, type Page } from '@playwright/test'
import { activeLayerId, createRoom, drawStroke, joinRoom, waitForRoomReady } from '../support/room'

test('layer appearance survives undo, peer join and reload', async ({ page, browser }) => {
  test.setTimeout(180_000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  await page.getByRole('button', { name: 'Add layer', exact: true }).click()
  const id = await activeLayerId(page)
  const appearance = (p: Page) => p.evaluate(key => {
    const item = window.__roomStore!.getState().layerState.items[key]
    return item?.kind === 'layer' ? [item.blendMode ?? 'normal', !!item.clipped] : null
  }, id)
  const select = page.getByRole('button', { name: 'Blend mode', exact: true })
  await select.click()
  await page.getByRole('option', { name: 'Multiply' }).click()
  await page.getByRole('button', { name: 'More', exact: true }).first().click()
  await page.getByRole('menuitemcheckbox', { name: 'Clipping Mask', exact: true }).click()
  await expect.poll(() => appearance(page)).toEqual(['multiply', true])
  await page.keyboard.press('Control+z')
  await expect.poll(() => appearance(page)).toEqual(['multiply', false])
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(() => appearance(page)).toEqual(['multiply', true])
  const peer = await browser.newContext()
  try {
    const other = await peer.newPage()
    await joinRoom(other, room)
    await waitForRoomReady(other)
    await expect.poll(() => appearance(other)).toEqual(['multiply', true])
    await select.click()
    await page.getByRole('option', { name: 'Screen', exact: true }).click()
    await expect.poll(() => appearance(other)).toEqual(['screen', true])
    await page.reload()
    await waitForRoomReady(page)
    await expect.poll(() => appearance(page)).toEqual(['screen', true])
  } finally { await peer.close() }
})

test('alpha lock preserves the PNG silhouette through replay', async ({ page }) => {
  test.setTimeout(240_000)
  await createRoom(page)
  await waitForRoomReady(page)
  const coverage = () => page.evaluate(async () => {
    const blob = await window.__engine!.exportPNG(true)
    const image = await createImageBitmap(blob!)
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data
    image.close()
    let alpha = 0, partial = 0, hash = 0
    for (let i = 3; i < pixels.length; i += 4) {
      alpha += pixels[i]
      hash = (Math.imul(hash, 31) + pixels[i]) | 0
      if (pixels[i] && pixels[i] < 255) partial++
    }
    return { alpha, partial, hash }
  })
  await drawStroke(page, [[350, 300], [580, 300]])
  const before = await coverage()
  expect(before.partial).toBeGreaterThan(0)
  const lock = page.getByRole('menuitemcheckbox', { name: 'Alpha Lock', exact: true })
  await page.getByRole('button', { name: 'More', exact: true }).first().click()
  await lock.click()
  await page.getByRole('button', { name: 'More', exact: true }).first().click()
  await expect(lock).toHaveAttribute('aria-checked', 'true')
  await page.keyboard.press('Escape')
  await page.screenshot({ path: process.env.QA_LAYER_SHOT ?? "test-results/layer-lock.png" })
  await drawStroke(page, [[450, 180], [450, 430]])
  await expect.poll(() => page.evaluate(() => window.__engine!.getOperations()
    .some(op => op.type === 'stroke' && op.alphaLocked))).toBe(true)
  expect(await coverage()).toEqual(before)
  for (const [tool, preset] of [
    ['marker', 'chisel:30'], ['brushPen', 'normal'], ['digitalBrush', 'brush:soft-round@1'],
    ['smudge', 'normal'], ['charcoal', 'vine'], ['liner', 'normal'], ['eraser', 'normal'],
  ] as const) {
    await page.evaluate(([tool, preset]) => {
      const engine = window.__engine!
      engine.setTool(tool)
      engine.setPencil(preset)
      engine.setColor([0.2, 0.6, 0.8])
    }, [tool, preset] as const)
    await drawStroke(page, [[460, 180], [460, 430]])
    if (tool !== 'eraser') {
      await expect.poll(() => page.evaluate(() => {
        const last = window.__engine!.getOperations().filter(op => op.type === 'stroke').at(-1)
        return last?.alphaLocked && last.tool
      })).toBe(tool)
    }
    expect(await coverage(), tool).toEqual(before)
  }
  await page.getByRole('button', { name: 'More', exact: true }).first().click()
  await lock.click()
  await page.reload()
  await waitForRoomReady(page)
  await page.getByRole('button', { name: 'More', exact: true }).first().click()
  await expect(lock).toHaveAttribute('aria-checked', 'false')
  await page.keyboard.press('Escape')
  expect(await coverage()).toEqual(before)
  await drawStroke(page, [[450, 180], [450, 430]])
  expect((await coverage()).alpha).toBeGreaterThan(before.alpha)
})

test('layer preview follows ink, undo, redo and reload', async ({ page }) => {
  await createRoom(page)
  await waitForRoomReady(page)
  const preview = page.locator('[data-layer-drag-grip] img').first()
  await expect(preview).toBeAttached()
  await expect(preview).not.toHaveAttribute('src', /^blob:/)
  await drawStroke(page, [[350, 300], [580, 300]])
  const checkInk = async () => {
    await expect.poll(() => preview.evaluate((img: HTMLImageElement) => {
      if (!img.complete || !img.naturalWidth) return false
      const ctx = new OffscreenCanvas(img.naturalWidth, img.naturalHeight).getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const pixels = ctx.getImageData(0, 0, img.naturalWidth, img.naturalHeight).data
      return pixels.some((channel, i) => i % 4 === 3 && channel > 0)
    })).toBe(true)
  }
  await checkInk()
  await page.keyboard.press('Control+z')
  await expect(preview).not.toHaveAttribute('src', /^blob:/)
  await page.keyboard.press('Control+Shift+z')
  await checkInk()
  await page.reload()
  await waitForRoomReady(page)
  await checkInk()
})
