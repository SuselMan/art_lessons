import { expect, test } from '@playwright/test'
import { activeLayerId, createRoom, inkHashes, joinRoom, waitForRoomReady, setBrushSize } from '../support/room'

test('overlapping strokes replay Sumi-e and animated charcoal without blocking the socket handler', async ({ page, browser }) => {
  test.skip(!process.env.GRAFETTO_BRUSH_LIBRARY_DIR, 'Requires the stock Sumi-e and Charcoal Rock Soft brushes')
  test.setTimeout(240_000)
  const roomId = await createRoom(page, 'E2E shared layer replay')
  await waitForRoomReady(page)
  const presets = ['brush:imported-6c659b0302520228d7f6a658@135', 'brush:imported-9e99b34990f2c2e631456151@58']
  const references = ['native:pencil', 'native:eraser', 'native:smudge', ...presets]
  expect((await page.request.patch(`/api/rooms/${roomId}/brush-selection`, { data: { references } })).ok()).toBe(true)
  await page.reload()
  await waitForRoomReady(page)
  const id = await activeLayerId(page)
  const peer = await browser.newPage({ baseURL: new URL(page.url()).origin })
  try {
    await joinRoom(peer, roomId)
    await page.bringToFront()
    const box = (await page.locator('canvas').first().boundingBox())!
    for (const [i, name] of [/Sumi.e/i, /Charcoal.Rock.Soft/i].entries()) {
      await page.getByRole('button', { name: 'Drawing tool', exact: true }).first().click()
      await page.getByRole('button', { name }).first().click({ timeout: 8000 })
      // Both presets use digitalBrush. The tool alone stays unchanged while
      // the second preset loads and the viewport still blocks pointer-down.
      await page.waitForFunction(id => {
        const state = window.__roomStore!.getState()
        return state.tool === 'digitalBrush' && state.toolSettings.digitalBrush.brush === id
          && !document.querySelector('[style*="cursor: progress"]')
      }, presets[i].slice('brush:'.length).split('@')[0], { timeout: 35000 })
      await setBrushSize(page, 35)
      const x = box.x + box.width / 2, y = box.y + box.height / 2
      await page.mouse.move(x - 70, y - 35 + 70 * i)
      await page.mouse.down()
      await page.mouse.move(x + 70, y + 35 - 70 * i, { steps: 24 })
      await page.mouse.up()
      await expect.poll(() => page.evaluate(() => window.__engine!.getOperations().filter(o => o.type === 'stroke').length)).toBeGreaterThan(i)
    }
    const before = await inkHashes(page, id)
    expect(before.length).toBeGreaterThan(0)
    const started = await page.evaluate(layer => {
      const engine = window.__engine!
      const dirty = Reflect.get(engine, '_unsettledLayers') as Set<string>
      const jobs = Reflect.get(engine, '_rebuildJobs') as Map<string, unknown>
      const settle = () => { dirty.add(layer); Reflect.get(engine, '_settleLayers').call(engine) }
      settle()
      const first = jobs.get(layer)
      settle()
      return { async: !!first, reused: jobs.get(layer) === first, presets: engine.getOperations().flatMap(o => o.type === 'stroke' ? [o.preset] : []) }
    }, id)
    expect(started.presets).toEqual(expect.arrayContaining([expect.stringContaining('@135'), expect.stringContaining('@58')]))
    expect(started.async && started.reused).toBe(true)
    const settled = () => page.evaluate(() => (Reflect.get(window.__engine!, '_rebuildJobs') as Map<string, unknown>).size)
    await expect.poll(settled, { timeout: 60_000 }).toBe(0)
    expect(await inkHashes(page, id)).toEqual(before)
    const verify = async () => {
      for (const client of [page, peer]) {
        await expect.poll(() => inkHashes(client, id), { timeout: 45_000 }).toEqual(before)
      }
    }
    await verify()
    await page.keyboard.press('Control+z')
    for (const client of [page, peer]) {
      await expect.poll(() => inkHashes(client, id), { timeout: 45_000 }).not.toEqual(before)
    }
    await page.keyboard.press('Control+Shift+z')
    await verify()
    await page.reload()
    await waitForRoomReady(page)
    await verify()
  } finally {
    await peer.close()
  }
})
