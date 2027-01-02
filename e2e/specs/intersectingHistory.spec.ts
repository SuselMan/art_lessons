import { expect, test, type Page } from '@playwright/test'
import { interruptTransport } from '../support/network'
import { slow } from '../support/pace'
import { activeLayerId, createRoom, drawStroke, inkHashes, joinRoom, operations, waitForOperations, waitForRoomReady } from '../support/room'

test('overlapping authors converge after offline undo, redo and cold join (#1019)', async ({ page, browser, context }) => {
  test.setTimeout(slow(180_000))
  const network = await interruptTransport(page)
  const room = await createRoom(page)
  await waitForRoomReady(page)
  const layer = await activeLayerId(page)
  const peer = await browser.newPage()
  const saved = (p: Page) => expect(p.getByRole('banner').getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
  // Snapshot order depends on which tile was painted first. Compare pixels
  // by world origin and keep the replay from before the disconnection.
  const compare = async (p: Page, allowedDelta = 0) => {
    const result = await p.evaluate(async id => {
      const path = '/src/engine/snapshots.ts'
      const { decodeLayerTiles } = await import(path) as typeof import('../../apps/web/src/engine/snapshots')
      const e = window.__engine!
      const tiles = (bytes: Uint8Array | null) => {
        if (!bytes) throw Error('Missing layer')
        return decodeLayerTiles(bytes, 0).tiles.sort((a, b) => a.originY - b.originY || a.originX - b.originX)
      }
      const actual = tiles(e.bakeNetworkSnapshot(id)), replay = tiles(e.bakeLayerByFullReplay(id))
      if (!replay.length || actual.length !== replay.length) throw Error('Different tile counts')
      const hashes = []
      let peak = 0, changed = 0
      for (const [i, t] of replay.entries()) {
        const a = actual[i]
        if (a.originX !== t.originX || a.originY !== t.originY || a.width !== t.width || a.height !== t.height) {
          throw Error('Different tile geometry')
        }
        for (let j = 0; j < a.pixels.length; j++) {
          const d = Math.abs(a.pixels[j] - t.pixels[j])
          if (d) changed++
          peak = Math.max(peak, d)
        }
        const hash = await crypto.subtle.digest('SHA-256', new Uint8Array(t.pixels))
        hashes.push([t.originX, t.originY, ...new Uint8Array(hash)])
      }
      return { peak, changed, hashes }
    }, layer)
    expect(result.peak, 'changed channels ' + result.changed).toBeLessThanOrEqual(allowedDelta)
    return result.hashes
  }
  try {
    await joinRoom(peer, room, 'Peer')
    await peer.evaluate(id => {
      const store = window.__roomStore!
      store.setState({ layerState: { ...store.getState().layerState, activeId: id, selectedIds: [id] } })
      window.__engine!.setActiveLayer(id)
    }, layer)
    await drawStroke(page, [[570, 335], [650, 400], [730, 465]], { size: 115 })
    await waitForOperations(peer, 'stroke')
    await saved(page)
    const mine = (await operations(page)).find(op => op.type === 'stroke')!.id
    await drawStroke(peer, [[570, 465], [650, 400], [730, 335]], { size: 115 })
    await saved(peer)
    await waitForOperations(page, 'stroke', 2)
    // A live pointer stroke may round differently by one unit. Freeze the
    // canonical replay before any undo, then require exact convergence to it.
    const reference = await compare(peer, 1)
    const canonical = async (p: Page) => expect(await compare(p)).toEqual(reference)
    const both = await inkHashes(peer, layer)
    expect(both.length).toBeGreaterThan(0)
    await context.setOffline(true)
    await network.cut()
    await expect(page.getByRole('banner').getByRole('status').filter({ hasText: 'No connection' })).toBeVisible()
    await page.keyboard.press('Control+z')
    await waitForOperations(page, 'operation_undo')
    expect((await operations(page)).find(op => op.type === 'operation_undo')).toMatchObject({ targetOpId: mine })
    const remaining = await inkHashes(page, layer)
    expect(remaining.length).toBeGreaterThan(0)
    expect(remaining).not.toEqual(both)
    expect(await inkHashes(peer, layer)).toEqual(both)
    network.restore()
    await context.setOffline(false)
    await waitForOperations(peer, 'operation_undo')
    await expect.poll(() => inkHashes(peer, layer)).toEqual(remaining)
    await compare(peer)
    await page.keyboard.press('Control+Shift+z')
    await waitForOperations(peer, 'operation_redo')
    await saved(page)
    for (const p of [page, peer]) await canonical(p)
    const cold = await browser.newPage()
    try {
      await joinRoom(cold, room, 'Cold join')
      await canonical(cold)
    } finally { await cold.close() }
  } finally {
    network.restore()
    await context.setOffline(false)
    await peer.close()
  }
})
