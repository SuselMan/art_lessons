import { chromium } from '@playwright/test'
import { build } from 'vite'
import assert from 'node:assert/strict'

// Run from apps/web. Exercise the real GPU pipeline without a room or server.
const bundle = await build({
  configFile: false, logLevel: 'error',
  plugins: [{
    name: 'morph-fixture',
    resolveId: id => id.endsWith('morph-fixture') ? 'morph-fixture' : null,
    load: id => id === 'morph-fixture' ? `
      export { AccumulationBuffer } from '/src/engine/src/buffers/AccumulationBuffer.ts'
      export { createPuddlePresentation } from '/src/engine/src/watercolor/puddle/PuddlePresentation.ts'
    ` : null,
  }],
  build: { write: false, lib: { entry: 'morph-fixture', formats: ['iife'], name: 'fixture' } },
})
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.addScriptTag({ content: bundle[0].output[0].code })
  const stats = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl')
    const size = 256
    const make = fn => {
      const buf = new fixture.AccumulationBuffer(gl, size, size)
      const bytes = new Uint8Array(size * size * 4)
      for (let i = 0; i < size * size; i++) {
        const x = i % size - 128, y = Math.floor(i / size) - 128
        bytes.set(fn(x, y, Math.hypot(x, y)), i * 4)
      }
      buf.writePixels(bytes)
      return buf
    }
    // Two colours with a clear notch and an initially unpainted area
    // that receives pigment. Only the contact and this area should change.
    const paint = goal => make((x, y, r) => {
      const a = Math.round(200 * Math.max(0, Math.min(1, 100.5 - r)))
      const t = goal ? Math.max(0, Math.min(1, .5 + x / 50)) : +(x > 0)
      const k = x < -55 && Math.abs(y) < 15 ? 0 : y > 45 && r < 80 ? (goal ? 80 : 0) : a
      return [Math.round(k * t), 0, Math.round(k * (1 - t)), k]
    })
    const before = paint(false), after = paint(true)
    const wet = make((x, y, r) => [0, 0, 0, r <= 101 ? 255 : 0])
    const p = fixture.createPuddlePresentation(gl, size, { smoothArrival: true })
    p.reset(before, 1)
    p.setTarget(after, wet, 1)
    const a = before.readPixels(), b = after.readPixels()
    let outside = 0, moving = 0, endErrors = 0, reversed = 0
    let prev = a, arriving = 0
    for (const progress of [.1, .25, .5, .75, .9, 1]) {
      const frame = p.tick(16, { dry: false, progress }).readPixels()
      if (progress === .5) arriving = frame[((128 + 60) * size + 128) * 4 + 3]
      for (let i = 0; i < frame.length; i++) {
        const v = frame[i]
        if (v < Math.min(a[i], b[i]) - 1 || v > Math.max(a[i], b[i]) + 1) outside++
        if ((v - prev[i]) * Math.sign(b[i] - a[i]) < -1) reversed++
        if (progress === .5 && v !== a[i] && v !== b[i]) moving++
        if (progress === 1 && v !== b[i]) endErrors++
      }
      prev = frame
    }
    return { arriving, outside, moving, endErrors, reversed }
  })
  console.log(stats)
  assert.ok(stats.moving > 0)
  assert.ok(stats.arriving > 0 && stats.arriving < 80)
  assert.equal(stats.outside + stats.endErrors + stats.reversed, 0)
} finally {
  await browser.close()
}
