import { test, expect, type Page } from '@playwright/test'
import { interruptTransport } from '../support/network'
import { createRoom } from '../support/room'

test.skip(process.env.E2E_OFFLINE_BUILD !== '1', 'Requires the production service worker and vite preview')

function records(page: Page, db: string, store: string) {
  return page.evaluate(([db, store]) => new Promise<unknown[]>((resolve, reject) => {
    const open = indexedDB.open(db)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const conn = open.result
      if (!conn.objectStoreNames.contains(store)) { conn.close(); resolve([]); return }
      const read = conn.transaction(store).objectStore(store).getAll()
      read.onsuccess = () => resolve(read.result)
      read.onerror = () => reject(read.error)
      conn.close()
    }
  }), [db, store])
}
const pending = (page: Page) => records(page, 'pencil-outbox', 'pending-operations')
const offlineNotice = (page: Page) => page.getByRole('status').filter({ hasText: /No connection[. —]/ })
const confirmed = (page: Page) => records(page, 'grafetto-local-boards', 'operations')

async function ready(page: Page) {
  await page.waitForFunction(() => {
    const c = document.querySelector('canvas')
    return c && getComputedStyle(c).pointerEvents !== 'none'
  }, undefined, { timeout: 35000 })
}
async function draw(page: Page, y: number) {
  await page.mouse.move(600, y)
  await page.mouse.down()
  await page.mouse.move(800, y, { steps: 12 })
  await page.mouse.up()
  await page.mouse.move(900, 600)
}

test('cold start, offline creation, draft recovery and reconnect', async ({ context, page }) => {
  test.setTimeout(200000)
  const errors: string[] = []
  context.on('page', p => p.on('pageerror', e => errors.push(e.message)))
  context.on('response', r => {
    if (r.status() === 403 && /thumbnail|snapshot/.test(r.url())) errors.push(new URL(r.url()).pathname)
  })
  await page.goto('/create')
  await page.waitForFunction(() => localStorage.getItem('grafetto.last-author'))
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  await page.close()
  const draft = await context.newPage()
  const id = await createRoom(draft, 'Offline sketch')
  await ready(draft)
  const ink = (p: Page) => p.screenshot({ clip: { x: 610, y: 380, width: 175, height: 40 } })
  const blank = await ink(draft)
  await draw(draft, 400)
  await expect.poll(() => pending(draft)).toHaveLength(1)
  await expect(offlineNotice(draft)).toHaveCount(0)
  const drawn = await ink(draft)
  expect(drawn.equals(blank)).toBe(false)
  const first = (await pending(draft) as { op: { id: string } }[])[0].op.id
  await expect.poll(() => draft.evaluate(async board =>
    !!await caches.match('/__board-preview/' + board + '/local'), id)).toBe(true)
  await draft.close()
  const restored = await context.newPage()
  await restored.goto('/create')
  const summary = restored.locator('details summary').first()
  await summary.focus()
  await expect(summary).toBeFocused()
  await summary.press('Enter')
  const saved = restored.getByRole('button', { name: 'Offline sketch' })
  await expect(saved.locator('img')).toBeVisible()
  await saved.click()
  await ready(restored)
  await expect.poll(async () => (await ink(restored)).equals(drawn)).toBe(true)
  await draw(restored, 450)
  await expect.poll(() => pending(restored)).toHaveLength(2)
  await expect(offlineNotice(restored)).toHaveCount(0)
  const second = (await pending(restored) as { op: { id: string } }[]).find(e => e.op.id !== first)!.op.id
  await context.setOffline(false)
  await expect.poll(() => pending(restored), { timeout: 35000 }).toHaveLength(0)
  await expect.poll(() => confirmed(restored)).toHaveLength(2)
  await context.setOffline(true)
  await restored.close()
  const existing = await context.newPage()
  await existing.goto('/room/' + id)
  await ready(existing)
  await expect.poll(async () => (await ink(existing)).equals(drawn)).toBe(true)
  await draw(existing, 500)
  await expect.poll(() => pending(existing)).toHaveLength(1)
  await context.setOffline(false)
  await expect.poll(() => confirmed(existing), { timeout: 35000 }).toHaveLength(3)
  await expect.poll(() => pending(existing)).toHaveLength(0)
  const response = await context.request.get('/api/rooms/' + id + '/operations?beforeSeq=4&limit=10')
  expect(response.ok()).toBe(true)
  const ops = await response.json() as { id: string; seq: number }[]
  expect(ops.map(op => op.seq).sort()).toEqual([1, 2, 3])
  expect(ops.sort((a,b) => a.seq - b.seq).slice(0, 2).map(o => o.id)).toEqual([first, second])
  expect(errors).toEqual([])
  expect(new Set(ops.map(op => op.id)).size).toBe(3)
})

