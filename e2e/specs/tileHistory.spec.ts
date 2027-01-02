import { expect, test } from '@playwright/test'
import type { StrokeOperation } from '../../packages/shared/src/index'
import { slow } from '../support/pace'

// Keep the app's speculative paper preload out of these engine-only tests.
// Use the Vite origin for real modules, paper textures and worker requests.
test.beforeEach(async ({ page }) => {
  await page.route('/tile-history-test', route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><body></body>',
  }))
  await page.goto('/tile-history-test')
})

test('6H replay, selective undo and snapshot migration across storage grids (#1019)', async ({ page }) => {
  test.setTimeout(slow(180_000))
  const reports = await page.evaluate(async () => {
    const path = '/src/engine/index.ts', codec = '/src/engine/snapshots.ts'
    const { PencilEngine } = await import(path) as typeof import('../../apps/web/src/engine')
    const { decodeLayerTiles } = await import(codec) as typeof import('../../apps/web/src/engine/snapshots')
    const side = 1536
    // Fixed recorded dabs, independent of input smoothing and event timing.
    const stroke = {
      id: 'a1', userId: 'a', timestamp: 1, type: 'stroke', layerId: 'L',
      tool: 'pencil', preset: '6H', color: [.14, .14, .17],
      dabs: Array.from({ length: 201 }, (_, i) => ({
        x: 110 + i * 6.5, y: 180 + i * 5.5, pressure: 1, tiltX: 0, tiltY: 0,
        size: 115, aspectRatio: 1, angle: 0, opacity: .35, t: i,
      })),
    } satisfies StrokeOperation
    const peer: StrokeOperation = { ...stroke, id: 'b1', userId: 'b', timestamp: 2, color: [.8, .1, .2],
      dabs: stroke.dabs.filter((_, i) => i % 5 === 0).map(d => ({ ...d, x: side - d.x, size: 512 })) }
    function world(bytes: Uint8Array | null) {
      if (!bytes) throw Error('Missing layer snapshot')
      const out = new Uint8Array(side * side * 4)
      for (const t of decodeLayerTiles(bytes, 0).tiles) {
        const stride = t.width * 4
        for (let y = 0; y < t.height; y++) {
          const start = (t.height - 1 - y) * stride
          out.set(t.pixels.subarray(start, start + stride), ((t.originY + y) * side + t.originX) * 4)
        }
      }
      return out
    }
    function exact(a: Uint8Array, b: Uint8Array, stage: string) {
      const i = a.findIndex((v, j) => v !== b[j])
      if (i !== -1) throw Error(stage + ' differs at byte ' + i + ': ' + a[i] + ' vs ' + b[i])
    }
    let legacy: Uint8Array | undefined
    const reports = []
    for (const size of [1024, 512, 256]) {
      const canvas = document.createElement('canvas')
      canvas.width = 1280
      canvas.height = 800
      let seq = 0
      const e = new PencilEngine(canvas, { userId: 'a', pageWidth: side, pageHeight: side, paper: 'fine',
        onLocalOperation(op) { e.confirmOperation(op.id, ++seq) } })
      try {
        // Override only storage geometry. The historical sampling frame stays fixed.
        Object.assign(e, { _tileSize: () => ({ w: size, h: size }) })
        e.setBaseLayers(['L', 'restored'])
        await e.paperReady()
        const pixels = () => world(e.bakeNetworkSnapshot('L', true))
        const replay = (stage: string) => exact(pixels(), world(e.bakeLayerByFullReplay('L')), stage)
        e.appendOperation(stroke)
        const first = pixels()
        if (!first.some(Boolean)) throw Error('Empty fixture')
        legacy ??= e.bakeNetworkSnapshot('L')!
        await e.restoreLayerFromSnapshot('restored', decodeLayerTiles(legacy, 0).tiles)
        exact(world(legacy), world(e.bakeNetworkSnapshot('restored')), 'restored')
        if (e.undo()?.id !== stroke.id || pixels().some(Boolean)) throw Error('Undo left ink')
        if (e.redo()?.id !== stroke.id) throw Error('Wrong redo')
        exact(first, pixels(), 'redo')
        const reference = world(legacy)
        let changed = 0, peak = 0
        for (let i = 0; i < first.length; i++) {
          const delta = Math.abs(first[i] - reference[i])
          if (delta) changed++
          peak = Math.max(peak, delta)
        }
        e.appendOperation({ ...peer, seq: ++seq }, 'remote')
        const both = pixels()
        if (e.undo()?.id !== stroke.id) throw Error('Wrong author')
        replay('peer alone')
        if (!pixels().some(Boolean)) throw Error('Peer lost')
        e.redo()
        exact(both, pixels(), 'redo below peer')
        e.appendOperation({ id: 'move', type: 'layer_transform', timestamp: 3, userId: 'a',
          transforms: [{ layerId: 'L', matrix: [.96, .12, -.12, .96, 95.25, -40.5] }] })
        const transformed = pixels()
        if (transformed.every((v, i) => v === both[i])) throw Error('Transform did nothing')
        if (e.undo()?.id !== 'move') throw Error('Wrong transform undo')
        exact(both, pixels(), 'undo transform')
        e.undo()
        replay('undo below transform')
        e.redo()
        e.redo()
        exact(transformed, pixels(), 'redo transform')
        reports.push({ size, changed, peak })
      } finally {
        e.destroy()
        canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext()
      }
    }
    return reports
  })
  for (const r of reports) {
    // Adreno 650 can round a few interpolated edge fragments differently at 256.
    expect(r.peak, JSON.stringify(r)).toBeLessThanOrEqual(r.size === 256 ? 1 : 0)
    expect(r.changed, JSON.stringify(r)).toBeLessThanOrEqual(r.size === 256 ? 16 : 0)
  }
})

