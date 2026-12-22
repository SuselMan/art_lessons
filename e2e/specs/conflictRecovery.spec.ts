import { expect, test, type Page } from '@playwright/test'
import { interruptTransport } from '../support/network'
import { slow } from '../support/pace'
import { createRoom, drawStroke, joinRoom, operations, waitForOperations, waitForRoomReady } from '../support/room'

async function pixels(page: Page) {
  return page.evaluate(async () => {
    const png = await window.__engine!.exportPNG(true)
    if (!png) throw new Error('No canvas export')
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await png.arrayBuffer())))
  })
}

const strokes = async (page: Page) => (await operations(page)).filter(op => op.type === 'stroke')

for (const long of [false, true]) {
  test(long ? 'long outage offers an isolated copy' : 'short outage merges both artists once',
    { tag: '@two-browsers' }, async ({ page, context, browser }) => {
      test.setTimeout(slow(180_000))
      const transport = await interruptTransport(page)
      const room = await createRoom(page)
      await waitForRoomReady(page)
      const other = await browser.newContext()
      try {
        const peer = await other.newPage()
        const fork = '/api/rooms/' + room + '/fork'
        if (long) {
          await peer.request.get('/api/me')
          expect((await peer.request.post(fork, { data: { scope: 'board', throughSeq: 0 } })).status()).toBe(403)
          expect((await page.request.post(fork, { data: { scope: 'board', throughSeq: 9999 } })).status()).toBe(409)
        }
        await joinRoom(peer, room)
        await drawStroke(page, [[320, 220], [540, 220]])
        await waitForOperations(peer, 'stroke', 1)
        await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
        await context.setOffline(true)
        await transport.cut()
        await expect(page.getByRole('banner').getByRole('status').filter({ hasText: 'No connection' })).toBeVisible()
        const cut = Date.now()
        await drawStroke(page, [[320, 320], [540, 320]])
        await waitForOperations(page, 'stroke', 2)
        const mine = await pixels(page)
        await drawStroke(peer, [[320, 420], [540, 420]])
        await waitForOperations(peer, 'stroke', 2)
        await expect(peer.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
        const theirs = await pixels(peer)
        expect(mine).not.toEqual(theirs)
        if (long) await page.waitForTimeout(Math.max(0, cut + 61000 - Date.now()))
        transport.restore()
        await context.setOffline(false)
        const copy = page.getByRole('button', { name: 'Open in a copy' })
        if (long) {
          await expect(copy).toBeVisible({ timeout: slow(45_000) })
          await copy.click()
          await page.waitForURL(url => url.pathname.startsWith('/room/') && url.pathname !== '/room/' + room)
          await waitForRoomReady(page)
          await waitForOperations(page, 'stroke', 2)
          await expect.poll(() => pixels(page)).toEqual(mine)
          await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
          await page.reload()
          await waitForRoomReady(page)
          await waitForOperations(page, 'stroke', 2)
          expect(await strokes(page)).toHaveLength(2)
          expect(await pixels(page)).toEqual(mine)
          expect(await strokes(peer)).toHaveLength(2)
          expect(await pixels(peer)).toEqual(theirs)
        } else {
          await expect.poll(async () => (await strokes(peer)).length, { timeout: slow(45_000) }).toBe(3)
          await expect.poll(async () => (await strokes(page)).map(op => op.id)).toEqual((await strokes(peer)).map(op => op.id))
          await expect.poll(() => pixels(page)).toEqual(await pixels(peer))
          await expect(copy).toHaveCount(0)
        }
      } finally { await other.close() }
    })
}