test('all four papers accept offline strokes after one visit and a missing texture is restored', async ({ context, page }) => {
  test.setTimeout(200000)
  await page.goto('/create')
  await page.waitForFunction(() => localStorage.getItem('grafetto.last-author'))
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  const textures = () => page.evaluate(async () => {
    const cache = await caches.open('paper-textures')
    return (await cache.keys()).map(key => new URL(key.url).pathname.split('/').pop()!.split('.')[0]).sort()
  })
  const all = ['coarse', 'fine', 'medium']
  await expect.poll(textures).toEqual(all)
  await context.setOffline(true)
  await page.evaluate(async () => {
    const cache = await caches.open('paper-textures')
    await cache.delete((await cache.keys()).find(key => key.url.includes('/medium.'))!)
  })
  await expect.poll(textures).toEqual(['coarse', 'fine'])
  await context.setOffline(false)
  await expect.poll(textures).toEqual(all)
  await context.setOffline(true)
  await page.close()
  for (const [index, kind] of ['coarse', 'medium', 'fine', 'flat'].entries()) {
    const draft = await context.newPage()
    await draft.goto('/create')
    await expect(draft.getByRole('tab', { name: 'Access' })).toBeDisabled()
    const cards = draft.locator('button[aria-pressed]:has(canvas)')
    await expect(cards).toHaveCount(4)
    await cards.nth(index).click()
    await expect(cards.nth(index)).toHaveAttribute('aria-pressed', 'true')
    await draft.locator('form input[type="text"]').first().fill(kind)
    await draft.locator('form button[type="submit"]').click()
    await draft.waitForURL(/\/room\/[^/]+$/)
    await ready(draft)
    const boards = await records(draft, 'grafetto-local-boards', 'boards') as { room: { name: string; paper: string } }[]
    expect(boards.find(b => b.room.name === kind)?.room.paper).toBe(kind)
    await draw(draft, 400)
    await expect.poll(() => pending(draft)).toHaveLength(index + 1)
    await draft.close()
  }
})

test('quota evicts only synchronized inactive copies and pauses until the failed stroke is safe', async ({ context, page }) => {
  test.setTimeout(150000)
  await page.goto('/create')
  await page.waitForFunction(() => localStorage.getItem('grafetto.last-author'))
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  await createRoom(page, 'Quota sketch')
  await ready(page)
  await draw(page, 400)
  await expect.poll(() => pending(page)).toHaveLength(1)
  await page.evaluate(async () => {
    const open = (name: string) => new Promise<IDBDatabase>(resolve => {
      const req = indexedDB.open(name)
      req.onsuccess = () => resolve(req.result)
    })
    const author = localStorage.getItem('grafetto.last-author')!
    const db = await open('grafetto-local-boards')
    const tx = db.transaction(['boards', 'operations'], 'readwrite')
    const get = tx.objectStore('boards').getAll()
    get.onsuccess = () => {
      for (const [visited, id] of ['draft', 'pending', 'active', 'old', 'new'].entries()) {
        const board = get.result[0]
        tx.objectStore('boards').put({ ...board, id, visited, head: 1, draft: id === 'draft' ? board.draft : undefined })
        tx.objectStore('operations').put({ seq: 1, id }, [author, id, 1])
      }
    }
    await new Promise<void>(resolve => { tx.oncomplete = () => resolve() })
    const queue = await open('pencil-outbox')
    const writes = queue.transaction('pending-operations', 'readwrite')
    writes.objectStore('pending-operations').put({ roomId: 'pending', op: { id: 'keep', userId: author } })
    await new Promise<void>(resolve => { writes.oncomplete = () => resolve() })
    await new Promise<void>(resolve => {
      void navigator.locks.request('grafetto-board:active', { mode: 'shared' }, () => {
        resolve()
        return new Promise<void>(() => {})
      })
    })
    const put = IDBObjectStore.prototype.put
    sessionStorage.setItem('failWrites', 'once')
    IDBObjectStore.prototype.put = function (...args) {
      const fail = sessionStorage.getItem('failWrites')
      if (this.name === 'pending-operations' && fail) {
        if (fail === 'once') sessionStorage.removeItem('failWrites')
        throw new DOMException('Full', 'QuotaExceededError')
      }
      return put.apply(this, args)
    }
  })
  const evicted = async () => (await records(page, 'grafetto-local-boards', 'boards') as { id: string; evicted?: boolean }[])
    .filter(b => b.evicted).map(b => b.id).sort()
  await draw(page, 430)
  await expect.poll(evicted).toEqual(['old'])
  await expect.poll(() => pending(page)).toHaveLength(3)
  await page.evaluate(() => sessionStorage.setItem('failWrites', 'always'))
  await draw(page, 460)
  const warning = page.getByText(/Drawing paused|Рисование приостановлено/)
  await expect(warning).toBeVisible()
  expect(await evicted()).toEqual(['new', 'old'])
  await draw(page, 490)
  await page.evaluate(() => { sessionStorage.removeItem('failWrites'); window.dispatchEvent(new Event('focus')) })
  await expect(warning).toBeHidden()
  await expect.poll(() => pending(page)).toHaveLength(4)
  await draw(page, 520)
  await expect.poll(() => pending(page)).toHaveLength(5)
})

