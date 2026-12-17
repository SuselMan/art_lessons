import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext } from '@playwright/test'
import { io, type Socket } from 'socket.io-client'

import { activeLayerId, createRoom, drawStroke, inkHashes, joinRoom, operations, waitForRoomReady } from '../support/room'

// Two actual renderers witness server fan-in. Raw socket authors exercise the
// authenticated server protocol; they do not emulate browser input or undo stacks.
for (const count of [10, 20]) {
  test(`server fan-in: ${count} socket authors and two browser witnesses converge through undo/redo`, { tag: '@two-browsers' }, async ({ page, browser, playwright }) => {
    test.setTimeout(600_000)
    const requests: APIRequestContext[] = []
    const sockets: Socket[] = []
    const peerContext = await browser.newContext({ viewport: { width: 1400, height: 900 } })
    try {
      const roomId = await createRoom(page, `QA server fan-in ${count}`)
      await waitForRoomReady(page)
      const layerId = await activeLayerId(page)
      const peer = await peerContext.newPage()
      await joinRoom(peer, roomId, 'Browser witness')
      const witnesses = [page, peer]
      const authors: Array<{ socket: Socket; userId: string; strokeId: string }> = []
      for (let i = 0; i < count; i++) {
        const request = await playwright.request.newContext({ baseURL: new URL(page.url()).origin })
        requests.push(request)
        expect((await request.get('/api/me')).ok()).toBe(true)
        const cookie = (await request.storageState()).cookies.map(c => `${c.name}=${c.value}`).join('; ')
        const socket = io(new URL(page.url()).origin, { transports: ['websocket'], extraHeaders: { Cookie: cookie }, forceNew: true, autoConnect: false })
        sockets.push(socket)
        await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); socket.connect() })
        const joined = await socket.timeout(10_000).emitWithAck('join_room', { roomId, name: `Socket author ${i + 1}` }) as { ok: boolean; userId: string }
        expect(joined.ok).toBe(true)
        authors.push({ socket, userId: joined.userId, strokeId: randomUUID() })
      }
      expect(new Set(authors.map(a => a.userId)).size).toBe(count)
      await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().participants.length), { timeout: 90_000 }).toBe(count + 2)
      // The two browsers draw and invoke their own real undo/redo too.
      for (const [i, p] of witnesses.entries()) {
        const box = (await p.locator('canvas').first().boundingBox())!
        await drawStroke(p, [[box.width / 2 - 60, box.height / 2 + i * 30], [box.width / 2 + 60, box.height / 2 + i * 30]], { size: 20 })
      }
      const expectedIds = new Set<string>()
      await Promise.all(authors.map(async (a, i) => {
        expectedIds.add(a.strokeId)
        const result = await a.socket.timeout(30_000).emitWithAck('operation', {
          id: a.strokeId, strokeId: a.strokeId, type: 'stroke', userId: a.userId, layerId, timestamp: Date.now(),
          tool: 'pencil', preset: 'HB', color: [0.14, 0.14, 0.17],
          dabs: Array.from({ length: 5 }, (_, n) => ({ x: 700 + n * 20, y: 700 + i * 25, pressure: 0.8, tiltX: 0, tiltY: 0, size: 20, aspectRatio: 1, angle: 0, opacity: 1, t: n * 20 })),
        }) as { ok: boolean }
        expect(result.ok).toBe(true)
      }))
      const converge = async (type: 'stroke' | 'operation_undo' | 'operation_redo', ids: Set<string>) => {
        for (const p of witnesses) await expect.poll(async () => {
          const log = await operations(p)
          return [...ids].every(id => log.some(op => op.type === type && op.id === id))
        }, { timeout: 120_000 }).toBe(true)
        const canonical = (await operations(page)).map(op => op.id)
        await expect.poll(async () => (await operations(peer)).map(op => op.id), { timeout: 120_000 }).toEqual(canonical)
        await expect.poll(async () => inkHashes(peer, layerId), { timeout: 120_000 }).toEqual(await inkHashes(page, layerId))
      }
      await converge('stroke', expectedIds)
      expect((await inkHashes(page, layerId)).length).toBeGreaterThan(0)
      for (const type of ['operation_undo', 'operation_redo'] as const) {
        const browserTargets = await Promise.all(witnesses.map(p => p.evaluate(kind => kind === 'operation_undo' ? window.__engine!.undo() : window.__engine!.redo(), type)))
        for (const target of browserTargets) expect(target).not.toBeNull()
        const ids = new Set<string>()
        await Promise.all(authors.map(async a => {
          const id = randomUUID(); ids.add(id)
          const result = await a.socket.timeout(30_000).emitWithAck('operation', { id, type, userId: a.userId, timestamp: Date.now(), targetOpId: a.strokeId }) as { ok: boolean }
          expect(result.ok).toBe(true)
        }))
        await converge(type, ids)
        for (const p of witnesses) await expect.poll(async () => (await operations(p)).filter(op => op.type === type).length, { timeout: 120_000 }).toBe(count + 2)
        if (type === 'operation_undo') expect(await inkHashes(page, layerId)).toEqual([])
        else expect((await inkHashes(page, layerId)).length).toBeGreaterThan(0)
      }
    } finally {
      for (const socket of sockets) socket.close()
      for (const request of requests) await request.dispose()
      await peerContext.close()
    }
  })
}