test('fractional zoom and rotation leave no gaps between opaque tiles (#1019)', async ({ page }) => {
  test.setTimeout(slow(90_000))
  await page.evaluate(async () => {
    const path = '/src/engine/index.ts'
    const { PencilEngine } = await import(path) as typeof import('../../apps/web/src/engine')
    const pixels = new Uint8Array(2048 * 2048 * 4)
    new Uint32Array(pixels.buffer).fill(0xff604020)
    for (const size of [1024, 512, 256]) {
      const canvas = document.createElement('canvas')
      canvas.width = 1280
      canvas.height = 800
      const e = new PencilEngine(canvas, { pageWidth: 2048, pageHeight: 2048, userId: 'a', paper: 'flat' })
      const gl = canvas.getContext('webgl')!
      try {
        Object.assign(e, { _tileSize: () => ({ w: size, h: size }) })
        e.setBaseLayers(['L'])
        await e.paperReady()
        await e.restoreLayerFromSnapshot('L', [{ originX: 0, originY: 0, width: 2048, height: 2048, pixels }])
        e.setCompositeOrder([{ id: 'L', opacity: 1 }])
        // The entire central square stays inside the page even at 31% and 45 degrees.
        const area = new Uint8Array(400 * 400 * 4)
        for (const zoom of [.31, .465]) for (const angle of [0, .24, -.58]) {
          e.setInfiniteCamera(1024.35, 1023.6, zoom, angle)
          gl.bindFramebuffer(gl.FRAMEBUFFER, null)
          gl.readPixels(440, 200, 400, 400, gl.RGBA, gl.UNSIGNED_BYTE, area)
          if (gl.getError() || gl.isContextLost() || area[3] !== 255 || area[0] >= area[2]
            || area.some((v, i) => v !== area[i % 4])) {
            throw Error('Gap or empty render ' + JSON.stringify({ size, zoom, angle }))
          }
        }
      } finally {
        e.destroy()
        gl.getExtension('WEBGL_lose_context')?.loseContext()
      }
    }
  })
})

