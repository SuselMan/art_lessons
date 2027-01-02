import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'
import { activeLayerId, createRoom, drawStroke, operations, waitForOperations, waitForRoomReady } from '../support/room'
import { slow } from '../support/pace'
import { DB_CONTAINER, DB_NAME, DB_USER } from '../support/stack'

// The creator already has a saved identity and enters directly.
async function openFixture(page: Page, room: string) {
  await page.goto(`/room/${room}`)
  await waitForRoomReady(page)
}

async function captureFixture(page: Page, layer: string) {
  // The local log includes pending strokes. Network snapshots require confirmation.
  const snapshot = await page.waitForFunction(id => {
    const raw = window.__engine!.bakeNetworkSnapshot(id)
    if (!raw) return null
    // Avoid serializing millions of individual numbers through Playwright.
    let bytes = ''
    for (let i = 0; i < raw.length; i += 8192) bytes += String.fromCharCode(...raw.subarray(i, i + 8192))
    return { raw: btoa(bytes), state: window.__roomStore!.getState().layerState }
  }, layer, { polling: 250, timeout: slow(30_000) })
  try {
    return (await snapshot.jsonValue())!
  } finally { await snapshot.dispose() }
}

/** Seed a persisted cold room, not a mocked HTTP response: its resident tail
 * lacks the first chunk, so the server must execute the gesture JSON query. */
test('cold join undoes covered early chunks when Undo names a later chunk, then restores them on Redo', async ({ page }) => {
  test.setTimeout(480_000)
  const errors: string[] = []
  const expectedHttp: Promise<void>[] = []
  page.on('response', response => {
    if (response.status() < 400) return
    // Bootstrap publishing may race existing coverage: the server refuses a
    // non-checkpoint upload and the uploader then reads the authoritative
    // index. Thumbnail uploads also have a deliberate 3-second throttle.
    expectedHttp.push((async () => {
      const body = await response.json() as { error?: string }
      const expected = /\/snapshots$/.test(response.url()) && response.status() === 400 && body.error === 'not_a_checkpoint_seq'
        || /\/thumbnail$/.test(response.url()) && response.status() === 429 && body.error === 'rate_limited'
      if (!expected) errors.push(`HTTP ${response.status()}: ${response.url()} ${JSON.stringify(body)}`)
      else test.info().annotations.push({ type: 'expected-http-refusal', description: `${response.status()} ${body.error}` })
    })())
  })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() !== 'error') return
    const expected = /\/snapshots$/.test(message.location().url) && /status of 400/.test(message.text())
      || /\/thumbnail$/.test(message.location().url) && /status of 429/.test(message.text())
    if (!expected) errors.push(message.text())
  })
  const source = await createRoom(page)
  await waitForRoomReady(page)
  const layer = await activeLayerId(page)
  await drawStroke(page, [[500, 250], [580, 280]])
  await waitForOperations(page, 'stroke')
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  const stroke = (await operations(page)).find(op => op.type === 'stroke')!
  const fixture = await captureFixture(page, layer)
  // Leave the source before seeding: no uploader can overwrite our fixture.
  await page.goto('/'); await page.waitForURL(/\/$/)
  const room = randomUUID(), gesture = randomUUID()
  const first = { ...stroke, id: randomUUID(), seq: 1, strokeId: gesture }
  const dry = { id: randomUUID(), type: 'paper_dry', layerId: layer, userId: stroke.userId, timestamp: 2, seq: 2 }
  const last = { ...stroke, id: randomUUID(), seq: 3, strokeId: gesture }
  const undo = { id: randomUUID(), type: 'operation_undo', targetOpId: last.id, userId: stroke.userId, timestamp: 4, seq: 4 }
  const q = (value: string) => "'" + value.replaceAll("'", "''") + "'"
  const json = (value: unknown) => q(JSON.stringify(value)) + '::jsonb'
  const raw = Buffer.from(fixture.raw, 'base64'), hash = createHash('sha256').update(raw).digest('hex')
  const sql = [
    `INSERT INTO "Room" (id,name,paper,"ownerId",infinite,"canvasWidth","canvasHeight","enabledTools") SELECT ${q(room)},'Gesture fixture',paper,"ownerId",infinite,"canvasWidth","canvasHeight",'{}' FROM "Room" WHERE id=${q(source)};`,
    ...[first, dry, last, undo].map(op => `INSERT INTO "Operation" (id,seq,type,"roomId","userId","layerId",data) VALUES (${q(op.id)},${op.seq},${q(op.type)},${q(room)},${q(op.userId)},${'layerId' in op ? q(op.layerId) : 'NULL'},${json(op)});`),
    `INSERT INTO "RoomLayerState" (id,"roomId",seq,state,"updatedAt") VALUES (${q(randomUUID())},${q(room)},2,${json(fixture.state)},NOW());`,
    `INSERT INTO "RoomLayerSnapshot" (id,"roomId","layerId",seq,data,hash) VALUES (${q(randomUUID())},${q(room)},${q(layer)},2,decode(${q(gzipSync(raw).toString('hex'))},'hex'),${q(hash)});`,
  ].join('\n')
  execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', DB_USER, '-d', DB_NAME, '-v', 'ON_ERROR_STOP=1'], { input: sql, stdio: ['pipe', 'pipe', 'pipe'] })
  await openFixture(page, room)
  const response = await page.request.get(`/api/rooms/${room}/snapshots/index`)
  expect(response.status()).toBe(200)
  const index = await response.json() as { layers: { layerId: string }[] }
  expect(index.layers.some(item => item.layerId === layer)).toBe(false)
  const history = await page.evaluate(() => (window.__engine! as unknown as { _log: { entries: { op: { type: string; id: string }; state: string }[] } })._log.entries.filter(entry => entry.op.type === 'stroke').map(entry => ({ id: entry.op.id, state: entry.state })))
  expect(history).toEqual([{ id: first.id, state: 'undone' }, { id: last.id, state: 'undone' }])
  const painted = () => page.evaluate(async id => {
    const url = '/src/engine/snapshots.ts'
    const { decodeLayerTiles } = await import(url) as typeof import('../../apps/web/src/engine/snapshots')
    const raw = window.__engine!.bakeNetworkSnapshot(id)
    return raw !== null && decodeLayerTiles(raw, 0).tiles.some(tile => tile.pixels.some((value, index) => index % 4 === 3 && value > 0))
  }, layer)
  expect(await painted()).toBe(false)
  await page.keyboard.press('Control+Shift+z')
  await waitForOperations(page, 'operation_redo')
  await expect.poll(painted).toBe(true)
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  await openFixture(page, room)
  await expect.poll(painted).toBe(true)
  await Promise.all(expectedHttp)
  expect(errors).toEqual([])
})

