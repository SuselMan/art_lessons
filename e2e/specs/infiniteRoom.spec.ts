import { expect, test, type Page } from '@playwright/test'

import { activeLayerId, createRoom, drawStroke, hasLayerContent, operations, waitForOperations, waitForRoomReady } from '../support/room'

async function createInfiniteRoom(page: Page) {
  await page.goto('/create')
  const card = page.getByRole('button', { name: 'Infinite', exact: true })
  await card.click()
  await expect(card).toHaveAttribute('aria-pressed', 'true')
  await page.locator('form button[type="submit"]').click()
  await page.waitForURL(/\/room\/[^/]+$/)
  await waitForRoomReady(page)
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('al_locale', 'en') })
})

test('infinite canvas is public and temporarily replaces the brush picker', async ({ page }) => {
  await page.goto('/create')
  const tools = page.getByRole('tab', { name: 'Tools' })
  const project = page.getByRole('tab', { name: 'Project' })
  const gallery = page.getByRole('region', { name: 'Brush gallery' })
  const warning = page.getByText(/Only standard brushes.*Watercolor/)
  await tools.click()
  await gallery.getByRole('button', { name: 'Remove' }).first().click()
  const remaining = await gallery.getByRole('button', { name: 'Remove' }).count()
  await project.click()
  const card = page.getByRole('button', { name: 'Infinite', exact: true })
  await card.focus()
  await page.keyboard.press('Enter')
  await expect(card).toHaveAttribute('aria-pressed', 'true')
  await expect(warning).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await card.scrollIntoViewIfNeeded()
  await expect(card).toBeInViewport()
  await expect(warning).toBeInViewport()
  await tools.click()
  await expect(warning).toBeVisible()
  await expect(gallery).toHaveCount(0)
  await expect(page.getByText('More brushes')).toHaveCount(0)
  await project.click()
  await page.getByText('A3', { exact: true }).click()
  await expect(warning).toHaveCount(0)
  await tools.click()
  await expect(gallery.getByRole('button', { name: 'Remove' })).toHaveCount(remaining)
  await expect(gallery.getByText('More brushes')).toBeVisible()
})

test.describe('an infinite room', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 1000, height: 800 } })

  test('opens, takes a stroke, and draws its overlays over the world', async ({ page }) => {
    await createInfiniteRoom(page)
    expect(await page.evaluate(() => window.__roomStore!.getState().room?.infinite)).toBe(true)

    const canvas = page.locator('canvas').first()
    await expect.poll(() => canvas.evaluate(el =>
      el instanceof HTMLCanvasElement && el.width === el.clientWidth * 2 && el.height === el.clientHeight * 2 && el.width > 0,
    )).toBe(true)
    expect(await page.evaluate(() => window.__roomStore!.getState().viewport.zoom)).toBe(1)

    await drawStroke(page, [[500, 400], [700, 420]])
    await waitForOperations(page, 'stroke', 1)

    // An overlay in the world wrapper: the ruler's line, laid by a drag.
    await page.evaluate(() => window.__roomStore!.getState().setTool('ruler'))
    const box = await page.locator('canvas').first().boundingBox()
    if (!box) throw new Error('e2e: the canvas has no box')
    await page.mouse.move(box.x + 450, box.y + 550)
    await page.mouse.down()
    await page.mouse.move(box.x + 750, box.y + 550, { steps: 8 })
    await page.mouse.up()
    await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().rulerLine)).not.toBeNull()
    await expect(page.locator('[class*="worldOverlayWrap"] svg').first()).toBeVisible()

    // And another: the transform gizmo over the stroke.
    await page.evaluate(() => window.__roomStore!.getState().setTool('transform'))
    const frame = page.locator('[data-transform-gizmo] polygon').first()
    await expect(frame).toBeInViewport()
    const bounds = await frame.boundingBox()
    if (!bounds) throw new Error('Missing transform frame')
    // A denser backing store must not shift the stroke relative to the pointer.
    expect(Math.abs(bounds.x + bounds.width / 2 - (box.x + 600))).toBeLessThan(30)
    expect(Math.abs(bounds.y + bounds.height / 2 - (box.y + 410))).toBeLessThan(30)
    const x = bounds.x + bounds.width * 0.2
    const y = bounds.y + bounds.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 120, y + 80, { steps: 8 })
    await page.mouse.up()
    await page.keyboard.press('Enter')
    await waitForOperations(page, 'layer_transform')
  })
})