test('mixed authors converge through block eviction, transform and branching (#1019)', async ({ page }) => {
  test.setTimeout(slow(300_000))
  await page.evaluate(async () => {
    const path = '/src/engine/index.ts', codec = '/src/engine/snapshots.ts'
    const { PencilEngine } = await import(path) as typeof import('../../apps/web/src/engine')
    const { decodeLayerTiles } = await import(codec) as typeof import('../../apps/web/src/engine/snapshots')
    const clients: InstanceType<typeof PencilEngine>[] = []
    let seq = 0
    try {
      for (const userId of ['a', 'b', 'c']) {
        const engine = new PencilEngine(document.createElement('canvas'), {
          userId, pageWidth: 1024, pageHeight: 1024, paper: 'fine',
          onLocalOperation(op) {
            engine.confirmOperation(op.id, ++seq)
            for (const peer of clients) if (peer !== engine) peer.appendOperation({ ...op, seq }, 'remote')
          },
        })
        clients.push(engine)
        engine.setBaseLayers(['L'])
        engine.setActiveLayer('L')
        await engine.paperReady()
      }
      const [a, b, c] = clients
      function draw(author: number, size: number, strokeId: string) {
        const id = 'ink' + seq
        clients[author].appendOperation({
          type: 'stroke', id, userId: 'abc'[author], timestamp: seq + 1, layerId: 'L',
          strokeId, strokeEnd: true, tool: 'pencil', preset: 'HB',
          color: [author === 0 ? .8 : .1, author === 1 ? .8 : .1, author === 2 ? .8 : .1],
          dabs: [{ x: 510 + seq % 5, y: 512, pressure: .9, tiltX: 0, tiltY: 0,
            size, aspectRatio: 1, angle: 0, opacity: .35, t: 0 }],
        })
        return id
      }
      function pixels(bytes: Uint8Array | null) {
        if (!bytes) throw Error('Missing layer')
        const tiles = decodeLayerTiles(bytes, 0).tiles
        if (tiles.length !== 1) throw Error('Expected one tile')
        return tiles[0].pixels
      }
      function check(stage: string) {
        const expected = pixels(a.bakeLayerByFullReplay('L'))
        for (const [i, client] of clients.entries()) {
          const actual = pixels(client.bakeNetworkSnapshot('L', true))
          if (actual.length !== expected.length) throw Error(stage + ' size')
          for (let j = 0; j < actual.length; j++) {
            if (actual[j] !== expected[j]) throw Error(stage + ' client ' + i + ' byte ' + j)
          }
        }
      }
      function target(op: { id: string } | null | undefined, id: string) {
        if (op?.id !== id) throw Error('Expected ' + id + ', got ' + op?.id)
      }
      const base = draw(1, 23, 'shared')
      const wide = draw(0, 512, 'shared')
      const top = draw(2, 55, 'shared')
      target(a.undo(), wide)
      target(b.undo(), base)
      check('only c')
      target(a.redo(), wide)
      target(c.undo(), top)
      target(b.redo(), base)
      target(c.redo(), top)
      check('three authors')
      // Ten full tiles exceed the 32 MiB atlas even with perfect packing.
      const ids = Array.from({ length: 10 }, (_, i) => draw(0, 1024, 'wide' + i))
      for (const id of [...ids].reverse()) target(a.undo(), id)
      check('undo through eviction')
      for (const id of ids) target(a.redo(), id)
      check('redo through eviction')
      b.appendOperation({ type: 'layer_transform', userId: 'b', timestamp: seq + 1, id: 'move',
        transforms: [{ layerId: 'L', matrix: [.8, .12, -.12, .8, 130, 32] }] })
      target(a.undo(), ids[9])
      check('undo below transform')
      target(b.undo(), 'move')
      target(a.redo(), ids[9])
      target(b.redo(), 'move')
      check('restore transform')
      target(c.undo(), top)
      draw(2, 42, 'branch')
      if (c.redo()) throw Error('Branch retained Redo')
      check('new branch')
    } finally {
      for (const engine of clients) engine.destroy()
    }
  })
})