test('a server snapshot survives cold offline launch with a new pending stroke', async ({ context, page }) => {
  test.setTimeout(300000)
  const id = await createRoom(page, 'Snapshot sketch')
  await ready(page)
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  for (let i = 0; i < 100; i++) {
    const x = 420 + Math.floor(i / 20) * 70
    const y = 250 + (i % 20) * 12
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 45, y)
    await page.mouse.up()
  }
  await page.mouse.move(900, 600)
  await expect.poll(async () => (await page.request.get('/api/rooms/' + id + '/snapshots/index')).status(),
    { timeout: 90000 }).toBe(200)
  await page.close()
  const online = await context.newPage()
  await online.goto('/room/' + id)
  await ready(online)
  await expect.poll(async () => (await records(online, 'grafetto-local-boards', 'boards') as { snapshotReady?: boolean }[])
    .some(b => b.snapshotReady), { timeout: 20000 }).toBe(true)
  const ink = (p: Page) => p.screenshot({ clip: { x: 410, y: 240, width: 380, height: 310 } })
  await context.setOffline(true)
  const base = await ink(online)
  await draw(online, 520)
  await expect.poll(() => pending(online)).toHaveLength(1)
  const last = await ink(online)
  expect(last.equals(base)).toBe(false)
  await online.close()
  const offline = await context.newPage()
  await offline.goto('/room/' + id)
  await ready(offline)
  await expect.poll(async () => (await ink(offline)).equals(last)).toBe(true)
})

