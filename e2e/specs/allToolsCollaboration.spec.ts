import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import { slow } from '../support/pace'
import type { DrawingTool } from '../../apps/web/src/stores/slices/toolSlice'
import type { BrushImportJob } from '../../packages/shared/src/brushBehavior'
import {
  activeLayerId, contentBounds, createRoom, drawStroke, inkHashes, joinRoom, maxDarknessOverRect, operations,
  waitForOperations, waitForRoomReady,
} from '../support/room'

// Keep full-resolution pixels inside the browser for the marker precision
// check. Like inkHashes, ignore resident tiles that contain no ink.
function markerTiles(id: string) {
  type Tile = { originX: number; originY: number; buffer: { readPixels(): Uint8Array } }
  const engine = window.__engine as unknown as { _layers: Map<string, { allResident(): Tile[] }> }
  const result = new Map<string, Uint8Array>()
  for (const tile of engine._layers.get(id)!.allResident()) {
    const pixels = tile.buffer.readPixels()
    if (pixels.some((v, i) => i % 4 === 3 && v > 0)) result.set([tile.originX, tile.originY].join(','), pixels)
  }
  return result
}

// QA-003 (#689): every drawing tool through the actual input pipeline, the
// live channel, undo/redo, and a newly joined browser's history replay.
// Watercolor is intentionally not offered until its experimental model is integrated.
const tools: DrawingTool[] = ['pencil', 'charcoal', 'liner', 'marker', 'brushPen', 'digitalBrush', 'eraser', 'smudge']

