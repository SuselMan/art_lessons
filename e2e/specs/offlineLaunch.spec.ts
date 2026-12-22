import { test, expect, type Page } from '@playwright/test'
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
  const drawn = await ink(draft)
  expect(drawn.equals(blank)).toBe(false)
  const first = (await pending(draft) as { op: { id: string } }[])[0].op.id
  await draft.close()
  const restored = await context.newPage()
  await restored.goto('/')
  const summary = restored.locator('details summary').first()
  await summary.focus()
  await expect(summary).toBeFocused()
  await summary.press('Enter')
  await restored.getByRole('button', { name: 'Offline sketch' }).click()
  await ready(restored)
  await expect.poll(async () => (await ink(restored)).equals(drawn)).toBe(true)
  await draw(restored, 450)
  await expect.poll(() => pending(restored)).toHaveLength(2)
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
