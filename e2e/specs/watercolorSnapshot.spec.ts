import { expect, test } from '@playwright/test'

import {
  activeLayerId,
  inkHashes,
  createRoom,
  drawStroke,
  joinRoom,
  operations,
  waitForOperations,
  waitForRoomReady,
} from '../support/room'
test('Glaze over Sumi-e after snapshot 100 survives wet undo, drying, reload and redo', async ({
  page,
  browser,
}) => {
  test.skip(!process.env.GRAFETTO_BRUSH_LIBRARY_DIR, 'Requires Sumi-e and Glaze')
  test.setTimeout(800000)
  const id = await createRoom(page)
  await waitForRoomReady(page)
  const sumi = 'imported-6c659b0302520228d7f6a658@135'
  const refs = [
    'native:pencil',
    'native:eraser',
    'native:smudge',
    'brush:' + sumi,
    'brush:imported-0f6613dcb06e426cbc165a4b@31',
  ]
  expect(
    (await page.request.patch('/api/rooms/' + id + '/brush-selection', { data: { references: refs } })).ok(),
  ).toBe(true)
  await page.reload()
  await waitForRoomReady(page)
  const l = await activeLayerId(page),
    box = await page.locator('canvas').first().boundingBox()
  if (!box) throw Error('Missing canvas')
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  const saved = async () => {
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible({ timeout: 180000 })
  }
  const select = async (name: RegExp, ref: string) => {
    await page.getByRole('button', { name: 'Drawing tool', exact: true }).first().click()
    await page.getByRole('button', { name }).first().click()
    await page.waitForFunction(
      (id) => {
        const state = window.__roomStore!.getState()
        return (
          state.tool === 'digitalBrush' &&
          state.toolSettings.digitalBrush.brush === id &&
          !document.querySelector('[style*="cursor: progress"]')
        )
      },
      ref.slice(6).split('@')[0],
      { timeout: 35000 },
    )
  }
  const equal = async (layer: string, ref: string[]) =>
    expect.poll(() => inkHashes(page, layer), { timeout: 50000 }).toEqual(ref)
  const history = async (redo = false) => {
    const t = redo ? 'operation_redo' : 'operation_undo'
    const n = (await operations(page)).filter((o) => o.type === t).length
    await page.keyboard.press(redo ? 'Control+Shift+z' : 'Control+z')
    await waitForOperations(page, t, n + 1)
    await saved()
  }
  const reload = async () => {
    await page.reload()
    await waitForRoomReady(page)
    await saved()
  }
  await page.evaluate(async (count) => {
    await window.__engine!.paperReady()
    const engine = window.__engine!
    const pointer = engine as unknown as {
      _onStart(p: object): void
      _onMove(p: object): void
      _onEnd(p: object): void
    }
    engine.setTool('pencil')
    engine.setPencil('HB')
    engine.setSize(8)
    let tick = 0
    const sample = (x: number, y: number) => ({
      x,
      y,
      pressure: 0.73,
      tiltX: 0,
      tiltY: 0,
      speed: 0.8,
      pointerType: 'pen',
      timeStamp: performance.now() + tick++ * 4,
    })
    for (let i = 0; i < count; i++) {
      const x = 150.1234567 + (i % 10) * 45,
        y = 150.2345678 + Math.floor(i / 10) * 22
      pointer._onStart(sample(x, y))
      pointer._onMove(sample(x + 10, y + 0.1))
      pointer._onEnd(sample(x + 20, y + 0.2))
    }
  }, 100)
  await expect
    .poll(async () => (await operations(page)).filter((op) => op.type === 'stroke').length, {
      timeout: 180000,
    })
    .toBe(100)

  await saved()
  await expect
    .poll(
      async () => {
        const r = await page.request.get('/api/rooms/' + id + '/snapshots/index')
        return r.status() === 200 ? (await r.json()).seq : 0
      },
      { timeout: 200000 },
    )
    .toBe(100)
  await reload()
  await select(/Sumi.e/i, refs[3])
  await drawStroke(
    page,
    [
      [x - 90, y],
      [x + 90, y],
    ],
    { size: 52 },
  )
  await waitForOperations(page, 'stroke', 101)
  await saved()
  const base = await inkHashes(page, l)
  expect(base.length).toBeGreaterThan(0)
  await select(/Акварель · Bristles-4 Glaze/, refs[4])
  await drawStroke(
    page,
    [
      [x - 35, y - 30],
      [x + 35, y + 30],
    ],
    { size: 65 },
  )
  await waitForOperations(page, 'stroke', 102)
  const wet = () => page.evaluate(() => window.__engine!.getWatercolorPerf().wetCells)
  await expect.poll(wet).toBeGreaterThan(0)
  await saved()
  await history()
  await expect.poll(wet).toBe(0)
  await equal(l, base)
  await history(true)
  await expect.poll(wet).toBeGreaterThan(0)
  await page.getByRole('button', { name: /Dry everything|Высушить всё/ }).click()
  await waitForOperations(page, 'paper_dry')
  await expect.poll(wet).toBe(0)
  await saved()
  const full = await inkHashes(page, l)
  expect(full).not.toEqual(base)

  await reload()
  await equal(l, full)
  await history()
  await equal(l, base)
  await reload()
  await equal(l, base)
  await history(true)
  await equal(l, full)
  const c = await browser.newPage({ baseURL: new URL(page.url()).origin })
  try {
    await joinRoom(c, id, 'Observer')
    await expect.poll(() => inkHashes(c, l), { timeout: 100000 }).toEqual(full)
  } finally {
    await c.close()
  }
})