test('native strokes, undo, redo and rejoining an infinite room', async ({ page }) => {
  await createInfiniteRoom(page)
  const layer = await activeLayerId(page)
  const tools = ['pencil', 'liner', 'marker', 'charcoal', 'brushPen', 'smudge', 'eraser'] as const
  const id = new URL(page.url()).pathname.split('/').pop()
  const references = tools.map(tool => 'native:' + tool).sort()
  const selection = await page.request.get(`/api/rooms/${id}/brush-selection`)
  expect(await selection.json()).toEqual({ references: expect.arrayContaining(references), canEdit: false })
  const library = await page.request.get(`/api/brush-library?roomId=${id}`)
  expect((await library.json()).selection.sort()).toEqual(references)
  expect((await page.request.patch(`/api/rooms/${id}/brush-selection`, { data: { references: ['native:pencil'] } })).status()).toBe(403)
  for (const [i, tool] of tools.entries()) {
    await test.step(tool, async () => {
      await page.evaluate(id => window.__roomStore!.getState().setTool(id), tool)
      const y = 250 + (i % 5) * 55
      await drawStroke(page, [[360, y], [620, y + 15]])
      await waitForOperations(page, 'stroke', i + 1)
      expect((await operations(page)).filter(op => op.type === 'stroke').at(-1)?.tool).toBe(tool)
      if (i === 0) {
        await page.keyboard.press('Control+z')
        await expect.poll(() => hasLayerContent(page, layer)).toBe(false)
        await page.keyboard.press('Control+Shift+z')
        await expect.poll(() => hasLayerContent(page, layer)).toBe(true)
      }
    })
  }
  await page.reload()
  await waitForRoomReady(page)
  expect(await page.evaluate(() => window.__roomStore!.getState().room?.infinite)).toBe(true)
  await expect.poll(() => hasLayerContent(page, layer)).toBe(true)
})

test('infinite canvas utilities work in world coordinates', async ({ page }) => {
  await createInfiniteRoom(page)
  const box = await page.locator('canvas').first().boundingBox()
  if (!box) throw new Error('Missing canvas')
  const select = async (tool: 'hand' | 'selection' | 'shape' | 'eyedropper' | 'fill' | 'grid') => {
    await page.evaluate(id => window.__roomStore!.getState().setTool(id), tool)
  }
  const drag = async () => {
    await page.mouse.move(box.x + 350, box.y + 250)
    await page.mouse.down()
    await page.mouse.move(box.x + 520, box.y + 410, { steps: 8 })
    await page.mouse.up()
  }
  await drawStroke(page, [[400, 300], [600, 300], [600, 500], [400, 500], [400, 300]])
  await waitForOperations(page, 'stroke')
  await page.evaluate(() => window.__roomStore!.getState().setToolSetting('pencil', 'color', [1, 1, 1]))
  await select('eyedropper')
  await page.mouse.click(box.x + 500, box.y + 300)
  await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().tool)).toBe('pencil')
  const picked = await page.evaluate(() => window.__roomStore!.getState().toolSettings.pencil.color as number[])
  expect(Math.min(...picked)).toBeLessThan(0.9)
  await select('fill')
  await page.mouse.click(box.x + 500, box.y + 400)
  await waitForOperations(page, 'area_fill')
  await select('shape')
  await drag()
  await page.keyboard.press('Enter')
  await waitForOperations(page, 'shape')
  await select('selection')
  await drag()
  await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().selection)).not.toBeNull()
  await page.keyboard.press('Escape')
  await select('grid')
  await page.evaluate(() => window.__roomStore!.getState().setToolSetting('grid', 'show', true))
  await expect(page.locator('svg[class*="gridOverlayInfinite"] pattern')).toHaveCount(1)
  await select('hand')
  const camera = () => page.evaluate(() => window.__roomStore!.getState().viewport.cx)
  const before = await camera()
  await drag()
  await expect.poll(camera).not.toBe(before)
})

// Compare blank fine paper at identical camera scales, independent of fit-to-page.
// Read the WebGL canvas directly so chrome, cursors and overlays can't add contrast.
async function paperContrast(page: Page) {
  return page.evaluate(async () => {
    const engine = window.__engine!
    await engine.paperReady()
    const room = window.__roomStore!.getState().room!
    const canvas = document.querySelector('canvas')!
    const patch = document.createElement('canvas')
    patch.width = patch.height = 192
    const ctx = patch.getContext('2d', { willReadFrequently: true })!
    return [0.5, 1, 2].map(zoom => {
      engine.setInfiniteCamera(room.infinite ? 0 : room.width / 2, room.infinite ? 0 : room.height / 2, zoom, 0)
      ctx.drawImage(canvas, (canvas.width - 192) / 2, (canvas.height - 192) / 2, 192, 192, 0, 0, 192, 192)
      const pixels = ctx.getImageData(0, 0, 192, 192).data
      let sum = 0, squares = 0
      for (let i = 0; i < pixels.length; i += 4) {
        sum += pixels[i]
        squares += pixels[i] ** 2
      }
      const n = pixels.length / 4
      return Math.sqrt(Math.max(0, squares / n - (sum / n) ** 2))
    })
  })
}

test('infinite paper grain stays visible at normal zoom like an A3 sheet', async ({ page }) => {
  await createRoom(page)
  await waitForRoomReady(page)
  const sheet = await paperContrast(page)
  await createInfiniteRoom(page)
  const infinite = await paperContrast(page)
  console.log(JSON.stringify({ sheet, infinite }))
  for (const [i, reference] of sheet.entries()) {
    expect(reference).toBeGreaterThan(0)
    expect(infinite[i]).toBeGreaterThan(reference * 0.6)
    expect(infinite[i]).toBeLessThan(reference * 1.6)
  }
})