for (const tool of tools) {
  test(`${tool}: live peer, undo/redo and history replay retain the mark`, { tag: '@two-browsers' }, async ({ page, browser }) => {
    test.setTimeout(slow(90_000))
    await page.addInitScript(() => localStorage.setItem('al_locale', 'en'))
    const roomId = await createRoom(page, `QA ${tool}`)
    await waitForRoomReady(page)
    if (tool === 'digitalBrush') {
      // This synthetic KPP is installed only for this owner and room, leaving
      // the default catalog and every other room unchanged.
      const raw = await readFile(resolve('e2e/fixtures/collaboration-brush.kpp'))
      const imported = await page.request.post('/api/brush-library/imports', { headers: { 'content-type': 'application/octet-stream', 'x-brush-filename': 'Collaboration-QA.kpp' }, data: raw })
      expect(imported.status(), 'E2E brush storage and Python/Pillow must be configured').toBe(202)
      let job = await imported.json() as BrushImportJob
      await expect.poll(async () => { job = await (await page.request.get(`/api/brush-library/imports/${job.id}`)).json() as BrushImportJob; return job.status }).toBe('complete')
      const brush = job.library!.brushes[0].descriptor, ref = `brush:${brush.id}@${brush.version}`
      expect((await page.request.post(`/api/rooms/${roomId}/brush-library`, { data: { presets: [brush.id] } })).ok()).toBe(true)
      expect((await page.request.patch(`/api/rooms/${roomId}/brush-selection`, { data: { references: ['native:pencil', 'native:eraser', 'native:smudge', ref] } })).ok()).toBe(true)
      await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().brushLibraryRevision)).toBeGreaterThan(0)
    }
    const peerContext = await browser.newContext({ ignoreHTTPSErrors: true })
    const lateContext = await browser.newContext({ ignoreHTTPSErrors: true })
    try {
      const peer = await peerContext.newPage()
      await joinRoom(peer, roomId)
      await drawStroke(page, [[450, 300], [650, 300]], { size: 60 })
      await waitForOperations(peer, 'stroke', 1)
      const layer = await activeLayerId(page)
      const before = await inkHashes(page, layer)
      expect(before.length).toBeGreaterThan(0)
      await expect.poll(() => inkHashes(peer, layer)).toEqual(before)
      const markRect = await page.evaluate(() => {
        const { viewport: v, room } = window.__roomStore!.getState()
        return { x: room!.width / 2 + (500 - v.cx) / v.zoom, y: room!.height / 2 + (450 - v.cy) / v.zoom - 5, width: 100 / v.zoom, height: 10 }
      })
      const blank = await maxDarknessOverRect(page, markRect, 32)
      if (tool === 'digitalBrush') {
        await page.getByRole('button', { name: 'Drawing tool', exact: true }).first().click()
        await page.getByRole('button', { name: /^QA Krita/ }).click()
        await expect.poll(() => page.evaluate(() => window.__roomStore!.getState().tool)).toBe('digitalBrush')
      } else {
        await page.evaluate(async selected => {
          window.__roomStore!.getState().setTool(selected)
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
        }, tool)
      }
      const modifies = tool === 'eraser' || tool === 'smudge'
      await drawStroke(page, modifies ? [[530, 280], [560, 340]] : [[450, 450], [650, 450]], { size: 60 })
      await waitForOperations(peer, 'stroke', 2)
      const stroke = (await operations(page)).filter(op => op.type === 'stroke').at(-1)
      expect(stroke).toMatchObject({ type: 'stroke', tool, layerId: layer })
      if (tool === 'digitalBrush') expect(stroke).toMatchObject({ preset: expect.stringContaining('imported-') })
      if (!modifies) {
        await expect.poll(() => maxDarknessOverRect(page, markRect, 32)).toBeGreaterThan(blank + 0.01)
      }
      await expect.poll(async () => (await operations(peer)).map(op => op.id)).toEqual((await operations(page)).map(op => op.id))

      await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
      const drawn = await inkHashes(page, layer)
      expect(drawn).not.toEqual(before)
      const marker = tool === 'marker' ? await page.evaluateHandle(markerTiles, layer) : null
      await page.keyboard.press('Control+z')
      await waitForOperations(peer, 'operation_undo')
      for (const client of [page, peer]) await expect.poll(() => inkHashes(client, layer)).toEqual(before)
      await page.keyboard.press('Control+Shift+z')
      await waitForOperations(peer, 'operation_redo')
      // #560 markerCodec bounds live vs replay rounding to one byte level.
      // Undo and agreement between clients after Redo remain byte-exact.
      if (marker) {
        await expect.poll(async () => {
          const replay = await page.evaluateHandle(markerTiles, layer)
          try {
            return await marker.evaluate((live, replay) => {
              if (live.size !== replay.size) return 256
              let max = 0
              for (const [key, a] of live) {
                const b = replay.get(key)
                if (!b || b.length !== a.length) return 256
                for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - b[i]))
              }
              return max
            }, replay)
          } finally { await replay.dispose() }
        }).toBeLessThanOrEqual(1)
        await marker.dispose()
      }
      const restored = marker ? await inkHashes(page, layer) : drawn
      for (const client of [page, peer]) await expect.poll(() => inkHashes(client, layer)).toEqual(restored)

      const late = await lateContext.newPage()
      await joinRoom(late, roomId, 'History witness')
      await waitForOperations(late, 'operation_redo')
      if (marker) await expect.poll(() => inkHashes(late, layer)).toEqual(restored)
      const bounds = await contentBounds(page, layer)
      expect(bounds).not.toBeNull()
      const sample = async (target: typeof page) => target.evaluate(rect => {
        const out: number[] = []
        for (let x = 0; x <= 16; x++) for (let y = 0; y <= 16; y++) out.push(...(window.__engine!.pickColor(rect.x + rect.width * x / 16, rect.y + rect.height * y / 16) ?? []))
        return out
      }, bounds!)
      // Poll because watercolor rebuilds over frames; a log acknowledgement
      // does not claim that its pixels have already finished settling.
      for (const target of [peer, late]) {
        await expect.poll(async () => {
          const ref = await sample(page)
          const actual = await sample(target)
          return Math.max(...actual.map((v, i) => Math.abs(v - ref[i])))
        }, { timeout: 30_000 }).toBeLessThan(0.04)
      }
      expect(await page.evaluate(() => window.__engine!.gpuInfo().contextLost)).toBe(false)
    } finally {
      await peerContext.close()
      await lateContext.close()
    }
  })
}
