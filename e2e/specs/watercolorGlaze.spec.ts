import { expect, test } from '@playwright/test'

import { createRoom, inkHashes, joinRoom, operations, setBrushSize, waitForRoomReady } from '../support/room'

test.use({ viewport: { width: 1000, height: 700 }, video: 'off' })

test('Bristles-4 Glaze draws and dries through the regular brush controls', async ({ page, browser }) => {
  test.skip(!process.env.GRAFETTO_BRUSH_LIBRARY_DIR, 'Requires the operator Bristles-4 Glaze @31 catalog')
  test.setTimeout(300_000)
  const roomId = await createRoom(page, 'E2E watercolor glaze')
  await waitForRoomReady(page)
  await page.getByRole('button', { name: 'Drawing tool', exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Watercolor', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /прежнее растекание/ })).toHaveCount(0)
  const watercolor = page.getByRole('button', { name: /^Акварель · Bristles-4 Glaze$/ })
  await expect(watercolor.locator('img[src*="watercolor"]')).toHaveCount(1)
  await watercolor.click()
  await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().tool)).toBe('digitalBrush')
  const dry = page.getByRole('button', { name: /Dry everything|Высушить всё/ })
  await expect(page.getByText('Water', { exact: true })).toBeVisible()
  await expect(page.getByText('Pigment', { exact: true })).toBeVisible()
  await expect(dry).toBeVisible()
  await expect(page.getByRole('button', { name: 'Тюнинг акварели' })).toHaveCount(0)
  const peer = await browser.newPage({ baseURL: new URL(page.url()).origin, viewport: { width: 1000, height: 700 } })
  try {
    await joinRoom(peer, roomId)
    await page.bringToFront()
    await page.evaluate(() => {
      const state = window.__roomStore!.getState()
      state.setToolSetting('digitalBrush', 'water', 0.95)
      state.setToolSetting('digitalBrush', 'pigment', 1)
    })
    await setBrushSize(page, 65)
    const wetCells = (client = page) => client.evaluate(() => window.__engine!.getWatercolorPerf().wetCells)
    await page.locator('canvas').first().evaluate(canvas => {
      const box = canvas.getBoundingClientRect()
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      const send = (type: string, step: number) => {
        const event = new PointerEvent(type, {
          bubbles: true, cancelable: true, isPrimary: true, pointerId: 7, pointerType: 'pen',
          pressure: type === 'pointerup' ? 0 : 0.75,
          button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1,
          clientX: x - 24 + 6 * step, clientY: y - 16 + 4 * step,
        })
        if (type === 'pointermove') Object.defineProperty(event, 'getCoalescedEvents', { value: () => [event] })
        canvas.dispatchEvent(event)
      }
      send('pointerdown', 0)
      for (let step = 1; step <= 8; step++) send('pointermove', step)
      send('pointerup', 8)
    })
    await expect.poll(() => wetCells()).toBeGreaterThan(0)
    const operationTypes = (client = page) => client.evaluate(() => window.__engine!.getOperations().map(op => op.type))
    await expect.poll(async () => (await operations(page)).find(op => op.type === 'stroke'))
      .toMatchObject({ tool: 'digitalBrush', preset: expect.stringContaining('@31:water-95:'), washId: expect.any(String) })
    const stroke = (await operations(page)).find(op => op.type === 'stroke')!
    await peer.evaluate(layerId => window.__engine!.setActiveLayer(layerId), stroke.layerId)
    await expect.poll(() => wetCells(peer), { timeout: 15_000 }).toBeGreaterThan(0)
    const checkHistory = async (redo: boolean, count: number) => {
      await page.bringToFront()
      await page.keyboard.press(redo ? 'Control+Shift+z' : 'Control+z')
      for (const client of [page, peer]) {
        await expect.poll(async () => (await operationTypes(client))
          .filter(type => type === (redo ? 'operation_redo' : 'operation_undo')).length,
        { timeout: 30_000 }).toBe(count)
        await expect.poll(async () => (await operationTypes(client)).includes('stroke')).toBe(redo)
      }
    }
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
    await checkHistory(false, 1)
    for (const client of [page, peer]) {
      await expect.poll(() => wetCells(client), { timeout: 30_000 }).toBe(0)
      await expect.poll(() => inkHashes(client, stroke.layerId), { timeout: 30_000 }).toEqual([])
    }
    await checkHistory(true, 1)
    for (const client of [page, peer]) {
      await expect.poll(() => wetCells(client), { timeout: 30_000 }).toBeGreaterThan(0)
    }
    await dry.click()
    const dryState = (client = page) => client.evaluate(() => {
      const engine = window.__engine!
      return {
        wetCells: engine.getWatercolorPerf().wetCells,
        hasDryOp: engine.getOperations().some(op => op.type === 'paper_dry'),
      }
    })
    const expectedDryState = { wetCells: 0, hasDryOp: true }
    await expect.poll(() => dryState(), { timeout: 30_000 }).toEqual(expectedDryState)
    await expect.poll(() => dryState(peer), { timeout: 30_000 }).toEqual(expectedDryState)
    const ink = (client = page) => inkHashes(client, stroke.layerId)
    await expect.poll(async () => (await ink()).length, { timeout: 45_000 }).toBeGreaterThan(0)
    const dried = await ink()
    await expect.poll(() => ink(peer), { timeout: 45_000 }).toEqual(dried)
    await checkHistory(false, 2)
    for (const client of [page, peer]) {
      await expect.poll(() => ink(client), { timeout: 45_000 }).toEqual([])
    }
    await checkHistory(true, 2)
    for (const client of [page, peer]) {
      await expect.poll(() => dryState(client), { timeout: 30_000 }).toEqual(expectedDryState)
      await expect.poll(() => ink(client), { timeout: 45_000 }).toEqual(dried)
      await client.bringToFront()
      await client.reload()
      const join = client.locator('form button[type="submit"]').first()
      const canvas = client.locator('canvas').first()
      await expect(canvas.or(join).first()).toBeVisible({ timeout: 45_000 })
      // Auto-join may replace the form with the canvas before the click lands.
      if (await join.isVisible()) {
        await join.click({ timeout: 5000 }).catch(async error => {
          if (!await canvas.isVisible()) throw error
        })
      }
      await waitForRoomReady(client)
      // A checkpoint can restore the painting without replaying its full history.
      await expect.poll(() => ink(client), { timeout: 45_000 }).toEqual(dried)
      await expect.poll(() => wetCells(client)).toBe(0)
    }
  } finally {
    await peer.close()
  }
})

