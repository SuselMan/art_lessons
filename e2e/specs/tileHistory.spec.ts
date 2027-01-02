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