test('offline project list distinguishes unavailable projects and opens a local draft', async ({ context, page }, testInfo) => {
  test.setTimeout(120000)
  await page.goto('/create')
  await page.waitForFunction(() => localStorage.getItem('grafetto.last-author'))
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    localStorage.setItem('grafetto.offline.lessons.v1:' + localStorage.getItem('grafetto.last-author'),
      JSON.stringify({ rooms: [{ id: 'remote', name: 'Cloud only', createdAt: new Date().toISOString() }] }))
  })
  await context.setOffline(true)
  const board = await createRoom(page, 'My local draft')
  await ready(page)
  const preview = () => page.evaluate(async id => {
    const saved = await caches.match('/__board-preview/' + id + '/local')
    return saved ? Array.from(new Uint8Array(await saved.arrayBuffer())) : []
  }, board)
  await draw(page, 400)
  await expect.poll(() => pending(page)).toHaveLength(1)
  await expect.poll(async () => (await preview()).length).toBeGreaterThan(100)
  const firstPreview = await preview()
  await draw(page, 480)
  await expect.poll(() => pending(page)).toHaveLength(2)
  await expect.poll(async () => (await preview()).join(',') !== firstPreview.join(',')).toBe(true)
  await page.close()
  const list = await context.newPage()
  await list.goto('/')
  const link = list.getByRole('link', { name: /My local draft/ })
  await expect(link).toBeVisible()
  await expect.poll(() => link.locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await expect(list.getByText('Cloud only').locator('..').locator('..')).toHaveAttribute('aria-disabled', 'true')
  await expect(list.getByText(/Unavailable without internet|Недоступно без интернета/)).toBeVisible()
  await expect(list.getByRole('searchbox')).toBeDisabled()
  await expect(list.getByRole('button', { name: /New folder|Новая папка/ })).toBeDisabled()
  for (const width of [1280, 360]) {
    await list.setViewportSize({ width, height: 800 })
    await link.focus()
    await expect(link).toBeFocused()
    expect(await list.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await list.screenshot({ path: testInfo.outputPath('list-' + width + '.png') })
  }
  await link.press('Enter')
  await expect(list.getByRole('button', { name: 'My local draft' })).toBeDisabled()
  await list.getByRole('button', { name: 'Menu', exact: true }).click()
  for (const name of ['Invite', 'Share for review', 'Feedback']) {
    await expect(list.getByRole('menuitem', { name, exact: true })).toBeDisabled()
  }
  await expect(list.getByRole('menuitem', { name: 'Export', exact: true })).toBeEnabled()
})

test('offline Undo survives reload and Redo is published with the draft', async ({ page, context }) => {
  await page.goto('/create')
  await page.waitForFunction(() => localStorage.getItem('grafetto.last-author'))
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  const id = await createRoom(page, 'Offline history')
  await ready(page)
  const pixels = () => page.screenshot({ clip: { x: 610, y: 380, width: 175, height: 40 } })
  const blank = await pixels()
  await draw(page, 400)
  await expect.poll(() => pending(page)).toHaveLength(1)
  const ink = await pixels()
  expect(ink.equals(blank)).toBe(false)
  await page.keyboard.press('Control+z')
  await expect.poll(() => pending(page)).toHaveLength(2)
  await expect(offlineNotice(page)).toHaveCount(0)
  await page.reload()
  await ready(page)
  await expect.poll(async () => (await pixels()).equals(blank)).toBe(true)
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(() => pending(page)).toHaveLength(3)
  await expect.poll(async () => (await pixels()).equals(ink)).toBe(true)
  await context.setOffline(false)
  await expect.poll(() => pending(page), { timeout: 35000 }).toHaveLength(0)
  const response = await context.request.get('/api/rooms/' + id + '/operations?beforeSeq=20&limit=18')
  const log = await response.json() as { type: string; seq: number }[]
  expect(log.sort((a, b) => a.seq - b.seq).map(op => op.type)).toEqual(['stroke', 'operation_undo', 'operation_redo'])
})

test('two offline layers survive restart and an interrupted reconnect without duplicates', async ({ context, page, browser }) => {
  test.setTimeout(300_000)
  await page.goto('/create')
  await page.waitForFunction(() => localStorage.getItem('grafetto.last-author'))
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  await page.close()
  const draft = await context.newPage()
  const id = await createRoom(draft, 'Offline layers')
  await ready(draft)
  await draw(draft, 400)
  await draft.getByRole('button', { name: 'Add layer', exact: true }).click()
  await draw(draft, 460)
  await expect.poll(() => pending(draft)).toHaveLength(3)
  const ink = (p: Page) => p.screenshot({ clip: { x: 610, y: 380, width: 175, height: 100 } })
  const before = await ink(draft)
  await draft.close()
  const restored = await context.newPage()
  await restored.goto('/room/' + id)
  await ready(restored)
  await expect.poll(async () => (await ink(restored)).equals(before)).toBe(true)
  await draw(restored, 430)
  await expect.poll(() => pending(restored)).toHaveLength(4)
  const ids = (await pending(restored) as { op: { id: string } }[]).map(e => e.op.id).sort()
  const after = await ink(restored)
  // Send the frame to the actual server, then lose the acknowledgement.
  // Merely polling the queue can let every operation finish before going offline.
  await restored.evaluate(() => {
    const original = WebSocket.prototype.send
    WebSocket.prototype.send = function (data) {
      original.call(this, data)
      if (typeof data !== 'string' || !data.includes('["operation",')) return
      WebSocket.prototype.send = original
      this.addEventListener('message', e => e.stopImmediatePropagation(), true)
      this.close()
      document.documentElement.dataset.interruptedUpload = 'yes'
    }
  })
  await context.setOffline(false)
  await restored.waitForFunction(() => document.documentElement.dataset.interruptedUpload === 'yes', null, { timeout: 50000 })
  await context.setOffline(true)
  expect((await pending(restored)).length).toBeGreaterThan(0)
  await context.setOffline(false)
  await expect.poll(() => pending(restored), { timeout: 50000 }).toHaveLength(0)
  const response = await context.request.get('/api/rooms/' + id + '/operations?beforeSeq=10&limit=10')
  expect(response.ok()).toBe(true)
  const ops = await response.json() as { id: string; type: string; layerId: string }[]
  expect(ops.map(o => o.id).sort()).toEqual(ids)
  expect(new Set(ops.filter(o => o.type === 'stroke').map(o => o.layerId)).size).toBe(2)
  const peer = await browser.newContext({ storageState: await context.storageState(), viewport: restored.viewportSize() })
  try {
    const other = await peer.newPage()
    await other.goto('/room/' + id)
    await ready(other)
    await expect.poll(async () => (await ink(other)).equals(after), { timeout: 25000 }).toBe(true)
  } finally { await peer.close() }
})

