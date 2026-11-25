import { expect, test, type Page } from '@playwright/test'
import { io, type Socket } from 'socket.io-client'
import { randomUUID } from 'node:crypto'

import { activeLayerId, createRoom, drawStroke, joinRoom, waitForOperations, waitForRoomReady } from '../support/room'

async function instrumentSettle(page: Page) {
  await page.evaluate(() => {
    const e = window.__engine as unknown as { _settleQueue: { advance(): void; current: { next: number; ops: unknown[] } | null } }
    const queue = e._settleQueue
    const advance = queue.advance
    const ownAdvance = Object.getOwnPropertyDescriptor(queue, 'advance')
    const probe = {
      rafCount: 0, rafLast: 0, rafMaxGapMs: 0, rafId: 0,
      steps: [] as Array<{ at: number; durationMs: number; next: number | null; total: number | null }>,
      stop: () => {},
    }
    const frame = () => {
      const now = performance.now()
      if (probe.rafLast) probe.rafMaxGapMs = Math.max(probe.rafMaxGapMs, now - probe.rafLast)
      probe.rafLast = now
      probe.rafCount++
      probe.rafId = requestAnimationFrame(frame)
    }
    queue.advance = function () {
      const at = performance.now()
      const job = queue.current
      const next = job?.next ?? null
      const total = job?.ops.length ?? null
      try { return advance.call(queue) } finally {
        // Bounded history avoids turning diagnostics into an unbounded workload.
        probe.steps.push({ at, durationMs: performance.now() - at, next, total })
        if (probe.steps.length > 512) probe.steps.shift()
      }
    }
    probe.stop = () => {
      cancelAnimationFrame(probe.rafId)
      if (ownAdvance) Object.defineProperty(queue, 'advance', ownAdvance)
      else delete (queue as { advance?: () => void }).advance
    }
    Object.assign(window, { __qaSettleTiming: probe })
    probe.rafId = requestAnimationFrame(frame)
  })
}

async function startBaseline(page: Page) {
  await page.evaluate(() => {
    const e = window.__engine as unknown as { gl: WebGLRenderingContext }
    const ext = e.gl.getExtension('WEBGL_debug_renderer_info')
    const baseline = {
      startedAt: performance.now(), visibility: document.visibilityState,
      renderer: ext ? e.gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : e.gl.getParameter(e.gl.RENDERER),
      vendor: ext ? e.gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : e.gl.getParameter(e.gl.VENDOR),
      heartbeats: [] as number[], timer: 0,
    }
    baseline.timer = window.setInterval(() => baseline.heartbeats.push(performance.now()), 1000)
    Object.assign(window, { __qaBaseline: baseline })
  })
}

async function saveBaseline(pages: Page[]) {
  const observations = await Promise.all(pages.map(p => p.evaluate(() => {
    const w = window as unknown as {
      __qaBaseline?: { startedAt: number; visibility: string; renderer: string; vendor: string; heartbeats: number[]; timer: number }
      __qaSettleTiming?: { rafCount: number; rafLast: number; rafMaxGapMs: number }
    }
    const baseline = w.__qaBaseline
    if (!baseline) return null
    clearInterval(baseline.timer)
    return { ...baseline, capturedAt: performance.now(), visibilityAtCapture: document.visibilityState, raf: w.__qaSettleTiming }
  }).catch(error => ({ error: String(error) }))))
  await test.info().attach('rebuild-spill idle baseline', {
    body: JSON.stringify(observations, null, 2), contentType: 'application/json',
  })
}

async function settled(page: Page) {
  // Preserve the settling assertion, but capture which owner is stuck. A
  // boolean alone cannot distinguish a live GPU settle from a rebuild or a
  // queued operation, and both participants may be blocked independently.
  let first: unknown
  let last: unknown
  const samples: unknown[] = []
  let polls = 0
  try {
    await expect.poll(async () => {
      const state = await page.evaluate(() => {
        const e = window.__engine as unknown as {
          _rebuildJobs: Map<string, unknown>
          _settle: { next: number; ops: unknown[]; raf: number } | null
          _opQueue: Array<{ op: { type: string; tool?: string; strokeId?: string } }>
          _strokeLayerId: string | null
          _opDrainRaf: number
          _wcAsyncFinish: boolean
          _wcCanonical: { pending: boolean; queuedRequestCount: number; frame: number }
          _wcAsyncError: unknown
          _destroyed: boolean
          _unsettledLayers: Set<string>
          _contextLost: boolean
          gl: WebGLRenderingContext
        }
        return {
          at: performance.now(), rebuildLayers: [...e._rebuildJobs.keys()],
          settle: e._settle ? { next: e._settle.next, total: e._settle.ops.length, raf: e._settle.raf } : null,
          queued: e._opQueue.map(({ op }) => ({ type: op.type, tool: op.tool, strokeId: op.strokeId })),
          strokeLayerId: e._strokeLayerId, opDrainRaf: e._opDrainRaf,
          asyncFinish: e._wcAsyncFinish, canonicalPending: e._wcCanonical.pending,
          canonicalCount: e._wcCanonical.queuedRequestCount, canonicalFrame: e._wcCanonical.frame,
          asyncError: e._wcAsyncError ? String(e._wcAsyncError) : null, destroyed: e._destroyed,
          unsettledLayers: [...e._unsettledLayers], visibility: document.visibilityState,
          contextLost: e._contextLost || e.gl.isContextLost(),
          timing: (window as unknown as { __qaSettleTiming?: unknown }).__qaSettleTiming ?? null,
        }
      })
      first ??= state
      last = state
      if (polls++ % 10 === 0 && samples.length < 16) samples.push(state)
      return state.rebuildLayers.length === 0 && !state.settle && state.queued.length === 0
    }, { timeout: 90_000 }).toBe(true)
  } catch (error) {
    await test.info().attach('rebuild-spill settle state', {
      body: JSON.stringify({ first, samples, last }, null, 2), contentType: 'application/json',
    })
    throw error
  }
}

