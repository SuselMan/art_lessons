import { test, expect } from '@playwright/test'
import { activeLayerId, createRoom, drawStroke, inkHashes, waitForOperations, waitForRoomReady } from '../support/room'

for (const loseConfirmation of [false, true]) {
  test(loseConfirmation ? 'retry restores a lost Undo confirmation exactly once'
    : 'Redo works before the Undo acknowledgement arrives', async ({ page }) => {
    let ackPrefix = ''
    let release: (() => void) | undefined
    let confirmations = 0
    await page.routeWebSocket(/socket\.io/, socket => {
      const server = socket.connectToServer()
      socket.onMessage(message => {
        // Socket.IO event 42<id>[...] is answered by 43<id>[...].
        const match = /^42(\d+)\["operation",/.exec(String(message))
        if (!ackPrefix && match && String(message).includes('"operation_undo"')) ackPrefix = '43' + match[1] + '['
        server.send(message)
      })
      server.onMessage(message => {
        if (ackPrefix && !release && String(message).startsWith(ackPrefix)) {
          release = () => socket.send(message)
          return
        }
        if (String(message).includes('"operation_confirmed"') && String(message).includes('"operation_undo"')) {
          confirmations++
          if (loseConfirmation && confirmations === 1) return
        }
        socket.send(message)
      })
    })
    const room = await createRoom(page)
    await waitForRoomReady(page)
    const layer = await activeLayerId(page)
    const pixels = () => inkHashes(page, layer)
    const saved = page.getByRole('status').filter({ hasText: 'Saved' })
    await drawStroke(page, [[420, 330], [580, 340]])
    await waitForOperations(page, 'stroke')
    await expect(saved).toBeVisible()
    const ink = await pixels()
    expect(ink.length).toBeGreaterThan(0)
    await page.keyboard.press('Control+z')
    await expect.poll(() => !!release).toBe(true)
    await expect.poll(() => confirmations, { timeout: 25000 }).toBeGreaterThanOrEqual(loseConfirmation ? 2 : 1)
    await expect.poll(pixels).toEqual([])
    await page.keyboard.press('Control+Shift+z')
    await expect.poll(pixels).toEqual(ink)
    if (!loseConfirmation) release?.()
    await expect(saved).toBeVisible()
    const response = await page.request.get('/api/rooms/' + room + '/operations?beforeSeq=20&limit=18')
    const log = await response.json() as { type: string }[]
    expect(log.map(op => op.type).sort()).toEqual(['operation_redo', 'operation_undo', 'stroke'])
    await page.reload()
    await waitForRoomReady(page)
    await expect.poll(pixels).toEqual(ink)
  })
}

test('two local Undos precede delivery and a refusal restores only its own stroke', async ({ page }) => {
  const held = new Map<string, { accept: () => void; refuse: () => void }>()
  // The outbox retries after 5 s. A slow GPU can outlive that deadline
  // while checking pixels. Apply each decision to every retry of that ID.
  const decisions = new Map<string, 'accept' | 'refuse'>()
  await page.routeWebSocket(/socket\.io/, socket => {
    const server = socket.connectToServer()
    socket.onMessage(message => {
      const match = /^42(\d+)\["operation",/.exec(String(message))
      if (!match || !String(message).includes('"operation_undo"')) {
        server.send(message)
        return
      }
      const [, op] = JSON.parse(String(message).slice(2 + match[1].length))
      const id = op.targetOpId
      const respond = (decision: 'accept' | 'refuse') => {
        decisions.set(id, decision)
        if (decision === 'accept') server.send(message)
        else socket.send('43' + match[1] + '[{"ok":false,"reason":"history_expired"}]')
      }
      const decision = decisions.get(id)
      if (decision) return respond(decision)
      held.set(id, { accept: () => respond('accept'), refuse: () => respond('refuse') })
    })
  })
  await createRoom(page)
  await waitForRoomReady(page)
  const layer = await activeLayerId(page)
  const pixels = () => inkHashes(page, layer)
  const saved = page.getByRole('status').filter({ hasText: 'Saved' })
  await drawStroke(page, [[420, 330], [580, 340]])
  await waitForOperations(page, 'stroke')
  await expect(saved).toBeVisible()
  const first = await pixels()
  expect(first.length).toBeGreaterThan(0)
  await drawStroke(page, [[420, 430], [580, 440]])
  await expect.poll(pixels).not.toEqual(first)
  await expect(saved).toBeVisible()
  const ids = await page.evaluate(() => window.__engine!.getOperations().filter(op => op.type === 'stroke').map(op => op.id))
  expect(ids).toHaveLength(2)
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expect.poll(pixels).toEqual([])
  // Outbox serializes history. Both local effects must already be visible
  // while the first acknowledgement is held, before the second send.
  await expect.poll(() => [...held.keys()]).toEqual([ids[1]])
  held.get(ids[1])!.accept()
  await expect.poll(() => [...held.keys()]).toEqual([ids[1], ids[0]])
  held.get(ids[0])!.refuse()
  await expect(saved).toBeVisible()
  await expect.poll(pixels).toEqual(first)
  await page.reload()
  await waitForRoomReady(page)
  await expect.poll(pixels).toEqual(first)
})

test('Redo renders locally but waits for Undo acknowledgement before delivery', async ({ page }) => {
  let release: (() => void) | undefined
  let released = false
  let redos = 0
  await page.routeWebSocket(/socket\.io/, socket => {
    const server = socket.connectToServer()
    socket.onMessage(message => {
      if (!released && String(message).includes('"operation_undo"')) {
        release = () => { released = true; server.send(message) }
        return
      }
      if (String(message).includes('"operation_redo"')) redos++
      server.send(message)
    })
  })
  await createRoom(page)
  await waitForRoomReady(page)
  const layer = await activeLayerId(page)
  const pixels = () => inkHashes(page, layer)
  await drawStroke(page, [[420, 330], [580, 340]])
  await waitForOperations(page, 'stroke')
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  const ink = await pixels()
  expect(ink.length).toBeGreaterThan(0)
  await page.keyboard.press('Control+z')
  await expect.poll(() => !!release).toBe(true)
  await expect.poll(pixels).toEqual([])
  await page.keyboard.press('Control+Shift+z')
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(pixels).toEqual(ink)
  expect(redos).toBe(0)
  release?.()
  await expect.poll(() => redos).toBe(1)
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  expect(redos).toBe(1)
  await page.reload()
  await waitForRoomReady(page)
  await expect.poll(pixels).toEqual(ink)
})

test('expired Redo rolls back the preview and disables both buttons and the shortcut', async ({ page }) => {
  let attempts = 0
  await page.routeWebSocket(/socket\.io/, socket => {
    const server = socket.connectToServer()
    socket.onMessage(message => {
      const match = /^42(\d+)\["operation",/.exec(String(message))
      if (match && String(message).includes('"operation_redo"')) {
        attempts++
        socket.send('43' + match[1] + '[{"ok":false,"reason":"history_expired"}]')
      } else server.send(message)
    })
  })
  await createRoom(page)
  await waitForRoomReady(page)
  const layer = await activeLayerId(page)
  const saved = page.getByRole('banner').getByRole('status').filter({ hasText: 'Saved' })
  const redo = page.getByRole('banner').getByRole('button', { name: 'Redo', exact: true })
  await drawStroke(page, [[420, 330], [580, 340]])
  await waitForOperations(page, 'stroke')
  await expect(saved).toBeVisible()
  await page.keyboard.press('Control+z')
  await waitForOperations(page, 'operation_undo')
  await expect(saved).toBeVisible()
  await redo.click()
  await expect.poll(() => attempts).toBe(1)
  await expect.poll(() => inkHashes(page, layer)).toEqual([])
  await expect(redo).toBeDisabled({ timeout: 5000 })
  await expect(page.locator('button[data-slot][aria-label="Redo"]')).toBeDisabled()
  await page.keyboard.press('Control+Shift+z')
  await drawStroke(page, [[420, 420], [580, 430]])
  await expect.poll(() => inkHashes(page, layer)).not.toEqual([])
  await expect(saved).toBeVisible()
  expect(attempts).toBe(1)
  await page.keyboard.press('Control+z')
  await expect(redo).toBeEnabled()
})