test('cold online draft publication keeps Undo before subsequent strokes', async ({ context, page }) => {
  test.setTimeout(150_000)
  await page.goto('/create')
  await page.waitForFunction(() => localStorage.getItem('grafetto.last-author'))
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  const id = await createRoom(page, 'Ordered draft')
  await ready(page)
  const pixels = () => page.screenshot({ clip: { x: 610, y: 380, width: 175, height: 110 } })
  const blank = await pixels()
  await draw(page, 400)
  await expect.poll(() => pending(page)).toHaveLength(1)
  await page.keyboard.press('Control+z')
  await expect.poll(() => pending(page)).toHaveLength(2)
  await expect.poll(async () => (await pixels()).equals(blank)).toBe(true)
  await draw(page, 440)
  await expect.poll(() => pending(page)).toHaveLength(3)
  const expected = await pixels()
  expect(expected.equals(blank)).toBe(false)
  await page.close()
  await context.setOffline(false)
  const restored = await context.newPage()
  await restored.goto('/room/' + id)
  await ready(restored)
  await expect.poll(() => pending(restored), { timeout: 35000 }).toHaveLength(0)
  const response = await context.request.get('/api/rooms/' + id + '/operations?beforeSeq=20&limit=18')
  expect(response.ok()).toBe(true)
  const log = await response.json() as { type: string; seq: number }[]
  expect(log.sort((a, b) => a.seq - b.seq).map(op => op.type)).toEqual(['stroke', 'operation_undo', 'stroke'])
  await restored.reload()
  await ready(restored)
  await expect.poll(async () => (await restored.screenshot({
    clip: { x: 610, y: 380, width: 175, height: 110 },
  })).equals(expected)).toBe(true)
})