async function hashes(page: Page, layerId: string) {
  return page.evaluate(async id => {
    const e = window.__engine as unknown as { _layers: Map<string, { allResident(): Array<{ originX: number; originY: number; buffer: { readPixels(): Uint8Array } }> }> }
    const out: Array<{ x: number; y: number; hash: string }> = []
    for (const t of e._layers.get(id)!.allResident()) {
      const pixels = t.buffer.readPixels()
      if (!pixels.some((v, i) => i % 4 === 3 && v > 0)) continue
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(pixels)))
      out.push({ x: t.originX, y: t.originY, hash: [...digest].map(v => v.toString(16).padStart(2, '0')).join('') })
    }
    return out.sort((a, b) => a.y - b.y || a.x - b.x)
  }, layerId)
}

test('five watercolor authors survive undo, late continuation, redo and fresh replay without finished-wash spills', { tag: '@two-browsers' }, async ({ page, browser, playwright }) => {
  const idleBaseline = process.env.E2E_REBUILD_IDLE_BASELINE === '1'
  test.setTimeout(idleBaseline ? 270_000 : 180_000)
  const sockets: Socket[] = []
  const requests = []
  const contexts = []
  let baselinePages: Page[] = []
  let baselineSaved = false
  try {
    const roomId = await createRoom(page, 'QA five watercolor cache histories')
    await waitForRoomReady(page)
    const layerId = await activeLayerId(page)
    const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1400, height: 900 } })
    contexts.push(context)
    const peer = await context.newPage()
    await joinRoom(peer, roomId, 'Raster witness')
    await Promise.all([page, peer].map(instrumentSettle))
    if (idleBaseline) {
      baselinePages = [page, peer]
      await Promise.all(baselinePages.map(startBaseline))
      await new Promise(resolve => setTimeout(resolve, 90_000))
      await saveBaseline(baselinePages)
      baselineSaved = true
    }
    const box = (await page.locator('canvas').first().boundingBox())!
    await drawStroke(page, [[box.width / 2 - 80, box.height / 2], [box.width / 2 + 80, box.height / 2]], { size: 30 })
    await Promise.all([page, peer].map(p => waitForOperations(p, 'stroke')))
    const donors: Array<{ socket: Socket; userId: string; washId: string }> = []
    for (let i = 0; i < 5; i++) {
      const request = await playwright.request.newContext({ baseURL: new URL(page.url()).origin, ignoreHTTPSErrors: true })
      requests.push(request)
      expect((await request.get('/api/me')).ok()).toBe(true)
      const cookie = (await request.storageState()).cookies.map(c => `${c.name}=${c.value}`).join('; ')
      const socket = io(new URL(page.url()).origin, { transports: ['websocket'], rejectUnauthorized: false, extraHeaders: { Cookie: cookie }, forceNew: true, autoConnect: false })
      sockets.push(socket)
      await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); socket.connect() })
      const joined = await socket.timeout(10_000).emitWithAck('join_room', { roomId, name: `Watercolor author ${i + 1}` }) as { ok: boolean; userId: string }
      expect(joined.ok).toBe(true)
      donors.push({ socket, userId: joined.userId, washId: randomUUID() })
    }
    await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().participants.length)).toBe(7)
    const paint = async (i: number, y: number) => {
      const donor = donors[i], id = randomUUID()
      const ack = await donor.socket.timeout(10_000).emitWithAck('operation', {
        id, type: 'stroke', strokeId: id, washId: donor.washId, userId: donor.userId, layerId, timestamp: Date.now(),
        tool: 'watercolor', preset: 'normal:55:60:PB29:round', color: [0.1 + i * 0.1, 0.2, 0.5],
        dabs: Array.from({ length: 8 }, (_, n) => ({ x: 780 + i * 10 + n * 16, y: y + n * 4, pressure: 0.8, tiltX: 0, tiltY: 0, size: 40, aspectRatio: 1, angle: 0, opacity: 0.5, t: n * 20 })),
      }) as { ok: boolean }
      expect(ack.ok).toBe(true)
    }
    await Promise.all(donors.map((_, i) => paint(i, 1100 + i * 30)))
    await Promise.all([page, peer].map(p => waitForOperations(p, 'stroke', 6)))
    await Promise.all([page, peer].map(settled))
    const firstWash = await page.evaluate(() => window.__engine!.getOperations().find(o => o.type === 'stroke' && o.tool === 'watercolor')!)
    if (firstWash.type !== 'stroke') throw new Error('missing watercolor')
    const firstDonor = donors.findIndex(d => d.washId === firstWash.washId)
    expect(firstDonor).toBeGreaterThanOrEqual(0)
    for (const p of [page, peer]) await p.evaluate(() => {
      const e = window.__engine as unknown as { gl: WebGLRenderingContext; _inJobStep: boolean }
      const read = e.gl.readPixels.bind(e.gl)
      const probe = { readsInRebuild: 0 }
      Object.assign(window, { __qaSpill: probe })
      e.gl.readPixels = (...args: Parameters<WebGLRenderingContext['readPixels']>) => { if (e._inJobStep) probe.readsInRebuild++; return read(...args) }
    })
    // Hold one renderer after the first wash has been retired, then deliver
    // its continuation through the real server while that rebuild is live.
    await page.evaluate(washId => {
      const e = window.__engine as unknown as {
        _stepRebuildJob(job: { timer: ReturnType<typeof setTimeout> }): void;
        _swapRebuiltLayer(job: { timer: ReturnType<typeof setTimeout> }): void;
        _lostWashes: Map<string, unknown>; _rebuildJobs: Map<string, unknown>;
      }
      const swap = e._swapRebuiltLayer.bind(e)
      const gate = { held: false, released: false }
      Object.assign(window, { __qaRebuildGate: gate })
      e._swapRebuiltLayer = job => {
        if (!gate.released) {
          if (!e._lostWashes.has(washId)) throw new Error('fixture did not retire the first wash')
          gate.held = true
          job.timer = setTimeout(() => e._stepRebuildJob(job), 16)
          return
        }
        swap(job)
      }
    }, donors[firstDonor].washId)
    const undo = await page.evaluate(() => {
      const e = window.__engine! as typeof window.__engine & { _rebuildJobs: Map<string, unknown> }
      const target = e!.undo()
      return { type: target?.type, jobs: e!._rebuildJobs.size }
    })
    expect(undo.type).toBe('stroke')
    expect(undo.jobs).toBeGreaterThan(0)
    await Promise.all([page, peer].map(p => waitForOperations(p, 'operation_undo')))
    await expect.poll(() => page.evaluate(() => (window as unknown as { __qaRebuildGate: { held: boolean } }).__qaRebuildGate.held), { timeout: 30_000 }).toBe(true)
    await paint(firstDonor, 1350)
    await Promise.all([page, peer].map(p => waitForOperations(p, 'stroke', 6)))
    await page.evaluate(() => { (window as unknown as { __qaRebuildGate: { released: boolean } }).__qaRebuildGate.released = true })
    await Promise.all([page, peer].map(settled))
    for (const p of [page, peer]) expect(await p.evaluate(() => (window as unknown as { __qaSpill: { readsInRebuild: number } }).__qaSpill.readsInRebuild)).toBe(0)
    const reference = await hashes(page, layerId)
    expect(reference.length).toBeGreaterThan(0)
    expect(await hashes(peer, layerId)).toEqual(reference)
    await page.evaluate(() => window.__engine!.redo())
    await Promise.all([page, peer].map(p => waitForOperations(p, 'operation_redo')))
    await Promise.all([page, peer].map(p => waitForOperations(p, 'stroke', 7)))
    await Promise.all([page, peer].map(settled))
    expect(await hashes(peer, layerId)).toEqual(await hashes(page, layerId))
    const lateContext = await browser.newContext({ ignoreHTTPSErrors: true })
    contexts.push(lateContext)
    const late = await lateContext.newPage()
    await joinRoom(late, roomId, 'Fresh replay witness')
    await instrumentSettle(late)
    await waitForOperations(late, 'operation_redo')
    await settled(late)
    expect(await hashes(late, layerId)).toEqual(await hashes(page, layerId))
  } finally {
    if (baselinePages.length && !baselineSaved) await saveBaseline(baselinePages)
    await Promise.all([page, ...contexts.flatMap(context => context.pages())].map(p => p.evaluate(() => {
      (window as unknown as { __qaSettleTiming?: { stop(): void } }).__qaSettleTiming?.stop()
    }).catch(() => {})))
    for (const socket of sockets) socket.disconnect()
    for (const request of requests) await request.dispose()
    for (const context of contexts) await context.close()
  }
})
