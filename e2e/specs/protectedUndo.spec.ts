import { expect, test } from '@playwright/test'
import { createRoom, drawStroke, inkHashes, joinRoom, operations, waitForOperations, waitForRoomReady } from '../support/room'

test('A1: peer work survives held Undo, a separate Undo, Redo and a new join', async ({ page, browser }) => {
  test.setTimeout(300_000)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  await drawStroke(page, [[500, 250], [580, 280]])
  await waitForOperations(page, 'stroke')
  const earlier = (await operations(page)).find(op => op.type === 'stroke')!.id
  const saved = page.getByRole('status').filter({ hasText: 'Saved' })
  await expect(saved).toBeVisible()
  const layer = await page.evaluate(() => {
    const layerId = crypto.randomUUID()
    window.__engine!.appendOperation({ type: 'layer_add', id: crypto.randomUUID(), layerId,
      name: 'Clouds', userId: window.__roomStore!.getState().userId, timestamp: Date.now() })
    return layerId
  })
  await expect(saved).toBeVisible()
  const peer = await browser.newPage()
  try {
    await joinRoom(peer, room, 'Second artist')
    await peer.evaluate(id => {
      const store = window.__roomStore!
      store.setState({ layerState: { ...store.getState().layerState, activeId: id, selectedIds: [id] } })
      window.__engine!.setActiveLayer(id)
    }, layer)
    await drawStroke(peer, [[610, 350], [700, 390]])
    await waitForOperations(page, 'stroke', 2)
    const ink = await inkHashes(peer, layer)
    expect(ink.length).toBeGreaterThan(0)
    await expect.poll(() => inkHashes(page, layer)).toEqual(ink)
    await page.keyboard.down('Control')
    await page.keyboard.down('z')
    await page.keyboard.down('z')
    await expect(page.getByText('Cannot undo layer creation. Other participants have worked on this layer.')).toBeVisible()
    await page.keyboard.down('z')
    await page.keyboard.up('z')
    await page.keyboard.up('Control')
    await expect(saved).toBeVisible()
    expect((await operations(page)).some(op => op.type === 'operation_undo')).toBe(false)
    expect(await inkHashes(peer, layer)).toEqual(ink)
    expect(await inkHashes(page, layer)).toEqual(ink)
    await page.keyboard.press('Control+z')
    await waitForOperations(peer, 'operation_undo')
    expect((await operations(peer)).filter(op => op.type === 'operation_undo')).toMatchObject([{ targetOpId: earlier }])
    await page.keyboard.press('Control+Shift+z')
    await waitForOperations(peer, 'operation_redo')
    expect((await operations(peer)).filter(op => op.type === 'operation_redo')).toMatchObject([{ targetOpId: earlier }])
    const newcomer = await browser.newPage()
    try {
      await joinRoom(newcomer, room, 'New artist')
      await expect.poll(() => inkHashes(newcomer, layer)).toEqual(ink)
    } finally { await newcomer.close() }
  } finally { await peer.close() }
})

test('drawing while layer creation Undo waits for the server stays on the surviving layer', async ({ page }) => {
  test.setTimeout(240_000)
  let release: (() => void) | undefined
  let hold = true
  await page.routeWebSocket(/socket\.io/, socket => {
    const server = socket.connectToServer()
    socket.onMessage(message => {
      if (hold && String(message).includes('"operation_undo"')) {
        release = () => { hold = false; server.send(message) }
      } else server.send(message)
    })
  })
  const room = await createRoom(page)
  await waitForRoomReady(page)
  const saved = page.getByRole('status').filter({ hasText: 'Saved' })
  const [base, layer] = await page.evaluate(() => {
    const store = window.__roomStore!
    const base = store.getState().layerState.activeId
    const layerId = crypto.randomUUID()
    window.__engine!.appendOperation({ type: 'layer_add', id: crypto.randomUUID(), layerId,
      name: 'Temporary', userId: store.getState().userId, timestamp: Date.now(), index: 0 })
    return [base, layerId]
  })
  await expect(saved).toBeVisible()
  const select = () => page.evaluate(id => {
    const store = window.__roomStore!
    store.setState({ layerState: { ...store.getState().layerState, activeId: id, selectedIds: [id] } })
  }, layer)
  await select()
  await page.keyboard.press('Control+z')
  await expect.poll(() => !!release).toBe(true)
  const active = () => page.evaluate(() => window.__roomStore!.getState().layerState.activeId)
  await expect.poll(active).toBe(base)
  await select()
  await expect.poll(active).toBe(base)
  await drawStroke(page, [[440, 310], [610, 340]])
  await waitForOperations(page, 'stroke')
  const ink = await inkHashes(page, base)
  expect(ink.length).toBeGreaterThan(0)
  release!()
  await expect(saved).toBeVisible({ timeout: 30000 })
  const response = await page.request.get('/api/rooms/' + room + '/operations?beforeSeq=20&limit=18')
  const log = await response.json() as { type: string; layerId?: string }[]
  expect(log.map(op => op.type).sort()).toEqual(['layer_add', 'operation_undo', 'stroke'])
  expect(log.find(op => op.type === 'stroke')?.layerId).toBe(base)
  await page.reload()
  await waitForRoomReady(page)
  await expect.poll(() => inkHashes(page, base)).toEqual(ink)
})

test('deleting after a visible local Undo waits for its ACK without a false conflict', async ({ page }) => {
  test.setTimeout(240_000)
  let release: (() => void) | undefined
  await page.routeWebSocket(/socket\.io/, socket => {
    const server = socket.connectToServer()
    socket.onMessage(message => {
      if (!release && String(message).includes('"operation_undo"')) release = () => server.send(message)
      else server.send(message)
    })
  })
  await createRoom(page)
  await waitForRoomReady(page)
  await page.getByRole('button', { name: 'Add layer', exact: true }).click()
  await waitForOperations(page, 'layer_add')
  const id = await page.evaluate(() => window.__roomStore!.getState().layerState.activeId)
  await drawStroke(page, [[440, 310], [610, 340]])
  await waitForOperations(page, 'stroke')
  const saved = page.getByRole('status').filter({ hasText: 'Saved' })
  await expect(saved).toBeVisible()
  await page.keyboard.press('Control+z')
  await expect.poll(() => !!release).toBe(true)
  await waitForOperations(page, 'operation_undo')
  await page.getByRole('button', { name: 'Delete layer', exact: true }).click()
  release!()
  await waitForOperations(page, 'layer_delete')
  await expect(saved).toBeVisible()
  await page.reload()
  await waitForRoomReady(page)
  expect(await page.evaluate(layer => !!window.__roomStore!.getState().layerState.items[layer], id)).toBe(false)
})