test('offline notice can be dismissed across strokes and reconnects in the tab', async ({ context, page }, info) => {
  test.setTimeout(180_000)
  const transport = await interruptTransport(page)
  await createRoom(page)
  await ready(page)
  const header = page.getByRole('banner').getByRole('status')
  const notice = offlineNotice(page)
  const disconnect = async () => {
    await context.setOffline(true)
    await transport.cut()
    await expect(header.filter({ hasText: 'No connection' })).toBeVisible()
  }
  await disconnect()
  await expect(notice).toBeVisible()
  await draw(page, 400)
  await expect(notice).toContainText('1 change')
  const dismiss = notice.getByRole('button', { name: 'Dismiss' })
  for (const width of [1400, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await notice.getByRole('button').first().focus()
    await page.keyboard.press('Tab')
    await expect(dismiss).toBeFocused()
    await expect(dismiss).toHaveCSS('outline-style', 'solid')
    await expect(notice).toBeInViewport({ ratio: 1 })
    await notice.screenshot({ path: info.outputPath('notice-' + width + '.png') })
  }
  await dismiss.click()
  await expect(notice).toHaveCount(0)
  await page.setViewportSize({ width: 1400, height: 900 })
  if (await page.getByRole('button', { name: 'Hand', exact: true, pressed: true }).count()) {
    await page.getByRole('button', { name: 'Drawing tool', exact: true }).first().click()
  }
  await draw(page, 450)
  await expect.poll(() => pending(page)).toHaveLength(2)
  await expect(notice).toHaveCount(0)
  transport.restore()
  await context.setOffline(false)
  await expect.poll(() => pending(page), { timeout: 35000 }).toHaveLength(0)
  await page.reload()
  await ready(page)
  await expect(header.filter({ hasText: 'Saved' })).toBeVisible()
  await expect.poll(() => confirmed(page), { timeout: 35000 }).toHaveLength(2)
  await disconnect()
  await expect(notice).toHaveCount(0)
})

test('room list retains a loaded remote picture offline without HTTP cache', async ({ context, page }) => {
  const me = await (await page.request.get('/api/me')).json()
  await page.route('**/api/me', route => route.fulfill({ json: { ...me, email: 'preview@example.test' } }))
  const room = {
    id: 'preview-project', activeBoardId: 'other-board', name: 'Cloud picture', ownerId: me.userId,
    paper: 'fine', infinite: false, canvasWidth: 800, canvasHeight: 600, hasPassword: false,
    accessMode: 'anyone_with_link', createdAt: new Date().toISOString(),
  }
  await page.route('**/api/rooms', route => route.fulfill({ json: { folders: [], rooms: [room] } }))
  await page.route('**/api/rooms/other-board/thumbnail*', route => route.fulfill({
    contentType: 'image/svg+xml', headers: { 'cache-control': 'no-store' },
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="red"/></svg>',
  }))
  await page.goto('/my-lessons')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  const picture = page.getByRole('link', { name: /Cloud picture/ }).locator('img')
  await expect.poll(() => picture.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(160)
  await expect.poll(() => page.evaluate(async () =>
    !!await caches.match('/__board-preview/other-board/server'))).toBe(true)
  await page.close()
  await context.setOffline(true)
  const offline = await context.newPage()
  await offline.goto('/my-lessons')
  const card = offline.getByText('Cloud picture').locator('..').locator('..')
  await expect(card).toHaveAttribute('aria-disabled', 'true')
  await expect.poll(() => card.locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(160)
  await expect(card.locator('img')).toHaveAttribute('src', /^blob:/)
})

test('offline layer deletion survives restart and publication after painting', async ({ context, page }) => {
  test.setTimeout(240_000)
  await page.goto('/create')
  await page.waitForFunction(() => localStorage.getItem('grafetto.last-author'))
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await context.setOffline(true)
  const id = await createRoom(page, 'Layer edits')
  await ready(page)
  const pixels = (p: Page) => p.screenshot({ clip: { x: 610, y: 380, width: 175, height: 110 } })
  await draw(page, 400)
  const kept = await pixels(page)
  await page.getByRole('button', { name: 'Add layer', exact: true }).click()
  await draw(page, 460)
  await expect.poll(() => pending(page)).toHaveLength(3)
  expect((await pixels(page)).equals(kept)).toBe(false)
  await page.getByRole('button', { name: 'Delete layer', exact: true }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect.poll(() => pending(page)).toHaveLength(4)
  await expect.poll(async () => (await pixels(page)).equals(kept)).toBe(true)
  await page.reload()
  await ready(page)
  await expect.poll(async () => (await pixels(page)).equals(kept)).toBe(true)
  await context.setOffline(false)
  await expect.poll(() => pending(page), { timeout: 45000 }).toHaveLength(0)
  const log = await (await page.request.get('/api/rooms/' + id + '/operations?beforeSeq=20&limit=18')).json() as { type: string; seq: number }[]
  expect(log.sort((a, b) => a.seq - b.seq).map(op => op.type)).toEqual(['stroke', 'layer_add', 'stroke', 'layer_delete'])
  await page.reload()
  await ready(page)
  await expect.poll(async () => (await pixels(page)).equals(kept)).toBe(true)
})

test('offline layer conflict keeps the other device intact and offers a copy', async ({ context, page, browser }) => {
  test.setTimeout(300_000)
  const transport = await interruptTransport(page)
  const id = await createRoom(page)
  await ready(page)
  await page.getByRole('button', { name: 'Add layer', exact: true }).click()
  await draw(page, 400)
  await expect.poll(() => confirmed(page), { timeout: 35000 }).toHaveLength(2)
  const peer = await browser.newContext({ storageState: await context.storageState(), viewport: page.viewportSize() })
  const log = async (room: string) => {
    const response = await peer.request.get('/api/rooms/' + room + '/operations?beforeSeq=20&limit=18')
    expect(response.ok()).toBe(true)
    const ops = await response.json() as { type: string; seq: number; layerId: string }[]
    return ops.sort((a, b) => a.seq - b.seq)
  }
  try {
    await context.setOffline(true)
    await transport.cut()
    await expect(offlineNotice(page)).toBeVisible()
    await page.getByRole('button', { name: 'Delete layer', exact: true }).click()
    await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect.poll(() => pending(page)).toHaveLength(1)
    await draw(page, 470)
    await expect.poll(() => pending(page)).toHaveLength(2)
    const other = await peer.newPage()
    await other.goto('/room/' + id)
    await ready(other)
    const added = (await log(id))[0] as { name?: string }
    await other.getByText(added.name!, { exact: true }).first().click()
    await draw(other, 440)
    await expect.poll(async () => (await log(id)).length).toBe(3)
    const original = await log(id)
    expect(original[2].layerId).toBe(original[1].layerId)
    transport.restore()
    await context.setOffline(false)
    const fork = page.getByRole('button', { name: 'Open in a copy' })
    await expect(fork).toBeVisible({ timeout: 45000 })
    await fork.click()
    await page.waitForURL(url => url.pathname.startsWith('/room/') && url.pathname !== '/room/' + id)
    await ready(page)
    await expect.poll(() => pending(page), { timeout: 45000 }).toHaveLength(0)
    const copy = new URL(page.url()).pathname.split('/').pop()!
    expect((await log(copy)).map(op => op.type)).toEqual(['layer_add', 'stroke', 'layer_delete', 'stroke'])
    expect(await log(id)).toEqual(original)
  } finally { await peer.close() }
})

test('offline palette survives restart and publishes edits to a fresh client', async ({ context, page, browser }, info) => {
  test.setTimeout(240_000)
  await page.goto('/create')
  await page.waitForFunction(() => localStorage.getItem('grafetto.last-author'))
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  const credentials = await context.storageState()
  await context.setOffline(true)
  const id = await createRoom(page, 'Palette')
  const open = async (p: Page) => {
    await ready(p)
    await p.locator('button[aria-expanded][aria-label="Color"]').click()
    return p.getByRole('dialog', { name: 'Color' })
  }
  const picker = await open(page)
  const hex = picker.getByLabel('Hex color')
  await hex.fill('#336699')
  const add = picker.getByRole('button', { name: 'Add to palette' })
  await add.focus()
  await expect(add).toBeFocused()
  await add.press('Enter')
  const remove = picker.getByRole('button', { name: 'Remove from palette' })
  await expect(remove).toBeVisible()
  await picker.screenshot({ path: info.outputPath('palette.png') })
  await hex.fill('#390099')
  await remove.click()
  await expect(add).toBeVisible()
  await page.reload()
  await open(page)
  await hex.fill('#336699')
  await expect(remove).toBeVisible()
  await hex.fill('#390099')
  await expect(add).toBeVisible()
  await context.setOffline(false)
  await page.waitForFunction(() => Object.keys(localStorage).some(k => k.startsWith('grafetto.palette:') &&
    JSON.parse(localStorage.getItem(k)!).pending.length === 0), undefined, { timeout: 45000 })
  const peer = await browser.newContext({ storageState: credentials, viewport: { width: 768, height: 900 } })
  try {
    const other = await peer.newPage()
    await other.goto('/room/' + id)
    const online = await open(other)
    await online.getByLabel('Hex color').fill('#336699')
    await expect(online.getByRole('button', { name: 'Remove from palette' })).toBeVisible()
    await online.screenshot({ path: info.outputPath('palette-tablet.png') })
    await online.getByLabel('Hex color').fill('#390099')
    await expect(online.getByRole('button', { name: 'Add to palette' })).toBeVisible()
  } finally { await peer.close() }
})