test('fresh undo survives older history while two covering snapshots expire a gesture', async ({ page }) => {
  test.setTimeout(slow(480_000))
  const source = await createRoom(page)
  await waitForRoomReady(page)
  const layer = await activeLayerId(page)
  await drawStroke(page, [[500, 250], [580, 280]])
  await waitForOperations(page, 'stroke')
  const stroke = (await operations(page)).find(op => op.type === 'stroke')!
  const fixture = await captureFixture(page, layer)
  await page.goto('/')
  const sqlString = (value: string) => "'" + value.replaceAll("'", "''") + "'"
  const json = (value: unknown) => sqlString(JSON.stringify(value)) + '::jsonb'
  const painted = () => page.evaluate(async id => {
    const url = '/src/engine/snapshots.ts'
    const { decodeLayerTiles } = await import(url) as typeof import('../../apps/web/src/engine/snapshots')
    const raw = window.__engine!.bakeNetworkSnapshot(id)
    return raw !== null && decodeLayerTiles(raw, 0).tiles.some(tile => tile.pixels.some((value, index) => index % 4 === 3 && value > 0))
  }, layer)

  // At 559 even the newest bitmap (300) is outside the undo window.
  for (const scenario of ['pruned', 'retained', 101, 559, 359, 150, 100] as const) {
    const late = typeof scenario === 'string'
    const strokeSeq = late ? 627 : scenario
    const room = randomUUID()
    const gesture = randomUUID()
    // An undo just beyond snapshot 200 names a stroke outside the last
    // 200 operations. Snapshot 300 includes that undo, 200 does not.
    const oldId = randomUUID()
    // A delayed upload and its repair both include the next Undo target.
    const longRoom = !late && strokeSeq >= 359
    const rows = Array.from({ length: late ? 629 : longRoom ? strokeSeq : strokeSeq === 101 ? 300 : 220 }, (_, index) => {
      const seq = index + 1
      const op = late && seq === 629
        ? { type: 'operation_undo', id: randomUUID(), userId: stroke.userId, timestamp: seq, targetOpId: oldId, seq }
        : late && seq !== 627
        ? { ...stroke, id: seq === 628 ? oldId : randomUUID(), strokeId: randomUUID(), seq, dabs: [] }
        : longRoom && seq === 44
        ? { ...stroke, id: oldId, strokeId: randomUUID(), seq }
        : longRoom && seq === 201
        ? { type: 'operation_undo', id: randomUUID(), userId: stroke.userId, timestamp: seq, targetOpId: oldId, seq }
        : seq === strokeSeq || (strokeSeq === 100 && seq === 101)
        ? { ...stroke, id: randomUUID(), strokeId: gesture, seq }
        : { type: 'paper_dry', userId: 'fixture-peer', layerId: layer, id: randomUUID(), timestamp: seq, seq }
      return `(${sqlString(op.id)},${seq},${sqlString(op.type)},${sqlString(room)},${sqlString(op.userId)},${sqlString(layer)},${json(op)})`
    })
    const bitmaps = (scenario === 'retained' ? [105, 628, 629] : late ? [628, 629] : longRoom ? [100, 200, 300] : [100, 200]).map(seq => {
      const raw = (longRoom ? seq < 201 : seq >= strokeSeq) ? Buffer.from(fixture.raw, 'base64') : Buffer.alloc(4)
      const hash = createHash('sha256').update(raw).digest('hex')
      return `(${sqlString(randomUUID())},${sqlString(room)},${sqlString(layer)},${seq},decode(${sqlString(gzipSync(raw).toString('hex'))},'hex'),${sqlString(hash)})`
    })
    const sql = [
      `INSERT INTO "Room" (id,name,paper,"ownerId",infinite,"canvasWidth","canvasHeight","enabledTools") SELECT ${sqlString(room)},'Undo expiry',paper,"ownerId",infinite,"canvasWidth","canvasHeight",'{}' FROM "Room" WHERE id=${sqlString(source)};`,
      `INSERT INTO "Operation" (id,seq,type,"roomId","userId","layerId",data) VALUES ${rows.join(',')};`,
      `INSERT INTO "RoomLayerState" (id,"roomId",seq,state,"updatedAt") VALUES (${sqlString(randomUUID())},${sqlString(room)},${late ? 629 : longRoom ? 300 : 200},${json(fixture.state)},NOW());`,
      `INSERT INTO "RoomLayerSnapshot" (id,"roomId","layerId",seq,data,hash) VALUES ${bitmaps.join(',')};`,
    ].join('\n')
    execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-U', DB_USER, '-d', DB_NAME, '-v', 'ON_ERROR_STOP=1'], { input: sql, stdio: ['pipe', 'pipe', 'pipe'] })
    await openFixture(page, room)
    await waitForOperations(page, 'stroke')
    await expect.poll(painted).toBe(true)
    const undoButton = page.getByRole('button', { name: 'Undo', exact: true }).first()
    const redoButton = page.getByRole('button', { name: 'Redo', exact: true }).first()
    if (late) {
      await expect.poll(() => page.evaluate(() => window.__engine!.historyTarget('undo')?.serverSeq)).toBe(627)
      const anchor = scenario === 'retained'
        ? page.waitForResponse(response => response.url().endsWith(`/snapshots/${layer}/105`) && response.ok())
        : undefined
      await undoButton.click({ timeout: 10000 })
      await anchor
      await expect.poll(painted, { timeout: 20000 }).toBe(false)
      await expect.poll(() => page.evaluate(() => window.__engine!.historyTarget('redo')?.serverSeq)).toBe(627)
      await expect(undoButton).toBeEnabled()
      await redoButton.click({ timeout: 10000 })
      await expect.poll(painted).toBe(true)
      await openFixture(page, room)
      await expect.poll(painted).toBe(true)
    } else if (longRoom) {
      await page.keyboard.press('Control+z')
      await expect.poll(painted).toBe(false)
      await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
      await openFixture(page, room)
      await expect.poll(painted).toBe(false)
      await page.keyboard.press('Control+Shift+z')
      await expect.poll(painted).toBe(true)
      await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
      await openFixture(page, room)
      await expect.poll(painted).toBe(true)
    } else if (strokeSeq === 101) {
      // The undo at 301 pushes both the stroke and its base out of the
      // ordinary window. Redo must still restore the previously accepted ink.
      expect(await page.evaluate(() => window.__engine!.historyTarget('undo')?.serverSeq)).toBe(101)
      await expect(undoButton).toBeEnabled()
      await undoButton.click({ timeout: 10000 })
      await expect.poll(painted).toBe(false)
      await expect(undoButton).toBeDisabled()
      await expect(redoButton).toBeEnabled()
      await redoButton.click()
      await waitForOperations(page, 'operation_redo')
      await expect.poll(painted).toBe(true)
      await openFixture(page, room)
      await expect.poll(painted).toBe(true)
      await expect(redoButton).toBeDisabled()
      await expect(undoButton).toBeEnabled()
      await undoButton.click()
      await expect.poll(painted).toBe(false)
      await expect(undoButton).toBeDisabled()
      await redoButton.click()
      await expect.poll(painted).toBe(true)
      await expect(undoButton).toBeEnabled()
      await expect(redoButton).toBeDisabled()
      await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
    } else if (strokeSeq === 150) {
      const previousBitmap = page.waitForResponse(response => response.url().endsWith(`/snapshots/${layer}/100`) && response.ok())
      await page.keyboard.press('Control+z')
      await waitForOperations(page, 'operation_undo')
      await previousBitmap
      await expect.poll(painted).toBe(false)
      await page.keyboard.press('Control+Shift+z')
      await waitForOperations(page, 'operation_redo')
      await expect.poll(painted).toBe(true)
    } else {
      await page.keyboard.press('Control+z')
      await expect(undoButton).toBeDisabled()
      await page.keyboard.press('Control+z')
      await expect(page.getByText('This stroke is too old to undo or redo.')).toHaveCount(0)
      expect((await operations(page)).some(op => op.type === 'operation_undo')).toBe(false)
      expect(await painted()).toBe(true)
      await drawStroke(page, [[460, 230], [510, 270]])
      await expect(undoButton).toBeEnabled()
      await undoButton.click({ timeout: 10000 })
      await waitForOperations(page, 'operation_undo')
    }
  }
})