test('crossing wet strokes share one morph across the tile corner', async ({ page }, testInfo) => {
  test.skip(!process.env.GRAFETTO_BRUSH_LIBRARY_DIR, 'Requires the operator Bristles-4 Glaze catalog')
  test.setTimeout(240_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await createRoom(page, 'E2E watercolor crossing')
  await waitForRoomReady(page)
  await page.getByRole('button', { name: 'Drawing tool', exact: true }).first().click()
  await page.getByRole('button', { name: 'Акварель · Bristles-4 Glaze', exact: true }).click()
  await expect(page.getByText('Water', { exact: true })).toBeVisible()
  await page.evaluate(() => {
    const state = window.__roomStore!.getState()
    state.setToolSetting('digitalBrush', 'water', 0.95)
    state.setToolSetting('digitalBrush', 'pigment', 1)
  })
  await setBrushSize(page, 180)

  const pen = await page.context().newCDPSession(page)
  const draw = async (color: [number, number, number], from: [number, number], to: [number, number]) => {
    const points = await page.evaluate(({ color, from, to }) => {
      const engine = window.__engine!
      engine.setColor(color)
      const canvas = document.querySelector('canvas')!
      const box = canvas.getBoundingClientRect()
      const matrix = Reflect.get(engine, '_camera').screenToWorldMatrix()
      return [from, to].map(([x, y]) => [
        box.left + (x - matrix[6]) / matrix[0] * box.width / canvas.width,
        box.top + (y - matrix[7]) / matrix[4] * box.height / canvas.height,
      ])
    }, { color, from, to })
    const [a, b] = points
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      await pen.send('Input.dispatchMouseEvent', {
        type: i === 0 ? 'mousePressed' : i === 20 ? 'mouseReleased' : 'mouseMoved',
        pointerType: 'pen', button: i === 0 || i === 20 ? 'left' : 'none',
        buttons: i === 20 ? 0 : 1, force: i === 20 ? 0 : 0.8, clickCount: 1,
        x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t,
      })
    }
  }

  await draw([0, 0.64, 0.95], [765, 925], [1235, 1115])
  await expect.poll(async () => (await operations(page)).filter(op => op.type === 'stroke').length).toBe(1)
  await draw([0.60, 0.02, 0.28], [925, 1220], [1125, 825])
  await expect.poll(async () => (await operations(page)).filter(op => op.type === 'stroke').length).toBe(2)
  const strokes = (await operations(page)).filter(op => op.type === 'stroke')
  expect(strokes.map(stroke => stroke.preset)).toEqual([expect.stringContaining('@31:'), expect.stringContaining('@31:')])
  expect(strokes[0].washId).toBeTruthy()
  expect(strokes[1].washId).toBe(strokes[0].washId)

  const morphParts = () => page.evaluate(() => {
    const reveals = Reflect.get(window.__engine!, '_washReveals')
    for (const reveal of reveals.values()) {
      if (reveal.stampPresentation) return reveal.stampPresentation.parts.length as number
    }
    return 0
  })
  await expect.poll(morphParts, { timeout: 45_000, intervals: [30, 60, 100] }).toBe(4)
  await page.screenshot({ path: testInfo.outputPath('four-tile-morph.png') })
  await page.getByRole('button', { name: /Dry everything|Высушить всё/ }).click()
  await expect.poll(morphParts, { timeout: 45_000 }).toBe(0)
  await page.screenshot({ path: testInfo.outputPath('crossing-final.png') })
  const glError = await page.evaluate(() => Reflect.get(window.__engine!, 'gl').getError())
  expect(glError).toBe(0)
  expect(errors).toEqual([])
})

test('watercolor still paints and dries when the GPU rejects the flow shader', async ({ page }) => {
  test.skip(!process.env.GRAFETTO_BRUSH_LIBRARY_DIR, 'Requires the operator Bristles-4 Glaze catalog')
  test.setTimeout(150_000)
  await createRoom(page, 'E2E watercolor shader fallback')
  await waitForRoomReady(page)
  await page.evaluate(() => {
    const gl = Reflect.get(window.__engine!, 'gl') as WebGLRenderingContext
    const original = gl.shaderSource.bind(gl)
    gl.shaderSource = (shader, source) => {
      if (source.includes('float errorAt(')) {
        document.body.dataset.flowFailures = String(Number(document.body.dataset.flowFailures ?? 0) + 1)
        source = '#error unsupported flow shader\n' + source
      }
      original(shader, source)
    }
  })
  await page.getByRole('button', { name: 'Drawing tool', exact: true }).first().click()
  await page.getByRole('button', { name: 'Акварель · Bristles-4 Glaze', exact: true }).click()
  await expect(page.locator('body')).toHaveAttribute('data-flow-failures', '1')
  await expect(page.getByText('Water', { exact: true })).toBeVisible()
  await setBrushSize(page, 65)
  const box = (await page.locator('canvas').first().boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 24, { steps: 8 })
  await page.mouse.up()
  const wet = () => page.evaluate(() => window.__engine!.getWatercolorPerf().wetCells)
  await expect.poll(wet).toBeGreaterThan(0)
  await page.getByRole('button', { name: /Dry everything|Высушить всё/ }).click()
  await expect.poll(wet, { timeout: 45_000 }).toBe(0)
  const stroke = (await operations(page)).find(op => op.type === 'stroke')!
  await expect.poll(async () => (await inkHashes(page, stroke.layerId)).length).toBeGreaterThan(0)
  await expect(page.locator('body')).toHaveAttribute('data-flow-failures', '1')
})
